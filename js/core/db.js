/**
 * db.js — IndexedDB wrapper for LIEV
 * All data lives here. Structured for full JSON export/import (Iteración 5).
 */

const DB_NAME = 'liev_db';
const DB_VERSION = 1;

const STORES = {
  config:            { keyPath: 'key' },
  accounts:          { keyPath: 'id', autoIncrement: true },
  income_sources:    { keyPath: 'id', autoIncrement: true },
  transactions:      { keyPath: 'id', autoIncrement: true },
  debts:             { keyPath: 'id', autoIncrement: true },
  goals:             { keyPath: 'id', autoIncrement: true },
  fixed_expenses:    { keyPath: 'id', autoIncrement: true },
  liev_index_history:{ keyPath: 'date' },
  loans:             { keyPath: 'id', autoIncrement: true },
};

let _db = null;

export async function openDB() {
  if (_db) return _db;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      for (const [name, opts] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, opts);
          if (name === 'transactions') {
            store.createIndex('date', 'date');
            store.createIndex('account_id', 'account_id');
            store.createIndex('type', 'type');
          }
          if (name === 'fixed_expenses') {
            store.createIndex('day', 'day');
          }
        }
      }
    };
    req.onsuccess = e => { _db = e.target.result; resolve(_db); };
    req.onerror  = e => reject(e.target.error);
  });
}

async function tx(storeName, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const req = fn(store);
    if (req) {
      req.onsuccess = e => resolve(e.target.result);
      req.onerror   = e => reject(e.target.error);
    } else {
      transaction.oncomplete = () => resolve();
      transaction.onerror = e => reject(e.target.error);
    }
  });
}

// ── Config ──────────────────────────────────────────────────────────
export const Config = {
  get: key => tx('config', 'readonly', s => s.get(key)).then(r => r?.value),
  set: (key, value) => tx('config', 'readwrite', s => s.put({ key, value })),
  getAll: () => tx('config', 'readonly', s => s.getAll()),
};

// ── Generic CRUD ─────────────────────────────────────────────────────
function makeCRUD(storeName) {
  return {
    getAll: () => tx(storeName, 'readonly', s => s.getAll()),
    get: id => tx(storeName, 'readonly', s => s.get(id)),
    add: item => tx(storeName, 'readwrite', s => s.add({ ...item, created_at: Date.now() })),
    put: item => tx(storeName, 'readwrite', s => s.put({ ...item, updated_at: Date.now() })),
    delete: id => tx(storeName, 'readwrite', s => s.delete(id)),
    clear: () => tx(storeName, 'readwrite', s => { s.clear(); }),
  };
}

export const Accounts     = makeCRUD('accounts');
export const IncomeSources= makeCRUD('income_sources');
export const Debts        = makeCRUD('debts');
export const Goals        = makeCRUD('goals');
export const FixedExpenses= makeCRUD('fixed_expenses');
export const Loans        = makeCRUD('loans');

// ── Transactions (with index queries) ────────────────────────────────
export const Transactions = {
  ...makeCRUD('transactions'),
  getByDateRange: async (from, to) => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const t = db.transaction('transactions', 'readonly');
      const index = t.objectStore('transactions').index('date');
      const range = IDBKeyRange.bound(from, to);
      const req = index.getAll(range);
      req.onsuccess = e => resolve(e.target.result);
      req.onerror = e => reject(e.target.error);
    });
  },
  getRecent: async (limit = 20) => {
    const all = await makeCRUD('transactions').getAll();
    return all.sort((a, b) => b.date - a.date).slice(0, limit);
  },
};

// ── LIEV Index History ────────────────────────────────────────────────
export const LievIndex = {
  get: date => tx('liev_index_history', 'readonly', s => s.get(date)),
  put: record => tx('liev_index_history', 'readwrite', s => s.put(record)),
  getAll: () => tx('liev_index_history', 'readonly', s => s.getAll()),
  getLast30: async () => {
    const all = await tx('liev_index_history', 'readonly', s => s.getAll());
    return all.sort((a, b) => a.date.localeCompare(b.date)).slice(-30);
  },
};

// ── Full export/import (Iteración 5) ─────────────────────────────────
export async function exportAll() {
  const [config, accounts, income_sources, transactions, debts, goals,
         fixed_expenses, liev_index_history, loans] = await Promise.all([
    Config.getAll(),
    Accounts.getAll(),
    IncomeSources.getAll(),
    Transactions.getAll(),
    Debts.getAll(),
    Goals.getAll(),
    FixedExpenses.getAll(),
    LievIndex.getAll(),
    Loans.getAll(),
  ]);
  return {
    version: DB_VERSION,
    exported_at: new Date().toISOString(),
    config, accounts, income_sources, transactions,
    debts, goals, fixed_expenses, liev_index_history, loans,
  };
}

export async function importAll(data) {
  const db = await openDB();
  const storeMap = {
    config: data.config,
    accounts: data.accounts,
    income_sources: data.income_sources,
    transactions: data.transactions,
    debts: data.debts,
    goals: data.goals,
    fixed_expenses: data.fixed_expenses,
    liev_index_history: data.liev_index_history,
    loans: data.loans,
  };
  for (const [name, items] of Object.entries(storeMap)) {
    if (!items?.length) continue;
    await new Promise((resolve, reject) => {
      const t = db.transaction(name, 'readwrite');
      const store = t.objectStore(name);
      store.clear();
      items.forEach(item => store.put(item));
      t.oncomplete = resolve;
      t.onerror = e => reject(e.target.error);
    });
  }
}

export async function isEmpty() {
  const txns = await Transactions.getAll();
  const accs = await Accounts.getAll();
  return txns.length === 0 && accs.length === 0;
}
