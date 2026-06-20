/**
 * goals.js — Metas: Bloqueado / En espera / Activa
 * Milestones at 25/50/75/100%. Chained goals. "¿Puedo comprar esto?" 24h rule.
 */

import { Goals, Transactions } from '../core/db.js';
import { formatSoles, createProgressBar, sectionHeader, showToast, spawnParticles, emptyState } from '../ui/components.js';
import { soundGoalComplete, soundMilestone } from '../services/sounds.js';
import { navigate } from '../app.js';

export async function renderGoals(container) {
  container.innerHTML = '<div class="spinner" style="margin:40px auto"></div>';

  const goals = await Goals.getAll();

  container.innerHTML = '';
  container.classList.add('screen-enter');

  const header = document.createElement('div');
  header.className = 'flex justify-between items-center';
  header.innerHTML = '<h2>Mis metas</h2>';

  const addBtn = document.createElement('button');
  addBtn.className = 'btn btn-primary btn-sm';
  addBtn.textContent = '+ Meta';
  addBtn.onclick = () => showAddGoalModal(container);
  header.appendChild(addBtn);
  container.appendChild(header);

  // Check if any goals should auto-unlock
  await checkGoalUnlocks(goals);

  // "¿Puedo comprar esto?" button
  const impulseBtn = document.createElement('button');
  impulseBtn.className = 'btn btn-secondary btn-full mt-md';
  impulseBtn.innerHTML = '💭 ¿Puedo comprar esto?';
  impulseBtn.onclick = () => showImpulseCheck(container);
  container.appendChild(impulseBtn);

  // Grouped by status
  const locked = goals.filter(g => g.status === 'locked');
  const waiting = goals.filter(g => g.status === 'waiting');
  const active = goals.filter(g => g.status === 'active');
  const completed = goals.filter(g => g.status === 'completed');

  if (!goals.length) {
    container.appendChild(emptyState('🎯', 'Sin metas todavía. Agrega la primera — puede ser pequeña.'));
    return;
  }

  if (active.length) {
    container.appendChild(sectionHeader('Activas'));
    active.forEach(g => container.appendChild(buildGoalCard(g, container)));
  }

  if (waiting.length) {
    container.appendChild(sectionHeader('En espera de activarse'));
    waiting.forEach(g => container.appendChild(buildGoalCard(g, container)));
  }

  if (locked.length) {
    container.appendChild(sectionHeader('Bloqueadas'));
    locked.forEach(g => container.appendChild(buildGoalCard(g, container)));
  }

  if (completed.length) {
    container.appendChild(sectionHeader('Completadas'));
    completed.forEach(g => container.appendChild(buildGoalCard(g, container)));
  }
}

function buildGoalCard(goal, container) {
  const pct = goal.target_amount > 0 ? Math.min((goal.current_amount / goal.target_amount) * 100, 100) : 0;
  const stateIcon = { locked: '🔒', waiting: '⏳', active: '✅', completed: '🏆' };
  const monthsLeft = goal.monthly_target > 0
    ? Math.ceil((goal.target_amount - goal.current_amount) / goal.monthly_target)
    : null;

  const card = document.createElement('div');
  card.className = `card goal-card mt-sm ${goal.status === 'locked' ? 'locked' : ''}`;

  card.innerHTML = `
    <div class="flex justify-between items-center">
      <div class="flex items-center gap-sm">
        <span class="goal-state-icon">${stateIcon[goal.status] || '🎯'}</span>
        <div>
          <div class="bold">${goal.name}</div>
          ${goal.status === 'locked'
            ? `<div class="text-xs text-secondary italic">Se activa cuando: ${goal.unlock_condition}</div>`
            : goal.status === 'waiting'
            ? `<div class="text-xs text-amber">Lista para activar — ¡condición cumplida!</div>`
            : ''}
        </div>
      </div>
      <div class="text-right">
        <div class="bold">${formatSoles(goal.current_amount)} <span class="text-secondary text-xs">/ ${formatSoles(goal.target_amount)}</span></div>
        ${monthsLeft && goal.status === 'active' ? `<div class="text-xs text-secondary">${monthsLeft} meses aprox.</div>` : ''}
      </div>
    </div>
  `;

  if (goal.status === 'active' || goal.status === 'completed') {
    const pbWrap = document.createElement('div');
    pbWrap.className = 'mt-sm';
    pbWrap.appendChild(createProgressBar(pct, pct >= 100 ? 'gold' : 'blue'));
    const pctLabel = document.createElement('div');
    pctLabel.className = 'text-xs text-secondary mt-xs';
    pctLabel.textContent = `${Math.round(pct)}% completada`;
    pbWrap.appendChild(pctLabel);
    card.appendChild(pbWrap);
  }

  if (goal.status === 'waiting') {
    const activateBtn = document.createElement('button');
    activateBtn.className = 'btn btn-primary btn-sm mt-md';
    activateBtn.textContent = '¡Activar meta!';
    activateBtn.onclick = () => activateGoal(goal, container);
    card.appendChild(activateBtn);
  }

  if (goal.status === 'active') {
    const actions = document.createElement('div');
    actions.className = 'flex gap-sm mt-md';

    const addFundsBtn = document.createElement('button');
    addFundsBtn.className = 'btn btn-secondary btn-sm flex-1';
    addFundsBtn.textContent = '+ Aportar';
    addFundsBtn.onclick = () => showAddFundsModal(goal, container);

    actions.appendChild(addFundsBtn);
    card.appendChild(actions);
  }

  return card;
}

async function activateGoal(goal, container) {
  await Goals.put({ ...goal, status: 'active' });
  showToast(`Meta "${goal.name}" activada 🎯`, 'success');
  renderGoals(container);
}

async function checkGoalUnlocks(goals) {
  for (const g of goals) {
    if (g.status !== 'locked') continue;
    // Check if condition is met: look for a debt with the name
    if (g.unlock_condition?.toLowerCase().includes('pagado') || g.unlock_condition?.toLowerCase().includes('liquidado')) {
      const { Debts } = await import('../core/db.js');
      const debts = await Debts.getAll();
      const conditionName = g.unlock_condition.replace(/(pagado|liquidado)/gi, '').trim();
      const matchingDebt = debts.find(d => d.name.toLowerCase().includes(conditionName.toLowerCase()));
      if (matchingDebt && matchingDebt.remaining <= 0) {
        await Goals.put({ ...g, status: 'waiting' });
      }
    }
  }
}

function showAddFundsModal(goal, container) {
  const content = document.createElement('div');
  content.className = 'flex flex-col gap-sm';
  content.innerHTML = `
    <div class="form-group">
      <label class="form-label">¿Cuánto aportas? (S/)</label>
      <input type="number" class="form-input" id="funds-amount"
        placeholder="0.00" value="${goal.monthly_target || ''}" step="0.01">
    </div>
    <div class="text-secondary text-sm">
      Actual: ${formatSoles(goal.current_amount)} / Meta: ${formatSoles(goal.target_amount)}
    </div>
  `;

  import('../ui/components.js').then(({ openModal, closeModal }) => {
    openModal({
      title: `Aportar a: ${goal.name}`,
      content,
      actions: [
        {
          label: 'Confirmar aporte',
          class: 'btn btn-primary',
          onClick: async () => {
            const amount = parseFloat(content.querySelector('#funds-amount').value);
            if (!amount || amount <= 0) { showToast('Ingresa un monto', 'error'); return; }

            const prevPct = goal.target_amount > 0 ? (goal.current_amount / goal.target_amount) * 100 : 0;
            const newAmount = goal.current_amount + amount;
            const newPct = goal.target_amount > 0 ? (newAmount / goal.target_amount) * 100 : 0;

            await Goals.put({ ...goal, current_amount: newAmount, status: newPct >= 100 ? 'completed' : 'active' });

            await Transactions.add({
              type: 'expense',
              amount,
              description: `Aporte meta: ${goal.name}`,
              category: 'goals',
              date: Date.now(),
            });

            closeModal();

            // Milestone sounds
            const milestones = [25, 50, 75, 100];
            for (const m of milestones) {
              if (prevPct < m && newPct >= m) {
                if (m === 100) {
                  soundGoalComplete().catch(() => {});
                  spawnParticles(50, '#FFD700');
                  showToast(`🏆 ¡Completaste la meta "${goal.name}"! Eso es disciplina real.`, 'success', 6000);
                  // Propose next waiting goal
                  await proposeNextGoal(container);
                } else {
                  soundMilestone().catch(() => {});
                  spawnParticles(20, '#FFD700');
                  showToast(`🎯 ¡${m}% de "${goal.name}" completado!`, 'success');
                }
                break;
              }
            }

            renderGoals(container);
          },
        },
        { label: 'Cancelar', class: 'btn btn-ghost', onClick: () => import('../ui/components.js').then(m => m.closeModal()) },
      ],
    });
  });
}

async function proposeNextGoal(container) {
  const goals = await Goals.getAll();
  const nextWaiting = goals.find(g => g.status === 'waiting');
  if (!nextWaiting) return;

  setTimeout(() => {
    import('../ui/components.js').then(({ openModal, closeModal }) => {
      openModal({
        title: '¡Meta encadenada lista!',
        content: `<div class="text-secondary text-sm">
          Tu meta <strong>${nextWaiting.name}</strong> está esperando ser activada.
          ${nextWaiting.monthly_target ? `Con S/ ${nextWaiting.monthly_target}/mes la alcanzas en ${Math.ceil((nextWaiting.target_amount - nextWaiting.current_amount) / nextWaiting.monthly_target)} meses.` : ''}
        </div>`,
        actions: [
          { label: '¡Activarla ahora!', class: 'btn btn-primary', onClick: async () => { await activateGoal(nextWaiting, container); closeModal(); } },
          { label: 'Luego', class: 'btn btn-ghost', onClick: closeModal },
        ],
      });
    });
  }, 2000);
}

function showAddGoalModal(container) {
  const content = document.createElement('div');
  content.className = 'flex flex-col gap-sm';
  content.innerHTML = `
    <div class="form-group">
      <label class="form-label">¿Para qué es la meta?</label>
      <input class="form-input" id="goal-name" placeholder="Ej: Laptop nueva, Viaje, Fondo emergencia">
    </div>
    <div class="form-group">
      <label class="form-label">Monto objetivo (S/)</label>
      <input type="number" class="form-input" id="goal-target" placeholder="0.00">
    </div>
    <div class="form-group">
      <label class="form-label">Estado inicial</label>
      <select class="form-input form-select" id="goal-status">
        <option value="active">✅ Activa desde ya</option>
        <option value="locked">🔒 Bloqueada (tiene condición)</option>
      </select>
    </div>
    <div class="form-group hidden" id="unlock-condition-wrap">
      <label class="form-label">Condición de desbloqueo</label>
      <input class="form-input" id="unlock-condition" placeholder="Ej: BBVA pagado">
    </div>
    <div class="form-group">
      <label class="form-label">Meta mensual (S/, opcional)</label>
      <input type="number" class="form-input" id="goal-monthly" placeholder="¿Cuánto aportas por mes?">
    </div>
  `;

  const statusSel = content.querySelector('#goal-status');
  const unlockWrap = content.querySelector('#unlock-condition-wrap');
  statusSel.addEventListener('change', () => {
    unlockWrap.classList.toggle('hidden', statusSel.value !== 'locked');
  });

  import('../ui/components.js').then(({ openModal, closeModal }) => {
    openModal({
      title: 'Nueva meta',
      content,
      actions: [
        {
          label: 'Crear meta',
          class: 'btn btn-primary',
          onClick: async () => {
            const name = content.querySelector('#goal-name').value.trim();
            const target_amount = parseFloat(content.querySelector('#goal-target').value);
            const status = content.querySelector('#goal-status').value;
            const unlock_condition = content.querySelector('#unlock-condition').value.trim();
            const monthly_target = parseFloat(content.querySelector('#goal-monthly').value) || null;

            if (!name || !target_amount) { showToast('Completa los campos obligatorios', 'error'); return; }
            if (status === 'locked' && !unlock_condition) { showToast('Escribe la condición de desbloqueo', 'error'); return; }

            await Goals.add({ name, target_amount, current_amount: 0, status, unlock_condition, monthly_target });
            closeModal();
            renderGoals(container);
            showToast(`Meta "${name}" creada 🎯`, 'success');
          },
        },
        { label: 'Cancelar', class: 'btn btn-ghost', onClick: () => import('../ui/components.js').then(m => m.closeModal()) },
      ],
    });
  });
}

function showImpulseCheck(container) {
  const content = document.createElement('div');
  content.className = 'flex flex-col gap-sm';
  content.innerHTML = `
    <div class="form-group">
      <label class="form-label">¿Qué quieres comprar?</label>
      <input class="form-input" id="impulse-item" placeholder="Ej: Audífonos, Ropa, etc.">
    </div>
    <div class="form-group">
      <label class="form-label">¿Cuánto cuesta? (S/)</label>
      <input type="number" class="form-input" id="impulse-amount" placeholder="0.00">
    </div>
  `;

  import('../ui/components.js').then(({ openModal, closeModal }) => {
    openModal({
      title: '¿Puedo comprar esto?',
      content,
      actions: [
        {
          label: 'Analizar',
          class: 'btn btn-primary',
          onClick: async () => {
            const item = content.querySelector('#impulse-item').value.trim();
            const amount = parseFloat(content.querySelector('#impulse-amount').value);

            if (!item || !amount) { showToast('Completa los campos', 'error'); return; }
            closeModal();
            await showImpulseResult(item, amount, container);
          },
        },
        { label: 'Cancelar', class: 'btn btn-ghost', onClick: closeModal },
      ],
    });
  });
}

async function showImpulseResult(item, amount, container) {
  const { getDisponibleReal, getComprometido } = await import('../core/state.js');
  const disponible = getDisponibleReal();
  const comprometido = getComprometido();

  const canAfford = disponible >= amount;
  const impactPct = disponible > 0 ? (amount / disponible) * 100 : 100;

  const resultContent = document.createElement('div');
  resultContent.className = 'flex flex-col gap-md';

  const verdict = document.createElement('div');
  verdict.className = `alert-chip ${canAfford && impactPct < 30 ? 'success' : canAfford ? 'warning' : 'critical'}`;
  verdict.innerHTML = canAfford
    ? impactPct < 30
      ? `✅ Sí puedes comprarlo. Impacto: ${impactPct.toFixed(0)}% de tu disponible.`
      : `⚠️ Puedes, pero representa el ${impactPct.toFixed(0)}% de tu dinero disponible.`
    : `❌ No ahora. Te faltan ${formatSoles(amount - disponible)} para cubrirlo sin comprometer tus gastos.`;
  resultContent.appendChild(verdict);

  const detail = document.createElement('div');
  detail.className = 'text-sm text-secondary';
  detail.innerHTML = `
    Disponible real: <strong>${formatSoles(disponible)}</strong><br>
    Costo: <strong>${formatSoles(amount)}</strong><br>
    Quedaría: <strong class="${disponible - amount >= 0 ? 'text-green' : 'text-red'}">${formatSoles(disponible - amount)}</strong>
  `;
  resultContent.appendChild(detail);

  const ruleNote = document.createElement('div');
  ruleNote.className = 'alert-chip info';
  ruleNote.innerHTML = '⏰ <strong>Regla de las 24 horas:</strong> Si decides comprarlo, espera hasta mañana para confirmar que es una decisión real y no un impulso.';
  resultContent.appendChild(ruleNote);

  import('../ui/components.js').then(({ openModal, closeModal }) => {
    openModal({
      title: `¿${item}?`,
      content: resultContent,
      actions: [
        {
          label: 'Registrar como meta 🎯',
          class: 'btn btn-secondary',
          onClick: async () => {
            await Goals.add({ name: item, target_amount: amount, current_amount: 0, status: 'active', monthly_target: null });
            closeModal();
            showToast(`Meta "${item}" creada`, 'success');
            renderGoals(container);
          },
        },
        {
          label: 'Registrar gasto (pendiente 24h)',
          class: 'btn btn-ghost',
          onClick: async () => {
            await Transactions.add({
              type: 'expense',
              amount,
              description: item,
              category: 'impulse',
              date: Date.now(),
              pending_confirm: true,
              confirm_after: Date.now() + 24 * 60 * 60 * 1000,
            });
            closeModal();
            showToast(`Registrado como pendiente. Mañana te preguntaré si fue decisión real.`, 'info', 5000);
          },
        },
        { label: 'Cerrar', class: 'btn btn-ghost', onClick: closeModal },
      ],
    });
  });
}
