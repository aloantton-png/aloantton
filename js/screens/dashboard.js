/**
 * dashboard.js — Main screen
 * Hero number + semáforo + quick actions + alerts
 * NO charts here — those are in analysis.js
 */

import { Accounts, Transactions, FixedExpenses, Debts, Goals, Config } from '../core/db.js';
import { getDisponibleReal, getComprometido, getSemaforoState, setState } from '../core/state.js';
import { calculateLievIndex } from '../services/liev-index.js';
import { createLievRing, formatSoles, sectionHeader, showToast, openModal, closeModal, createProgressBar } from '../ui/components.js';
import { navigate } from '../app.js';
import { getLastBackupTime } from '../services/drive.js';

export async function renderDashboard(container) {
  container.innerHTML = '<div class="spinner" style="margin:40px auto"></div>';

  // Load all state
  const [accounts, transactions, fixedExp, debts, goals, userName] = await Promise.all([
    Accounts.getAll(),
    Transactions.getAll(),
    FixedExpenses.getAll(),
    Debts.getAll(),
    Goals.getAll(),
    Config.get('user_name'),
  ]);

  setState('accounts', accounts);
  setState('transactions', transactions);
  setState('fixed_expenses', fixedExp);
  setState('debts', debts);
  setState('goals', goals);

  const disponible = getDisponibleReal();
  const comprometido = getComprometido();
  const semaforo = getSemaforoState();
  const lievScore = await calculateLievIndex();
  setState('lievIndex', lievScore.total);

  const totalBalance = accounts.reduce((s, a) => s + (a.balance || 0), 0);

  container.innerHTML = '';
  container.classList.add('screen-enter');

  // ── Header ──────────────────────────────────────────────────────────
  const header = document.createElement('div');
  header.className = 'flex justify-between items-center';
  header.innerHTML = `
    <div>
      <div class="text-secondary text-xs">Viernes, ${new Date().toLocaleDateString('es-PE', { day: 'numeric', month: 'long' })}</div>
      <div style="font-size:1.125rem;font-weight:700">Hola, ${userName || 'de nuevo'} 👋</div>
    </div>
  `;
  const headerRight = document.createElement('div');
  headerRight.className = 'flex items-center gap-sm';

  const settingsBtn = document.createElement('button');
  settingsBtn.className = 'btn btn-ghost btn-sm';
  settingsBtn.style.cssText = 'width:36px;height:36px;padding:0;font-size:1.1rem;border-radius:50%';
  settingsBtn.textContent = '⚙️';
  settingsBtn.title = 'Configuración';
  settingsBtn.addEventListener('click', () => navigate('settings'));

  const ring = createLievRing(lievScore.total);
  ring.style.cursor = 'pointer';
  ring.title = 'Índice LIEV — toca para ver el desglose';
  ring.addEventListener('click', () => showLievBreakdown(lievScore));

  headerRight.appendChild(settingsBtn);
  headerRight.appendChild(ring);
  header.appendChild(headerRight);
  container.appendChild(header);

  // ── Hero number ───────────────────────────────────────────────────
  const heroSection = document.createElement('div');
  heroSection.className = 'mt-lg';
  heroSection.innerHTML = `
    <div class="section-label">${disponible >= 0 ? 'Tu dinero disponible real hoy' : 'Tu déficit real hoy'}</div>
    <div class="hero-number ${disponible > 0 ? 'positive' : disponible < -200 ? 'critical' : 'warning'} counter-roll">
      ${disponible < 0 ? '−' : ''}${formatSoles(disponible)}
    </div>
    <div class="flex gap-md mt-xs" style="font-size:0.8rem;color:var(--text-secondary)">
      <span>Total en cuentas: <strong style="color:var(--text-primary)">${formatSoles(totalBalance)}</strong></span>
      <span id="comprometido-toggle" style="cursor:pointer;text-decoration:underline dotted">
        Comprometido: <strong style="color:var(--amber)">${formatSoles(comprometido.total)}</strong>
      </span>
    </div>
    <div class="comprometido-detail" id="comprometido-detail">
      <div class="comprometido-row"><span>Gastos fijos del mes</span><span>${formatSoles(comprometido.fixed_expenses)}</span></div>
      <div class="comprometido-row"><span>Cuotas de deuda</span><span>${formatSoles(comprometido.debt_cuotas)}</span></div>
      <div class="comprometido-row"><span>Asignado a metas</span><span>${formatSoles(comprometido.goal_assigned)}</span></div>
    </div>
  `;
  container.appendChild(heroSection);

  const comprometidoToggle = heroSection.querySelector('#comprometido-toggle');
  const comprometidoDetail = heroSection.querySelector('#comprometido-detail');
  comprometidoToggle.addEventListener('click', () => {
    comprometidoDetail.classList.toggle('open');
  });

  // ── Semáforo ──────────────────────────────────────────────────────
  container.appendChild(document.createElement('div')).className = 'mt-md';
  const semaforoEl = buildSemaforo(semaforo, disponible);
  container.appendChild(semaforoEl);

  // ── Quick actions ─────────────────────────────────────────────────
  container.appendChild(sectionHeader('Acciones rápidas'));
  const pills = document.createElement('div');
  pills.className = 'pill-row';
  pills.innerHTML = `
    <button class="pill income" data-screen="movements-income">
      <span class="pill-icon">+</span>Ingreso
    </button>
    <button class="pill expense" data-screen="movements-expense">
      <span class="pill-icon">−</span>Gasto
    </button>
    <button class="pill goal" data-screen="goals">
      <span class="pill-icon">🎯</span>Meta
    </button>
  `;
  pills.querySelectorAll('[data-screen]').forEach(btn => {
    btn.addEventListener('click', () => navigate(btn.dataset.screen));
  });
  container.appendChild(pills);

  // ── Alerts ────────────────────────────────────────────────────────
  const alerts = buildAlerts(fixedExp, debts, disponible);
  if (alerts.length) {
    container.appendChild(sectionHeader('Alertas'));
    const alertsEl = document.createElement('div');
    alertsEl.className = 'flex flex-col gap-sm';
    alerts.slice(0, 2).forEach(a => alertsEl.appendChild(a));
    container.appendChild(alertsEl);
  }

  // ── Recent transactions ───────────────────────────────────────────
  const recent = transactions
    .sort((a, b) => b.date - a.date)
    .slice(0, 3);

  if (recent.length) {
    container.appendChild(sectionHeader('Últimos movimientos'));
    const txList = document.createElement('div');
    txList.className = 'flex flex-col gap-xs';
    recent.forEach(tx => {
      const row = document.createElement('div');
      row.className = 'card flex justify-between items-center';
      row.style.padding = '10px 14px';
      row.innerHTML = `
        <div>
          <div style="font-size:0.875rem;font-weight:600">${tx.description || tx.category || '—'}</div>
          <div class="text-xs text-secondary">${new Date(tx.date).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })}</div>
        </div>
        <div class="bold ${tx.type === 'income' ? 'text-green' : 'text-red'}"
          style="font-size:0.9rem">
          ${tx.type === 'income' ? '+' : '−'}${formatSoles(tx.amount)}
        </div>
      `;
      txList.appendChild(row);
    });
    container.appendChild(txList);
  }

  // ── Backup indicator ──────────────────────────────────────────────
  const backupTime = getLastBackupTime();
  const backupEl = document.createElement('div');
  backupEl.className = 'backup-indicator mt-lg';
  backupEl.innerHTML = `
    <div class="backup-dot ${backupTime ? 'synced' : 'pending'}"></div>
    <span>${backupTime ? `Último respaldo: ${backupTime.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}` : 'Último respaldo: —'}</span>
  `;
  container.appendChild(backupEl);
}

function buildSemaforo(semaforo, disponible) {
  const el = document.createElement('div');
  el.className = 'semaforo';

  const dot = document.createElement('div');
  dot.className = `semaforo-dot ${semaforo.state}`;
  el.appendChild(dot);

  const msg = document.createElement('div');
  msg.className = 'semaforo-msg';

  if (semaforo.state === 'green') {
    msg.textContent = `Vas bien este mes. Tienes ${formatSoles(disponible)} libres.`;
  } else if (semaforo.state === 'yellow') {
    const needed = Math.abs(disponible);
    msg.textContent = `Te faltan ${formatSoles(needed)}. Tienes ${semaforo.daysLeft} días. Vas bien.`;
  } else {
    msg.textContent = `Necesitas ${formatSoles(Math.abs(disponible))} esta semana. Aquí el plan.`;
    msg.style.cursor = 'pointer';
    msg.addEventListener('click', () => navigate('treasury'));
  }

  el.appendChild(msg);
  return el;
}

function buildAlerts(fixedExp, debts, disponible) {
  const alerts = [];
  const today = new Date().getDate();

  // Critical debts
  debts.filter(d => d.priority === 'critical' && d.remaining > 0).forEach(d => {
    const chip = document.createElement('div');
    chip.className = 'alert-chip critical card-interactive';
    chip.innerHTML = `⚠️ <strong>${d.name}</strong>: ${formatSoles(d.remaining)} pendiente`;
    chip.onclick = () => navigate('debts');
    alerts.push(chip);
  });

  // Upcoming fixed expenses (next 5 days)
  fixedExp
    .filter(e => e.day && !e.paid_this_month && e.day - today >= 0 && e.day - today <= 5)
    .forEach(e => {
      const chip = document.createElement('div');
      chip.className = 'alert-chip warning';
      chip.innerHTML = `📅 <strong>${e.name}</strong> vence el día ${e.day} — ${formatSoles(e.amount)}`;
      alerts.push(chip);
    });

  // Overdue expenses
  fixedExp
    .filter(e => e.day && !e.paid_this_month && e.day < today)
    .forEach(e => {
      const chip = document.createElement('div');
      chip.className = 'alert-chip critical';
      chip.innerHTML = `🔴 <strong>${e.name}</strong> venció el día ${e.day} — ${formatSoles(e.amount)}`;
      alerts.push(chip);
    });

  return alerts;
}

function showLievBreakdown(lievScore) {
  const content = document.createElement('div');
  content.className = 'flex flex-col gap-sm';

  const total = document.createElement('div');
  total.className = 'flex justify-between items-center';
  total.innerHTML = `<span class="text-secondary">Índice LIEV</span><span class="bold text-gold" style="font-size:1.5rem">${lievScore.total}</span>`;
  content.appendChild(total);

  const divider = document.createElement('div');
  divider.className = 'divider';
  content.appendChild(divider);

  Object.values(lievScore.components).forEach(c => {
    const row = document.createElement('div');
    row.className = 'flex flex-col gap-xs mt-sm';
    row.innerHTML = `
      <div class="flex justify-between text-sm">
        <span class="text-secondary">${c.label}</span>
        <span>${c.score} / 100 <span class="text-secondary">(${c.weight}%)</span></span>
      </div>
    `;
    row.appendChild(createProgressBar(c.score, c.score >= 70 ? 'green' : c.score >= 40 ? 'amber' : 'red'));
    content.appendChild(row);
  });

  openModal({
    title: `Índice LIEV: ${lievScore.total}`,
    content,
    actions: [{ label: 'Cerrar', class: 'btn btn-ghost', onClick: closeModal }],
  });
}
