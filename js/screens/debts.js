/**
 * debts.js — Debts + Loans (bidirectional)
 */

import { Debts, Loans, Transactions, Accounts } from '../core/db.js';
import { formatSoles, createProgressBar, sectionHeader, showToast, spawnParticles, emptyState } from '../ui/components.js';
import { soundDebtPaid } from '../services/sounds.js';
import { navigate } from '../app.js';

export async function renderDebts(container) {
  container.innerHTML = '<div class="spinner" style="margin:40px auto"></div>';

  const [debts, loans] = await Promise.all([
    Debts.getAll(),
    Loans.getAll(),
  ]);

  container.innerHTML = '';
  container.classList.add('screen-enter');

  const header = document.createElement('div');
  header.className = 'flex justify-between items-center';
  header.innerHTML = '<h2>Deudas y préstamos</h2>';

  const addBtn = document.createElement('button');
  addBtn.className = 'btn btn-primary btn-sm';
  addBtn.textContent = '+ Deuda';
  addBtn.onclick = () => showAddDebtModal(container);
  header.appendChild(addBtn);
  container.appendChild(header);

  // Summary
  const totalDebt = debts.reduce((s, d) => s + d.remaining, 0);
  const totalOriginal = debts.reduce((s, d) => s + d.total_amount, 0);
  const paidPct = totalOriginal > 0 ? ((totalOriginal - totalDebt) / totalOriginal) * 100 : 0;

  if (totalDebt > 0) {
    const summary = document.createElement('div');
    summary.className = 'card mt-md';
    summary.innerHTML = `
      <div class="section-label">Total en deudas</div>
      <div class="hero-number critical" style="font-size:2rem">${formatSoles(totalDebt)}</div>
      <div class="text-xs text-secondary mt-xs">Pagado: ${formatSoles(totalOriginal - totalDebt)} de ${formatSoles(totalOriginal)}</div>
      <div class="mt-sm"></div>
    `;
    summary.appendChild(createProgressBar(paidPct, 'green'));
    container.appendChild(summary);
  }

  // Debts list
  container.appendChild(sectionHeader('Mis deudas'));

  if (!debts.length) {
    container.appendChild(emptyState('🎉', '¡Sin deudas registradas! Eso es libertad financiera.'));
  } else {
    const priorityOrder = { critical: 0, very_high: 1, high: 2, medium: 3 };
    const sorted = [...debts].sort((a, b) => (priorityOrder[a.priority] ?? 3) - (priorityOrder[b.priority] ?? 3));

    sorted.forEach(debt => {
      container.appendChild(buildDebtCard(debt, container));
    });
  }

  // Loans section
  container.appendChild(sectionHeader('Préstamos'));

  const loanAddBtn = document.createElement('button');
  loanAddBtn.className = 'btn btn-secondary btn-sm mb-sm';
  loanAddBtn.textContent = '+ Préstamo';
  loanAddBtn.onclick = () => showAddLoanModal(container);
  container.appendChild(loanAddBtn);

  const activeLoans = loans.filter(l => l.direction === 'given');
  const receivedLoans = loans.filter(l => l.direction === 'received');

  if (!activeLoans.length && !receivedLoans.length) {
    container.appendChild(emptyState('🤝', 'Sin préstamos registrados.'));
  } else {
    [...activeLoans, ...receivedLoans].forEach(loan => {
      container.appendChild(buildLoanCard(loan, container));
    });
  }
}

function buildDebtCard(debt, container) {
  const pct = debt.total_amount > 0 ? ((debt.total_amount - debt.remaining) / debt.total_amount) * 100 : 0;
  const priorityLabels = {
    critical: { label: 'Crítica', class: 'critical' },
    very_high: { label: 'Muy alta', class: 'critical' },
    high: { label: 'Alta', class: 'high' },
    medium: { label: 'Media', class: 'medium' },
  };
  const p = priorityLabels[debt.priority] || priorityLabels.medium;

  const card = document.createElement('div');
  card.className = 'card debt-card mt-sm';

  card.innerHTML = `
    <div class="flex justify-between items-center">
      <div>
        <div class="bold">${debt.name}</div>
        <div class="debt-priority mt-xs">
          <div class="priority-dot ${p.class}"></div>
          <span class="text-xs text-secondary">Prioridad ${p.label}</span>
          ${debt.cuota_day ? `<span class="text-xs text-secondary">• Cuota día ${debt.cuota_day}</span>` : ''}
        </div>
      </div>
      <div class="text-right">
        <div class="bold text-red" style="font-size:1.1rem">${formatSoles(debt.remaining)}</div>
        ${debt.cuota_amount ? `<div class="text-xs text-secondary">S/ ${debt.cuota_amount}/mes</div>` : ''}
      </div>
    </div>
    <div class="mt-sm"></div>
  `;

  const progressBar = createProgressBar(pct, 'green');
  card.appendChild(progressBar);

  const pctLabel = document.createElement('div');
  pctLabel.className = 'text-xs text-secondary mt-xs';
  pctLabel.textContent = `${Math.round(pct)}% pagado`;
  card.appendChild(pctLabel);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'flex gap-sm mt-md';

  const payBtn = document.createElement('button');
  payBtn.className = 'btn btn-secondary btn-sm flex-1';
  payBtn.textContent = 'Registrar pago';
  payBtn.onclick = () => showPayDebtModal(debt, container);

  const editBtn = document.createElement('button');
  editBtn.className = 'btn btn-ghost btn-sm';
  editBtn.textContent = 'Editar';
  editBtn.onclick = () => showEditDebtModal(debt, container);

  actions.appendChild(payBtn);
  actions.appendChild(editBtn);
  card.appendChild(actions);

  return card;
}

function buildLoanCard(loan, container) {
  const stateEmoji = { active: '🟡', overdue: '🔴', cancelled: '🟢', renegotiated: '⏸️' };
  const stateLabel = { active: 'Vigente', overdue: 'Vencido', cancelled: 'Cancelado', renegotiated: 'Renegociado' };

  const card = document.createElement('div');
  card.className = 'card mt-sm';

  const isGiven = loan.direction === 'given';
  const totalWithInterest = loan.interest_rate
    ? loan.amount * (1 + (loan.interest_rate / 100) * (loan.periods || 1))
    : loan.amount;

  card.innerHTML = `
    <div class="flex justify-between items-center">
      <div>
        <div class="bold">${isGiven ? '↗ Presté a' : '↙ Recibí de'}: ${loan.person_name}</div>
        <div class="text-xs text-secondary mt-xs">
          ${stateEmoji[loan.status] || '🟡'} ${stateLabel[loan.status] || 'Vigente'}
          ${loan.due_date ? `• Vence: ${new Date(loan.due_date).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })}` : ''}
        </div>
      </div>
      <div class="text-right">
        <div class="bold ${isGiven ? 'text-green' : 'text-amber'}" style="font-size:1rem">
          ${formatSoles(loan.amount)}
        </div>
        ${loan.interest_rate ? `<div class="text-xs text-secondary">${loan.interest_rate}%/mes = ${formatSoles(totalWithInterest)} total</div>` : ''}
      </div>
    </div>
  `;

  if (isGiven && loan.status === 'active') {
    const markPaid = document.createElement('button');
    markPaid.className = 'btn btn-ghost btn-sm mt-sm';
    markPaid.textContent = '✓ Marcar como cobrado';
    markPaid.onclick = async () => {
      await Loans.put({ ...loan, status: 'cancelled' });
      showToast('Préstamo marcado como cobrado', 'success');
      renderDebts(container);
    };
    card.appendChild(markPaid);
  }

  return card;
}

function showPayDebtModal(debt, container) {
  const content = document.createElement('div');
  content.className = 'flex flex-col gap-md';
  content.innerHTML = `
    <div class="form-group">
      <label class="form-label">Monto a pagar (S/)</label>
      <input type="number" class="form-input" id="pay-amount"
        value="${debt.cuota_amount || debt.remaining}" step="0.01" min="0">
    </div>
    <div class="text-secondary text-sm">Pendiente: ${formatSoles(debt.remaining)}</div>
  `;

  import('../ui/components.js').then(({ openModal, closeModal }) => {
    openModal({
      title: `Pagar: ${debt.name}`,
      content,
      actions: [
        {
          label: 'Confirmar pago',
          class: 'btn btn-primary',
          onClick: async () => {
            const amount = parseFloat(content.querySelector('#pay-amount').value);
            if (!amount || amount <= 0) { showToast('Ingresa un monto', 'error'); return; }

            const newRemaining = Math.max(0, debt.remaining - amount);
            await Debts.put({ ...debt, remaining: newRemaining, paid_this_month: true });

            await Transactions.add({
              type: 'expense',
              amount,
              description: `Pago: ${debt.name}`,
              category: 'debt',
              date: Date.now(),
            });

            closeModal();

            if (newRemaining === 0) {
              // CELEBRATION
              soundDebtPaid().catch(() => {});
              spawnParticles(40, '#97C459');
              showToast(`🎉 ¡Liquidaste ${debt.name}! Eso es libertad financiera real.`, 'success', 5000);
            } else {
              showToast(`Pago de ${formatSoles(amount)} registrado`, 'success');
            }

            renderDebts(container);
          },
        },
        { label: 'Cancelar', class: 'btn btn-ghost', onClick: () => import('../ui/components.js').then(m => m.closeModal()) },
      ],
    });
  });
}

function showEditDebtModal(debt, container) {
  const priorities = [
    { value: 'critical', label: '🔴 Crítica' },
    { value: 'very_high', label: '🔴 Muy alta' },
    { value: 'high', label: '🟠 Alta' },
    { value: 'medium', label: '🟡 Media' },
  ];

  const content = document.createElement('div');
  content.className = 'flex flex-col gap-sm';
  content.innerHTML = `
    <div class="form-group">
      <label class="form-label">Monto pendiente (S/)</label>
      <input type="number" class="form-input" id="edit-remaining" value="${debt.remaining}" step="0.01">
    </div>
    <div class="form-group">
      <label class="form-label">Prioridad</label>
      <select class="form-input form-select" id="edit-priority">
        ${priorities.map(p => `<option value="${p.value}" ${debt.priority===p.value?'selected':''}>${p.label}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">Cuota fija (S/)</label>
      <input type="number" class="form-input" id="edit-cuota" value="${debt.cuota_amount || ''}">
    </div>
    <div class="form-group">
      <label class="form-label">Día del mes</label>
      <input type="number" class="form-input" id="edit-day" value="${debt.cuota_day || ''}" min="1" max="31">
    </div>
  `;

  import('../ui/components.js').then(({ openModal, closeModal }) => {
    openModal({
      title: `Editar: ${debt.name}`,
      content,
      actions: [
        {
          label: 'Guardar',
          class: 'btn btn-primary',
          onClick: async () => {
            const remaining = parseFloat(content.querySelector('#edit-remaining').value) || debt.remaining;
            const priority = content.querySelector('#edit-priority').value;
            const cuota_amount = parseFloat(content.querySelector('#edit-cuota').value) || null;
            const cuota_day = parseInt(content.querySelector('#edit-day').value) || null;
            await Debts.put({ ...debt, remaining, priority, cuota_amount, cuota_day });
            closeModal();
            renderDebts(container);
          },
        },
        { label: 'Cancelar', class: 'btn btn-ghost', onClick: () => import('../ui/components.js').then(m => m.closeModal()) },
      ],
    });
  });
}

function showAddDebtModal(container) {
  const content = document.createElement('div');
  content.className = 'flex flex-col gap-sm';
  content.innerHTML = `
    <div class="form-group">
      <label class="form-label">Nombre</label>
      <input class="form-input" id="new-name" placeholder="Ej: Banco, SUNAT">
    </div>
    <div class="form-group">
      <label class="form-label">Monto total (S/)</label>
      <input type="number" class="form-input" id="new-amount" placeholder="0.00">
    </div>
    <div class="form-group">
      <label class="form-label">Prioridad</label>
      <select class="form-input form-select" id="new-priority">
        <option value="critical">🔴 Crítica</option>
        <option value="very_high">🔴 Muy alta</option>
        <option value="high" selected>🟠 Alta</option>
        <option value="medium">🟡 Media</option>
      </select>
    </div>
    <div class="flex gap-sm">
      <div class="form-group flex-1">
        <label class="form-label">Cuota fija (S/)</label>
        <input type="number" class="form-input" id="new-cuota" placeholder="—">
      </div>
      <div class="form-group flex-1">
        <label class="form-label">Día del mes</label>
        <input type="number" class="form-input" id="new-day" placeholder="—" min="1" max="31">
      </div>
    </div>
  `;

  import('../ui/components.js').then(({ openModal, closeModal }) => {
    openModal({
      title: 'Nueva deuda',
      content,
      actions: [
        {
          label: 'Agregar',
          class: 'btn btn-primary',
          onClick: async () => {
            const name = content.querySelector('#new-name').value.trim();
            const amount = parseFloat(content.querySelector('#new-amount').value);
            const priority = content.querySelector('#new-priority').value;
            const cuota_amount = parseFloat(content.querySelector('#new-cuota').value) || null;
            const cuota_day = parseInt(content.querySelector('#new-day').value) || null;

            if (!name || !amount) { showToast('Completa los campos obligatorios', 'error'); return; }

            await Debts.add({ name, total_amount: amount, remaining: amount, priority, cuota_amount, cuota_day, paid_this_month: false });
            closeModal();
            renderDebts(container);
          },
        },
        { label: 'Cancelar', class: 'btn btn-ghost', onClick: () => import('../ui/components.js').then(m => m.closeModal()) },
      ],
    });
  });
}

const INTEREST_PRESETS = [
  { rate: 1,  label: '1% — Familia' },
  { rate: 2,  label: '2% — Amigo cercano' },
  { rate: 3,  label: '3% — Moderado' },
  { rate: 5,  label: '5% — Estándar informal' },
  { rate: 10, label: '10% — Alto / corto plazo' },
  { rate: 0,  label: 'Sin interés' },
  { rate: -1, label: 'Otro (ingresar manualmente)' },
];

function showAddLoanModal(container) {
  const content = document.createElement('div');
  content.className = 'flex flex-col gap-sm';
  content.innerHTML = `
    <div class="form-group">
      <label class="form-label">Dirección</label>
      <select class="form-input form-select" id="loan-dir">
        <option value="given">↗ Presté dinero</option>
        <option value="received">↙ Recibí un préstamo</option>
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">Nombre de la persona</label>
      <input class="form-input" id="loan-person" placeholder="Ej: Juan, Mamá">
    </div>
    <div class="form-group">
      <label class="form-label">Monto (S/)</label>
      <input type="number" class="form-input" id="loan-amount" placeholder="0.00">
    </div>
    <div class="form-group">
      <label class="form-label">Interés mensual</label>
      <select class="form-input form-select" id="loan-interest-preset">
        ${INTEREST_PRESETS.map(p => `<option value="${p.rate}">${p.label}</option>`).join('')}
      </select>
    </div>
    <div class="form-group hidden" id="loan-interest-custom-wrap">
      <label class="form-label">Tasa mensual (%)</label>
      <input type="number" class="form-input" id="loan-interest-custom" placeholder="0.0" step="0.5">
    </div>
    <div class="form-group">
      <label class="form-label">Fecha de devolución (opcional)</label>
      <input type="date" class="form-input" id="loan-due">
    </div>
    <div class="text-xs text-secondary italic" id="loan-total-preview"></div>
  `;

  const interestSel = content.querySelector('#loan-interest-preset');
  const customWrap = content.querySelector('#loan-interest-custom-wrap');
  const customInp = content.querySelector('#loan-interest-custom');
  const amountInp = content.querySelector('#loan-amount');
  const preview = content.querySelector('#loan-total-preview');

  function updatePreview() {
    const rate = parseFloat(interestSel.value === '-1' ? customInp.value : interestSel.value) || 0;
    const amount = parseFloat(amountInp.value) || 0;
    if (rate > 20) preview.innerHTML = '<span style="color:var(--amber)">⚠️ Tasa alta — asegúrate de que ambas partes lo tienen claro.</span>';
    else if (rate > 0 && amount > 0) preview.textContent = `Total a cobrar (1 mes): S/ ${(amount * (1 + rate/100)).toFixed(2)}`;
    else preview.textContent = '';
  }

  interestSel.addEventListener('change', () => {
    customWrap.classList.toggle('hidden', interestSel.value !== '-1');
    updatePreview();
  });
  amountInp.addEventListener('input', updatePreview);
  customInp.addEventListener('input', updatePreview);

  import('../ui/components.js').then(({ openModal, closeModal }) => {
    openModal({
      title: 'Registrar préstamo',
      content,
      actions: [
        {
          label: 'Guardar',
          class: 'btn btn-primary',
          onClick: async () => {
            const direction = content.querySelector('#loan-dir').value;
            const person_name = content.querySelector('#loan-person').value.trim();
            const amount = parseFloat(amountInp.value);
            let interest_rate = parseFloat(interestSel.value === '-1' ? customInp.value : interestSel.value) || 0;
            const due_date = content.querySelector('#loan-due').value ? new Date(content.querySelector('#loan-due').value).getTime() : null;

            if (!person_name || !amount) { showToast('Completa los campos obligatorios', 'error'); return; }

            await Loans.add({ direction, person_name, amount, interest_rate, due_date, status: 'active' });

            // If received, also create a debt entry
            if (direction === 'received') {
              await Debts.add({ name: `Préstamo de ${person_name}`, total_amount: amount, remaining: amount, priority: 'high', cuota_day: null, paid_this_month: false });
            }

            closeModal();
            renderDebts(container);
            showToast('Préstamo registrado', 'success');
          },
        },
        { label: 'Cancelar', class: 'btn btn-ghost', onClick: () => import('../ui/components.js').then(m => m.closeModal()) },
      ],
    });
  });
}
