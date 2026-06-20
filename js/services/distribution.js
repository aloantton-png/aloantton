/**
 * distribution.js — Motor de distribución automática
 * Calculates how incoming money splits across rules.
 * Never moves money without user confirmation.
 */

import { Config, Accounts, Debts } from '../core/db.js';

/**
 * Given an income amount, compute the proposed distribution.
 * Returns array of { dest_name, dest_type, dest_id, amount, reason }
 */
export async function proposeDistribution(incomingAmount, sourceName = '') {
  const rules = await Config.get('distribution_rules') || [];
  const accounts = await Accounts.getAll();
  const debts = await Debts.getAll();

  const sorted = [...rules].sort((a, b) => a.order - b.order);
  const proposal = [];
  let remaining = incomingAmount;

  for (const rule of sorted) {
    if (remaining <= 0) break;

    let amount = 0;

    if (rule.amount_type === 'fixed') {
      amount = Math.min(rule.amount, remaining);
    } else if (rule.amount_type === 'percentage') {
      amount = Math.round(incomingAmount * (rule.amount / 100) * 100) / 100;
      amount = Math.min(amount, remaining);
    } else if (rule.amount_type === 'rest') {
      // "el resto" — assigned at the end after other rules
      // defer it
      proposal.push({ ...rule, amount: -1, deferred: true });
      continue;
    }

    remaining -= amount;
    proposal.push({ ...rule, amount, deferred: false });
  }

  // Fill in "rest" rule(s)
  proposal.forEach(p => {
    if (p.deferred) {
      p.amount = Math.max(0, remaining);
      remaining -= p.amount;
      p.deferred = false;
    }
  });

  // Annotate with current state info
  proposal.forEach(p => {
    if (p.dest_type === 'account') {
      const acc = accounts.find(a => a.id === p.dest_id);
      if (acc) p.current_balance = acc.balance;
    }
    if (p.dest_type === 'debt') {
      const debt = debts.find(d => d.id === p.dest_id);
      if (debt) p.debt_remaining = debt.remaining;
    }
  });

  return proposal.filter(p => p.amount > 0);
}

/**
 * Apply a confirmed distribution to accounts and debts.
 * distributionItems: output of proposeDistribution (possibly user-adjusted)
 */
export async function applyDistribution(distributionItems, transactionId) {
  const accounts = await Accounts.getAll();
  const debts = await Debts.getAll();

  for (const item of distributionItems) {
    if (item.dest_type === 'account') {
      const acc = accounts.find(a => a.id === item.dest_id);
      if (acc) {
        await Accounts.put({ ...acc, balance: (acc.balance || 0) + item.amount });
      }
    } else if (item.dest_type === 'debt') {
      const debt = debts.find(d => d.id === item.dest_id);
      if (debt) {
        const newRemaining = Math.max(0, debt.remaining - item.amount);
        await Debts.put({ ...debt, remaining: newRemaining });
      }
    }
  }
}

export function formatDistributionSummary(proposal, sourceName, totalAmount) {
  const lines = proposal.map(p => {
    const amountStr = `S/ ${p.amount.toFixed(2)}`;
    return `• ${p.dest_name}: ${amountStr}`;
  });
  return `Entraron S/ ${totalAmount.toFixed(2)} de ${sourceName}\n${lines.join('\n')}`;
}
