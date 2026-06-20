/**
 * liev-index.js — Índice LIEV 0-100
 * Recalculated daily. Transparent formula shown to user on tap.
 */

import { Transactions, Debts, Goals, FixedExpenses, LievIndex } from '../core/db.js';

export async function calculateLievIndex() {
  const today = todayStr();
  const score = await computeScore();
  await LievIndex.put({ date: today, ...score });
  return score;
}

export async function computeScore() {
  const [txns, debts, goals, fixedExp] = await Promise.all([
    Transactions.getAll(),
    Debts.getAll(),
    Goals.getAll(),
    FixedExpenses.getAll(),
  ]);

  // 1. Cobertura de pagos fijos (30%)
  const coverageScore = computeCoverage(fixedExp, debts);

  // 2. Balance del mes — ingresos vs gastos (25%)
  const balanceScore = computeMonthBalance(txns);

  // 3. Avance en deudas (20%)
  const debtScore = computeDebtProgress(debts);

  // 4. Consistencia de registro (15%)
  const consistencyScore = computeConsistency(txns);

  // 5. Progreso en metas activas (10%)
  const goalScore = computeGoalProgress(goals);

  const total = Math.round(
    coverageScore  * 0.30 +
    balanceScore   * 0.25 +
    debtScore      * 0.20 +
    consistencyScore * 0.15 +
    goalScore      * 0.10
  );

  return {
    total: Math.min(100, Math.max(0, total)),
    components: {
      coverage:    { score: coverageScore,    weight: 30, label: 'Cobertura de pagos fijos' },
      balance:     { score: balanceScore,     weight: 25, label: 'Balance del mes' },
      debt:        { score: debtScore,        weight: 20, label: 'Avance en deudas' },
      consistency: { score: consistencyScore, weight: 15, label: 'Consistencia de registro' },
      goals:       { score: goalScore,        weight: 10, label: 'Progreso en metas' },
    },
  };
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function computeCoverage(fixedExp, debts) {
  const total = fixedExp.reduce((s, e) => s + e.amount, 0)
              + debts.filter(d => d.cuota_amount).reduce((s, d) => s + d.cuota_amount, 0);
  if (total === 0) return 100;
  const paid = fixedExp.filter(e => e.paid_this_month).reduce((s, e) => s + e.amount, 0)
             + debts.filter(d => d.cuota_amount && d.paid_this_month).reduce((s, d) => s + d.cuota_amount, 0);
  return Math.round((paid / total) * 100);
}

function computeMonthBalance(txns) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const monthTxns = txns.filter(t => t.date >= monthStart);
  const income = monthTxns.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = monthTxns.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  if (income === 0) return 0;
  const ratio = Math.min(income / Math.max(expense, 1), 2);
  return Math.round((ratio / 2) * 100);
}

function computeDebtProgress(debts) {
  if (debts.length === 0) return 100;
  const totalOrig = debts.reduce((s, d) => s + d.total_amount, 0);
  const totalRemain = debts.reduce((s, d) => s + d.remaining, 0);
  if (totalOrig === 0) return 100;
  return Math.round(((totalOrig - totalRemain) / totalOrig) * 100);
}

function computeConsistency(txns) {
  const days = new Set();
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  txns.filter(t => t.date >= cutoff).forEach(t => {
    days.add(new Date(t.date).toISOString().slice(0, 10));
  });
  return Math.round((days.size / 30) * 100);
}

function computeGoalProgress(goals) {
  const active = goals.filter(g => g.status === 'active');
  if (active.length === 0) return 50; // neutral si no hay metas
  const avg = active.reduce((s, g) => {
    const pct = g.target_amount > 0 ? (g.current_amount / g.target_amount) * 100 : 0;
    return s + Math.min(pct, 100);
  }, 0) / active.length;
  return Math.round(avg);
}
