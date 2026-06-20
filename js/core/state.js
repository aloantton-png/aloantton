/**
 * state.js — Reactive global state (no framework needed)
 * Components subscribe to slices; updates trigger re-renders.
 */

const _state = {
  currentScreen: 'dashboard',
  accounts: [],
  income_sources: [],
  transactions: [],
  debts: [],
  goals: [],
  fixed_expenses: [],
  loans: [],
  config: {},
  lievIndex: 0,
  theme: 'dark',
  onboardingDone: false,
};

const _listeners = {};

export function getState(key) {
  return _state[key];
}

export function setState(key, value) {
  _state[key] = value;
  if (_listeners[key]) {
    _listeners[key].forEach(fn => fn(value));
  }
  if (_listeners['*']) {
    _listeners['*'].forEach(fn => fn(key, value));
  }
}

export function subscribe(key, fn) {
  if (!_listeners[key]) _listeners[key] = [];
  _listeners[key].push(fn);
  return () => {
    _listeners[key] = _listeners[key].filter(f => f !== fn);
  };
}

// Computed helpers
export function getDisponibleReal() {
  const accounts = _state.accounts || [];
  const totalBalance = accounts.reduce((s, a) => s + (a.balance || 0), 0);
  const comprometido = getComprometido();
  return totalBalance - comprometido.total;
}

export function getComprometido() {
  const now = new Date();
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  // Fixed expenses due this month, not yet paid
  const fixedExpenses = (_state.fixed_expenses || [])
    .filter(e => !e.paid_this_month)
    .reduce((s, e) => s + (e.amount || 0), 0);

  // Debt installments due this month
  const debtCuotas = (_state.debts || [])
    .filter(d => d.cuota_amount && !d.paid_this_month)
    .reduce((s, d) => s + (d.cuota_amount || 0), 0);

  // Active goals assigned amount (monthly target)
  const goalAssigned = (_state.goals || [])
    .filter(g => g.status === 'active' && g.monthly_target)
    .reduce((s, g) => s + (g.monthly_target || 0), 0);

  return {
    fixed_expenses: fixedExpenses,
    debt_cuotas: debtCuotas,
    goal_assigned: goalAssigned,
    total: fixedExpenses + debtCuotas + goalAssigned,
  };
}

export function getSemaforoState() {
  const disponible = getDisponibleReal();
  const now = new Date();
  const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();

  if (disponible > 0) {
    const comprometido = getComprometido();
    if (comprometido.total === 0 || disponible > comprometido.total * 0.5) {
      return { state: 'green', disponible, daysLeft };
    }
    return { state: 'yellow', disponible, daysLeft };
  }
  return { state: 'red', disponible, daysLeft };
}
