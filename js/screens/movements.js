/**
 * movements.js — Income and expense registration
 * Uses real source names, never internal labels.
 */

import { IncomeSources, Accounts, Transactions, FixedExpenses } from '../core/db.js';
import { proposeDistribution } from '../services/distribution.js';
import { formatSoles, showToast, openModal, closeModal, spawnMoneyFloat } from '../ui/components.js';
import { soundIncome, soundPaymentConfirmed } from '../services/sounds.js';
import { navigate } from '../app.js';

const EXPENSE_CATEGORIES = [
  { id: 'food', label: 'Alimentación', emoji: '🍔' },
  { id: 'transport', label: 'Transporte', emoji: '🚗' },
  { id: 'health', label: 'Salud', emoji: '🏥' },
  { id: 'entertainment', label: 'Entretenimiento', emoji: '🎬' },
  { id: 'home', label: 'Hogar', emoji: '🏠' },
  { id: 'pets', label: 'Mascotas', emoji: '🐕' },
  { id: 'personal', label: 'Personal', emoji: '👤' },
  { id: 'debt', label: 'Deuda', emoji: '💳' },
  { id: 'other', label: 'Otro', emoji: '📌' },
];

export async function renderMovements(container, mode = 'choose') {
  container.innerHTML = '';
  container.classList.add('screen-enter');

  const backBtn = document.createElement('button');
  backBtn.className = 'btn btn-ghost text-sm';
  backBtn.innerHTML = '← Volver';
  backBtn.onclick = () => navigate('dashboard');
  container.appendChild(backBtn);

  if (mode === 'choose') {
    renderChoose(container);
  } else if (mode === 'income') {
    await renderIncomeSelect(container);
  } else if (mode === 'expense') {
    renderExpenseForm(container);
  }
}

function renderChoose(container) {
  const title = document.createElement('h2');
  title.className = 'mt-md';
  title.textContent = '¿Qué quieres registrar?';
  container.appendChild(title);

  const options = document.createElement('div');
  options.className = 'flex flex-col gap-md mt-lg';
  options.innerHTML = `
    <div class="card card-interactive source-card" id="pick-income">
      <div class="source-icon">💰</div>
      <div>
        <div class="bold">Ingreso</div>
        <div class="text-secondary text-sm">Registrar dinero que recibiste</div>
      </div>
    </div>
    <div class="card card-interactive source-card" id="pick-expense">
      <div class="source-icon">💸</div>
      <div>
        <div class="bold">Gasto</div>
        <div class="text-secondary text-sm">Registrar dinero que salió</div>
      </div>
    </div>
  `;
  options.querySelector('#pick-income').onclick = () => { container.innerHTML = ''; renderMovements(container, 'income'); };
  options.querySelector('#pick-expense').onclick = () => { container.innerHTML = ''; renderMovements(container, 'expense'); };
  container.appendChild(options);
}

async function renderIncomeSelect(container) {
  const sources = await IncomeSources.getAll();

  const title = document.createElement('h2');
  title.className = 'mt-md';
  title.textContent = '¿De dónde viene el ingreso?';
  container.appendChild(title);

  const list = document.createElement('div');
  list.className = 'flex flex-col gap-sm mt-md';

  sources.forEach(src => {
    const card = document.createElement('div');
    card.className = 'card card-interactive source-card';

    const emoji = src.type === 'platform' ? (src.emoji || '📱') : '🚀';
    card.innerHTML = `
      <div class="source-icon">${emoji}</div>
      <div>
        <div class="bold">${src.name}</div>
        <div class="text-secondary text-sm">${src.type === 'platform' ? 'Plataforma' : 'Emprendimiento'}</div>
      </div>
    `;
    card.onclick = () => renderIncomeForm(container, src);
    list.appendChild(card);
  });

  // Manual income option
  const manual = document.createElement('div');
  manual.className = 'card card-interactive source-card';
  manual.innerHTML = `
    <div class="source-icon">➕</div>
    <div>
      <div class="bold">Otro ingreso</div>
      <div class="text-secondary text-sm">Ingreso que no está en la lista</div>
    </div>
  `;
  manual.onclick = () => renderIncomeForm(container, null);
  list.appendChild(manual);

  container.appendChild(list);
}

function renderIncomeForm(container, source) {
  container.innerHTML = '';
  container.classList.add('screen-enter');

  const backBtn = document.createElement('button');
  backBtn.className = 'btn btn-ghost text-sm';
  backBtn.innerHTML = '← Volver';
  backBtn.onclick = () => renderMovements(container, 'income');
  container.appendChild(backBtn);

  const title = document.createElement('h2');
  title.className = 'mt-md';
  title.textContent = source ? source.name : 'Otro ingreso';
  container.appendChild(title);

  const isRecurring = source && (source.type === 'platform' || (source.clients?.length > 0));
  const projected = source?.projected_monthly || source?.clients?.[0]?.projected_amount || 0;

  // If source has clients, allow selecting which client
  let clientSelector = null;
  if (source?.clients?.length > 1) {
    const wrap = document.createElement('div');
    wrap.className = 'form-group mt-md';
    wrap.innerHTML = `<label class="form-label">¿De qué cliente?</label>`;
    const sel = document.createElement('select');
    sel.className = 'form-input form-select';
    sel.id = 'client-select';
    source.clients.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.name} — ${formatSoles(c.projected_amount)}`;
      opt.dataset.projected = c.projected_amount;
      sel.appendChild(opt);
    });
    wrap.appendChild(sel);
    container.appendChild(wrap);
    clientSelector = sel;

    // Update amount hint when client changes
    sel.addEventListener('change', () => {
      const opt = sel.options[sel.selectedIndex];
      updateAmountHint(parseFloat(opt.dataset.projected));
    });
  }

  // Projected vs real mechanism
  let variationMode = 'exact';

  const variationWrap = document.createElement('div');
  variationWrap.className = 'mt-md';

  if (isRecurring && projected > 0) {
    variationWrap.innerHTML = `
      <div class="section-label">Comparado con lo habitual (${formatSoles(projected)})</div>
      <div class="flex gap-sm mt-xs">
        <button class="btn btn-secondary flex-1" data-mode="more">🔺 Más</button>
        <button class="btn btn-primary flex-1" data-mode="exact">✅ Lo habitual</button>
        <button class="btn btn-secondary flex-1" data-mode="less">🔻 Menos</button>
      </div>
      <div id="variation-detail" class="mt-sm hidden">
        <div class="form-group">
          <label class="form-label" id="variation-label">¿Cuánto más? (S/)</label>
          <input type="number" class="form-input" id="variation-amount" placeholder="0.00">
        </div>
        <div class="form-group mt-sm">
          <label class="form-label">Razón (opcional)</label>
          <select class="form-input form-select" id="variation-reason">
            <option value="">— Sin especificar —</option>
          </select>
        </div>
      </div>
    `;
    container.appendChild(variationWrap);

    const reasonSel = variationWrap.querySelector('#variation-reason');
    const variationDetail = variationWrap.querySelector('#variation-detail');
    const variationLabel = variationWrap.querySelector('#variation-label');

    variationWrap.querySelectorAll('[data-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        variationWrap.querySelectorAll('[data-mode]').forEach(b => b.className = 'btn btn-secondary flex-1');
        btn.className = 'btn btn-primary flex-1';
        variationMode = btn.dataset.mode;

        if (variationMode === 'exact') {
          variationDetail.classList.add('hidden');
          return;
        }

        variationDetail.classList.remove('hidden');

        const isMore = variationMode === 'more';
        variationLabel.textContent = isMore ? '¿Cuánto más? (S/)' : '¿Cuánto menos? (S/)';

        reasonSel.innerHTML = '<option value="">— Sin especificar —</option>';
        const reasons = isMore
          ? ['Pagó extra', 'Bono / Gratificación', 'CTS', 'Trabajo adicional']
          : ['Servicio parcial', 'Cancelado', 'Falta injustificada', 'Descuento'];
        reasons.forEach(r => { const o = document.createElement('option'); o.value = r; o.textContent = r; reasonSel.appendChild(o); });
      });
    });
  }

  // Amount input
  const amountWrap = document.createElement('div');
  amountWrap.className = 'form-group mt-md';
  amountWrap.innerHTML = `
    <label class="form-label">Monto recibido (S/)</label>
    <input type="number" class="form-input" id="income-amount" placeholder="0.00" step="0.01" min="0"
      value="${variationMode === 'exact' && projected ? projected : ''}">
    <div class="text-xs text-secondary mt-xs" id="amount-hint"></div>
  `;
  container.appendChild(amountWrap);

  function updateAmountHint(proj) {
    const hint = container.querySelector('#amount-hint');
    if (hint && proj) hint.textContent = `Habitual: ${formatSoles(proj)}`;
    const inp = container.querySelector('#income-amount');
    if (inp && variationMode === 'exact') inp.value = proj;
  }
  if (projected) updateAmountHint(projected);

  // Description
  const descWrap = document.createElement('div');
  descWrap.className = 'form-group mt-sm';
  descWrap.innerHTML = `
    <label class="form-label">Descripción (opcional)</label>
    <input class="form-input" id="income-desc" placeholder="Ej: semana del 10 al 14">
  `;
  container.appendChild(descWrap);

  // Date
  const dateWrap = document.createElement('div');
  dateWrap.className = 'form-group mt-sm';
  const today = new Date().toISOString().slice(0, 10);
  dateWrap.innerHTML = `
    <label class="form-label">Fecha</label>
    <input type="date" class="form-input" id="income-date" value="${today}">
  `;
  container.appendChild(dateWrap);

  // Submit
  const submitBtn = document.createElement('button');
  submitBtn.className = 'btn btn-primary btn-full mt-lg';
  submitBtn.textContent = 'Ver distribución propuesta →';
  submitBtn.onclick = async () => {
    const amountInp = container.querySelector('#income-amount');
    let finalAmount = parseFloat(amountInp.value);

    if (isRecurring && projected && variationMode !== 'exact') {
      const varAmt = parseFloat(variationWrap.querySelector('#variation-amount')?.value || '0') || 0;
      if (variationMode === 'more') finalAmount = projected + varAmt;
      else finalAmount = projected - varAmt;
    }

    if (!finalAmount || finalAmount <= 0) { showToast('Ingresa un monto válido', 'error'); return; }

    const desc = container.querySelector('#income-desc')?.value.trim();
    const date = container.querySelector('#income-date')?.value;
    const clientId = clientSelector?.value;

    await showDistributionProposal(container, {
      amount: finalAmount,
      source,
      description: desc || source?.name || 'Ingreso',
      date: new Date(date).getTime(),
      clientId,
      variationMode,
      projected,
    });
  };
  container.appendChild(submitBtn);
}

async function showDistributionProposal(container, incomeData) {
  const proposal = await proposeDistribution(incomeData.amount, incomeData.description);

  container.innerHTML = '';
  container.classList.add('screen-enter');

  const title = document.createElement('h2');
  title.textContent = 'Distribución propuesta';
  container.appendChild(title);

  const summary = document.createElement('div');
  summary.className = 'card mt-md';
  summary.innerHTML = `
    <div class="text-secondary text-sm">Entraron <strong class="text-green">${formatSoles(incomeData.amount)}</strong> de <strong>${incomeData.description}</strong></div>
    <div class="divider"></div>
    ${proposal.map(p => `
      <div class="distribution-row">
        <span class="distribution-dest">${p.dest_name}</span>
        <span class="distribution-amount">${formatSoles(p.amount)}</span>
      </div>
    `).join('')}
  `;
  container.appendChild(summary);

  const note = document.createElement('div');
  note.className = 'alert-chip info mt-md';
  note.innerHTML = '💡 Puedes ajustar los montos antes de confirmar.';
  container.appendChild(note);

  const actions = document.createElement('div');
  actions.className = 'flex flex-col gap-sm mt-lg';

  const confirmBtn = document.createElement('button');
  confirmBtn.className = 'btn btn-primary btn-full';
  confirmBtn.textContent = 'Confirmar distribución ✓';
  confirmBtn.onclick = async () => {
    await confirmIncome(incomeData, proposal);
  };

  const adjustBtn = document.createElement('button');
  adjustBtn.className = 'btn btn-secondary btn-full';
  adjustBtn.textContent = 'Ajustar montos';
  adjustBtn.onclick = () => renderAdjustDistribution(container, incomeData, proposal);

  actions.appendChild(confirmBtn);
  actions.appendChild(adjustBtn);
  container.appendChild(actions);
}

function renderAdjustDistribution(container, incomeData, proposal) {
  container.innerHTML = '';
  container.classList.add('screen-enter');

  const title = document.createElement('h2');
  title.textContent = 'Ajustar distribución';
  container.appendChild(title);

  const inputs = [];
  const form = document.createElement('div');
  form.className = 'flex flex-col gap-sm mt-md';

  proposal.forEach(p => {
    const row = document.createElement('div');
    row.className = 'flex justify-between items-center gap-md';
    row.innerHTML = `<label class="form-label" style="flex:1">${p.dest_name}</label>`;
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.className = 'form-input';
    inp.style.width = '120px';
    inp.value = p.amount.toFixed(2);
    inp.step = '0.01';
    inputs.push({ item: p, input: inp });
    row.appendChild(inp);
    form.appendChild(row);
  });

  container.appendChild(form);

  const confirmBtn = document.createElement('button');
  confirmBtn.className = 'btn btn-primary btn-full mt-lg';
  confirmBtn.textContent = 'Confirmar con estos montos';
  confirmBtn.onclick = async () => {
    const adjusted = proposal.map((p, i) => ({
      ...p,
      amount: parseFloat(inputs[i].input.value) || 0,
    }));
    await confirmIncome(incomeData, adjusted);
  };
  container.appendChild(confirmBtn);
}

async function confirmIncome(incomeData, distribution) {
  const { applyDistribution } = await import('../services/distribution.js');

  // Save transaction
  const txId = await Transactions.add({
    type: 'income',
    amount: incomeData.amount,
    description: incomeData.description,
    date: incomeData.date || Date.now(),
    source_id: incomeData.source?.id,
    source_name: incomeData.description,
    distribution,
  });

  // Apply distribution
  await applyDistribution(distribution, txId);

  // Sound + animation
  soundIncome().catch(() => {});

  showToast(`S/ ${incomeData.amount.toFixed(2)} registrado ✓`, 'success');
  navigate('dashboard');
}

// ── EXPENSE FORM ─────────────────────────────────────────────────────
async function renderExpenseForm(container) {
  const accounts = await Accounts.getAll();
  const fixedExp = await FixedExpenses.getAll();

  const title = document.createElement('h2');
  title.className = 'mt-md';
  title.textContent = 'Registrar gasto';
  container.appendChild(title);

  const form = document.createElement('div');
  form.className = 'flex flex-col gap-md mt-md';

  // Fixed expense quick-select
  const unpaid = fixedExp.filter(e => !e.paid_this_month && e.day);
  if (unpaid.length) {
    const qwrap = document.createElement('div');
    qwrap.className = 'form-group';
    qwrap.innerHTML = `
      <label class="form-label">¿Es un gasto fijo pendiente?</label>
      <select class="form-input form-select" id="fixed-select">
        <option value="">— No, es otro gasto —</option>
        ${unpaid.map(e => `<option value="${e.id}" data-amount="${e.amount}" data-name="${e.name}">${e.emoji || '📌'} ${e.name} — ${formatSoles(e.amount)}</option>`).join('')}
      </select>
    `;
    form.appendChild(qwrap);

  }

  // Remaining fields appended as DOM nodes to preserve existing event listeners
  const fieldsHTML = `
    <div class="form-group">
      <label class="form-label">Monto (S/)</label>
      <input type="number" class="form-input" id="expense-amount" placeholder="0.00" step="0.01" min="0">
    </div>
    <div class="form-group">
      <label class="form-label">Descripción</label>
      <input class="form-input" id="expense-desc" placeholder="¿En qué gastaste?">
    </div>
    <div class="form-group">
      <label class="form-label">Categoría</label>
      <select class="form-input form-select" id="expense-cat">
        ${EXPENSE_CATEGORIES.map(c => `<option value="${c.id}">${c.emoji} ${c.label}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">Cuenta</label>
      <select class="form-input form-select" id="expense-account">
        ${accounts.map(a => `<option value="${a.id}">${a.name}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">Fecha</label>
      <input type="date" class="form-input" id="expense-date" value="${new Date().toISOString().slice(0,10)}">
    </div>
  `;
  form.insertAdjacentHTML('beforeend', fieldsHTML);

  // Wire up fixed-expense autofill now that the fields exist
  const fixedSel = form.querySelector('#fixed-select');
  if (fixedSel) {
    fixedSel.addEventListener('change', e => {
      const opt = e.target.options[e.target.selectedIndex];
      if (opt.dataset.amount) {
        form.querySelector('#expense-amount').value = opt.dataset.amount;
        form.querySelector('#expense-desc').value = opt.dataset.name;
      }
    });
  }

  container.appendChild(form);

  const submitBtn = document.createElement('button');
  submitBtn.className = 'btn btn-primary btn-full mt-lg';
  submitBtn.textContent = 'Registrar gasto';
  submitBtn.onclick = async () => {
    const amount = parseFloat(form.querySelector('#expense-amount').value);
    const desc = form.querySelector('#expense-desc').value.trim();
    const cat = form.querySelector('#expense-cat').value;
    const accountId = parseInt(form.querySelector('#expense-account').value);
    const date = new Date(form.querySelector('#expense-date').value).getTime();
    const fixedId = form.querySelector('#fixed-select')?.value;

    if (!amount || amount <= 0) { showToast('Ingresa un monto válido', 'error'); return; }
    if (!desc) { showToast('Describe el gasto', 'error'); return; }

    await Transactions.add({ type: 'expense', amount, description: desc, category: cat, account_id: accountId, date });

    // Deduct from account
    const accounts2 = await Accounts.getAll();
    const acc = accounts2.find(a => a.id === accountId);
    if (acc) await Accounts.put({ ...acc, balance: (acc.balance || 0) - amount });

    // Mark fixed expense as paid
    if (fixedId) {
      const fe = await FixedExpenses.get(parseInt(fixedId));
      if (fe) await FixedExpenses.put({ ...fe, paid_this_month: true });
    }

    soundPaymentConfirmed().catch(() => {});
    showToast(`Gasto registrado — ${formatSoles(amount)}`, 'success');
    navigate('dashboard');
  };
  container.appendChild(submitBtn);
}
