/**
 * seed.js — Creates initial data from onboarding answers.
 * No hardcoded user data. Everything comes from what the user entered.
 */

import { Accounts, IncomeSources, Debts, Config } from './db.js';

const ROLE_META = {
  operation: { color: '#378ADD', emoji: '🏦' },
  personal:  { color: '#FAC775', emoji: '💳' },
  savings:   { color: '#97C459', emoji: '💰' },
  other:     { color: '#94A3B8', emoji: '📁' },
};

const PLATFORM_META = {
  Uber:     { emoji: '🚗' },
  InDriver: { emoji: '🚕' },
  Rappi:    { emoji: '🛵' },
  Glovo:    { emoji: '📦' },
  DiDi:     { emoji: '🚙' },
};

export async function seedData(answers = {}) {
  const {
    accounts = [],
    work_types = [],
    platforms = [],
    platform_other = '',
    emprendimientos = [],
    salary_day = null,
    debts = [],
  } = answers;

  // ── ACCOUNTS ──────────────────────────────────────────────────────
  const accountIds = {};
  let operationAccountId = null;

  for (const acc of accounts) {
    const meta = ROLE_META[acc.role] || ROLE_META.other;
    const id = await Accounts.add({
      name: acc.name,
      role: acc.role,
      balance: acc.balance || 0,
      color: meta.color,
      emoji: meta.emoji,
    });
    accountIds[acc.name] = id;
    if (acc.role === 'operation' && !operationAccountId) operationAccountId = id;
  }

  // Fallback: use first account if no operation account
  if (!operationAccountId && Object.values(accountIds).length > 0) {
    operationAccountId = Object.values(accountIds)[0];
  }

  // ── INCOME SOURCES ────────────────────────────────────────────────
  if (work_types.includes('emprendimiento')) {
    for (const emp of emprendimientos) {
      await IncomeSources.add({
        type: 'emprendimiento',
        name: emp.name || 'Emprendimiento',
        income_type: emp.income_type || 'variable',
        clients: [],
        projected_monthly: 0,
        account_id: operationAccountId,
      });
    }
  }

  const allPlatforms = [...platforms, ...(platform_other ? [platform_other] : [])];
  if (work_types.includes('platforms') && allPlatforms.length > 0) {
    for (const p of allPlatforms) {
      const meta = PLATFORM_META[p] || { emoji: '📱' };
      await IncomeSources.add({
        type: 'platform',
        name: p,
        emoji: meta.emoji,
        projected_monthly: 0,
        projected_daily: 0,
        work_days: [],
        account_id: operationAccountId,
      });
    }
  }

  if (work_types.includes('salary')) {
    await IncomeSources.add({
      type: 'salary',
      name: 'Sueldo',
      salary_day: salary_day || 1,
      projected_monthly: 0,
      account_id: operationAccountId,
    });
  }

  // ── DEBTS ─────────────────────────────────────────────────────────
  for (const d of debts) {
    await Debts.add({
      name: d.name,
      total_amount: d.total_amount || 0,
      remaining: d.total_amount || 0,
      priority: d.priority || 'medium',
      cuota_amount: d.cuota_amount || null,
      cuota_day: d.cuota_day || null,
      target_date: null,
    });
  }

  // ── DISTRIBUTION RULES (minimal default) ─────────────────────────
  // One rule: everything goes to the operation account
  if (operationAccountId) {
    const opAcc = accounts.find(a => a.role === 'operation') || accounts[0];
    await Config.set('distribution_rules', [
      {
        order: 1,
        dest_type: 'account',
        dest_id: operationAccountId,
        dest_name: opAcc ? `${opAcc.name} — Operación` : 'Cuenta principal',
        amount_type: 'rest',
        amount: 0,
      },
    ]);
  }

  // ── ACCOUNT ID MAP ────────────────────────────────────────────────
  await Config.set('account_ids', accountIds);
}
