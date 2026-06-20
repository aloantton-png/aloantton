/**
 * treasury.js — Tesorería y distribución automática
 * Shows distribution proposal. Never moves money without confirmation.
 */

import { Accounts, FixedExpenses, Debts, Config } from '../core/db.js';
import { formatSoles, sectionHeader, createProgressBar } from '../ui/components.js';
import { navigate } from '../app.js';

export async function renderTreasury(container) {
  container.innerHTML = '<div class="spinner" style="margin:40px auto"></div>';

  const [accounts, fixedExp, debts, rules] = await Promise.all([
    Accounts.getAll(),
    FixedExpenses.getAll(),
    Debts.getAll(),
    Config.get('distribution_rules'),
  ]);

  container.innerHTML = '';
  container.classList.add('screen-enter');

  const header = document.createElement('h2');
  header.textContent = 'Tesorería';
  container.appendChild(header);

  // ── Accounts overview ─────────────────────────────────────────────
  container.appendChild(sectionHeader('Tus cuentas'));
  const accGrid = document.createElement('div');
  accGrid.className = 'flex flex-col gap-sm';

  accounts.forEach(acc => {
    const roleLabels = { operation: 'Operación', personal: 'Personal', savings: 'Ahorro', other: 'Otro' };
    const card = document.createElement('div');
    card.className = 'card flex justify-between items-center';
    card.innerHTML = `
      <div class="flex items-center gap-md">
        <div class="source-icon" style="background:${acc.color || 'var(--bg-border)'}22">${acc.emoji || '🏦'}</div>
        <div>
          <div class="bold">${acc.name}</div>
          <div class="text-xs text-secondary">${roleLabels[acc.role] || acc.role}</div>
        </div>
      </div>
      <div class="bold ${acc.balance >= 0 ? 'text-green' : 'text-red'}" style="font-size:1.1rem">
        ${formatSoles(acc.balance || 0)}
      </div>
    `;
    accGrid.appendChild(card);
  });
  container.appendChild(accGrid);

  // ── Days of coverage ──────────────────────────────────────────────
  const totalBalance = accounts.reduce((s, a) => s + (a.balance || 0), 0);
  const monthlyFixed = fixedExp.reduce((s, e) => s + e.amount, 0);
  const monthlyDebt = debts.filter(d => d.cuota_amount).reduce((s, d) => s + d.cuota_amount, 0);
  const dailyAvg = (monthlyFixed + monthlyDebt) / 30;
  const coverageDays = dailyAvg > 0 ? Math.floor(totalBalance / dailyAvg) : 999;

  const coverageCard = document.createElement('div');
  coverageCard.className = 'card mt-md';
  coverageCard.innerHTML = `
    <div class="section-label">Cobertura de compromisos</div>
    <div class="hero-number ${coverageDays >= 30 ? 'positive' : coverageDays >= 15 ? 'warning' : 'critical'}"
      style="font-size:2.5rem">
      ${Math.min(coverageDays, 999)} días
    </div>
    <div class="text-xs text-secondary mt-xs">
      Con S/ ${totalBalance.toFixed(0)} disponibles y S/ ${dailyAvg.toFixed(0)}/día en compromisos promedio
    </div>
  `;
  container.appendChild(coverageCard);

  // ── Distribution rules ────────────────────────────────────────────
  container.appendChild(sectionHeader('Reglas de distribución'));

  if (!rules?.length) {
    container.appendChild(Object.assign(document.createElement('div'), {
      className: 'text-secondary text-sm italic',
      textContent: 'Sin reglas configuradas. Ve a Configuración para agregarlas.',
    }));
  } else {
    const rulesCard = document.createElement('div');
    rulesCard.className = 'card';

    rules.sort((a, b) => a.order - b.order).forEach((rule, i) => {
      const row = document.createElement('div');
      row.className = 'distribution-row';
      const amountStr = rule.amount_type === 'fixed' ? `S/ ${rule.amount}`
        : rule.amount_type === 'percentage' ? `${rule.amount}%`
        : 'El resto';
      row.innerHTML = `
        <div class="flex items-center gap-sm">
          <span class="badge blue">${i + 1}</span>
          <span>${rule.dest_name}</span>
        </div>
        <span class="text-secondary text-sm">${amountStr}</span>
      `;
      rulesCard.appendChild(row);
    });

    const editBtn = document.createElement('button');
    editBtn.className = 'btn btn-ghost text-sm mt-sm';
    editBtn.textContent = 'Editar reglas →';
    editBtn.onclick = () => navigate('settings');
    rulesCard.appendChild(editBtn);

    container.appendChild(rulesCard);
  }

  // ── Fixed expenses this month ─────────────────────────────────────
  container.appendChild(sectionHeader('Gastos fijos del mes'));

  const fixedCard = document.createElement('div');
  fixedCard.className = 'card';
  const totalFixed = fixedExp.reduce((s, e) => s + e.amount, 0);
  const paidFixed = fixedExp.filter(e => e.paid_this_month).reduce((s, e) => s + e.amount, 0);
  const pct = totalFixed > 0 ? (paidFixed / totalFixed) * 100 : 0;

  const fixedHeader = document.createElement('div');
  fixedHeader.className = 'flex justify-between items-center mb-sm';
  fixedHeader.innerHTML = `
    <span class="text-secondary text-sm">Cubiertos: ${formatSoles(paidFixed)} / ${formatSoles(totalFixed)}</span>
    <span class="badge ${pct >= 100 ? 'green' : pct >= 50 ? 'amber' : 'red'}">${Math.round(pct)}%</span>
  `;
  fixedCard.appendChild(fixedHeader);
  fixedCard.appendChild(createProgressBar(pct, pct >= 100 ? 'green' : pct >= 50 ? 'amber' : 'red'));

  const dayOfMonth = new Date().getDate();

  fixedExp
    .sort((a, b) => (a.day || 99) - (b.day || 99))
    .forEach(e => {
      const overdue = e.day && e.day < dayOfMonth && !e.paid_this_month;
      const upcoming = e.day && e.day - dayOfMonth >= 0 && e.day - dayOfMonth <= 5;
      const row = document.createElement('div');
      row.className = 'distribution-row';
      row.innerHTML = `
        <div class="flex items-center gap-sm">
          <span>${e.emoji || '📌'} ${e.name}</span>
          ${e.day ? `<span class="text-xs text-secondary">día ${e.day}</span>` : ''}
          ${overdue ? '<span class="badge red">Vencido</span>' : ''}
          ${upcoming && !overdue ? '<span class="badge amber">Próximo</span>' : ''}
          ${e.paid_this_month ? '<span class="badge green">✓ Pagado</span>' : ''}
        </div>
        <span class="distribution-amount">${formatSoles(e.amount)}</span>
      `;
      fixedCard.appendChild(row);
    });

  container.appendChild(fixedCard);

  // ── Quick register income button ──────────────────────────────────
  const registerBtn = document.createElement('button');
  registerBtn.className = 'btn btn-primary btn-full mt-lg';
  registerBtn.textContent = '+ Registrar ingreso';
  registerBtn.onclick = () => navigate('movements-income');
  container.appendChild(registerBtn);
}
