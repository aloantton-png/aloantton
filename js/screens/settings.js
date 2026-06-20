/**
 * settings.js — Configuration screen
 * Distribution rules editor, theme toggle, backup/restore.
 */

import { Config, Accounts, Debts, exportAll, importAll, isEmpty } from '../core/db.js';
import { showToast, confirm, sectionHeader } from '../ui/components.js';
import { navigate } from '../app.js';

export async function renderSettings(container) {
  container.innerHTML = '<div class="spinner" style="margin:40px auto"></div>';

  const [rules, accounts, debts] = await Promise.all([
    Config.get('distribution_rules'),
    Accounts.getAll(),
    Debts.getAll(),
  ]);

  container.innerHTML = '';
  container.classList.add('screen-enter');

  const header = document.createElement('h2');
  header.textContent = 'Configuración';
  container.appendChild(header);

  // ── Theme toggle ───────────────────────────────────────────────────
  container.appendChild(sectionHeader('Apariencia'));
  const themeCard = document.createElement('div');
  themeCard.className = 'card flex justify-between items-center';
  const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
  themeCard.innerHTML = `
    <span>Modo ${isDark ? 'oscuro' : 'claro'}</span>
    <button class="btn btn-secondary btn-sm" id="theme-toggle">Cambiar</button>
  `;
  themeCard.querySelector('#theme-toggle').onclick = () => {
    const html = document.documentElement;
    const currentTheme = html.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    html.setAttribute('data-theme', newTheme);
    Config.set('theme', newTheme);
    renderSettings(container);
  };
  container.appendChild(themeCard);

  // ── Distribution rules ─────────────────────────────────────────────
  container.appendChild(sectionHeader('Reglas de distribución'));

  const rulesNote = document.createElement('div');
  rulesNote.className = 'text-xs text-secondary italic mb-sm';
  rulesNote.textContent = 'Orden de prioridad: el dinero se asigna de arriba a abajo hasta agotarse.';
  container.appendChild(rulesNote);

  const rulesList = document.createElement('div');
  rulesList.className = 'flex flex-col gap-sm';
  container.appendChild(rulesList);

  const currentRules = rules ? [...rules] : [];

  function renderRulesList() {
    rulesList.innerHTML = '';
    currentRules.sort((a, b) => a.order - b.order).forEach((rule, i) => {
      const card = document.createElement('div');
      card.className = 'card flex items-center gap-sm';
      card.style.padding = '10px 14px';

      const amtLabel = rule.amount_type === 'fixed' ? `S/ ${rule.amount}`
        : rule.amount_type === 'percentage' ? `${rule.amount}%`
        : 'El resto';

      card.innerHTML = `
        <div class="flex flex-col gap-xs" style="width:28px;flex-shrink:0">
          <button class="btn btn-ghost" style="padding:2px;font-size:1rem" data-action="up" data-i="${i}" ${i===0?'disabled':''}>↑</button>
          <button class="btn btn-ghost" style="padding:2px;font-size:1rem" data-action="down" data-i="${i}" ${i===currentRules.length-1?'disabled':''}>↓</button>
        </div>
        <span class="badge blue" style="flex-shrink:0">${i+1}</span>
        <div style="flex:1;min-width:0">
          <div class="text-sm bold">${rule.dest_name}</div>
          <div class="text-xs text-secondary">${amtLabel}</div>
        </div>
        <button class="btn btn-ghost btn-sm" data-action="remove" data-i="${i}">✕</button>
      `;

      card.querySelectorAll('[data-action]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.dataset.i);
          if (btn.dataset.action === 'up' && idx > 0) {
            [currentRules[idx-1], currentRules[idx]] = [currentRules[idx], currentRules[idx-1]];
          } else if (btn.dataset.action === 'down' && idx < currentRules.length - 1) {
            [currentRules[idx+1], currentRules[idx]] = [currentRules[idx], currentRules[idx+1]];
          } else if (btn.dataset.action === 'remove') {
            currentRules.splice(idx, 1);
          }
          currentRules.forEach((r, j) => r.order = j + 1);
          renderRulesList();
        });
      });

      rulesList.appendChild(card);
    });
  }
  renderRulesList();

  const addRuleBtn = document.createElement('button');
  addRuleBtn.className = 'btn btn-secondary btn-full mt-sm';
  addRuleBtn.textContent = '+ Agregar regla';
  addRuleBtn.onclick = () => showAddRuleModal(accounts, debts, currentRules, renderRulesList);
  container.appendChild(addRuleBtn);

  const saveRulesBtn = document.createElement('button');
  saveRulesBtn.className = 'btn btn-primary btn-full mt-sm';
  saveRulesBtn.textContent = 'Guardar reglas';
  saveRulesBtn.onclick = async () => {
    await Config.set('distribution_rules', currentRules);
    showToast('Reglas guardadas', 'success');
  };
  container.appendChild(saveRulesBtn);

  // ── Accounts management ────────────────────────────────────────────
  container.appendChild(sectionHeader('Cuentas'));
  const accsCard = document.createElement('div');
  accsCard.className = 'flex flex-col gap-sm';
  accounts.forEach(acc => {
    const row = document.createElement('div');
    row.className = 'card flex justify-between items-center';
    row.style.padding = '10px 14px';
    row.innerHTML = `
      <div>${acc.emoji || '🏦'} <strong>${acc.name}</strong> <span class="text-secondary text-sm">(${acc.role})</span></div>
      <button class="btn btn-ghost btn-sm" data-acc-id="${acc.id}">Editar</button>
    `;
    row.querySelector('button').onclick = () => showEditAccountModal(acc, container);
    accsCard.appendChild(row);
  });
  container.appendChild(accsCard);

  // ── Backup & Restore ───────────────────────────────────────────────
  container.appendChild(sectionHeader('Respaldo de datos'));

  const backupCard = document.createElement('div');
  backupCard.className = 'card flex flex-col gap-md';
  backupCard.innerHTML = `
    <div class="text-secondary text-sm">
      Tu historial completo — transacciones, deudas, metas, configuración — en un archivo .json.
    </div>
  `;

  const downloadBtn = document.createElement('button');
  downloadBtn.className = 'btn btn-primary btn-full';
  downloadBtn.innerHTML = '⬇ Descargar respaldo';
  downloadBtn.onclick = async () => {
    const data = await exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `liev_backup_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Respaldo descargado', 'success');
  };
  backupCard.appendChild(downloadBtn);

  const restoreInput = document.createElement('input');
  restoreInput.type = 'file';
  restoreInput.accept = '.json';
  restoreInput.style.display = 'none';
  restoreInput.onchange = async () => {
    const file = restoreInput.files[0];
    if (!file) return;

    const ok = await confirm('¿Restaurar respaldo?', 'Esto reemplazará TODOS tus datos actuales con los del archivo. ¿Continuar?');
    if (!ok) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      await importAll(data);
      showToast('Datos restaurados correctamente', 'success');
      navigate('dashboard');
    } catch (e) {
      showToast('El archivo no es válido', 'error');
    }
  };

  const restoreBtn = document.createElement('button');
  restoreBtn.className = 'btn btn-secondary btn-full';
  restoreBtn.innerHTML = '⬆ Restaurar desde archivo';
  restoreBtn.onclick = () => restoreInput.click();

  backupCard.appendChild(restoreBtn);
  backupCard.appendChild(restoreInput);
  container.appendChild(backupCard);

  // ── Google Drive (stub) ────────────────────────────────────────────
  container.appendChild(sectionHeader('Google Drive (próximamente)'));
  const driveCard = document.createElement('div');
  driveCard.className = 'card';
  driveCard.innerHTML = `
    <div class="text-secondary text-sm italic">
      El respaldo automático a Google Drive está preparado en el código.
      Para activarlo, configura tu CLIENT_ID en <code>js/services/drive.js</code>
      y conecta tus credenciales de Google Cloud Console.
    </div>
  `;
  container.appendChild(driveCard);

  // ── Danger zone ────────────────────────────────────────────────────
  container.appendChild(sectionHeader('Zona de peligro'));
  const resetBtn = document.createElement('button');
  resetBtn.className = 'btn btn-danger btn-full';
  resetBtn.textContent = '⚠ Borrar todos los datos';
  resetBtn.onclick = async () => {
    const ok = await confirm('¿Borrar todo?', 'Esta acción borrará TODOS tus datos de LIEV. Esto no se puede deshacer. ¿Seguro?');
    if (!ok) return;
    const ok2 = await confirm('Última confirmación', 'Escribe "BORRAR" mentalmente y confirma que quieres perder todo el historial.');
    if (!ok2) return;
    await indexedDB.deleteDatabase('liev_db');
    location.reload();
  };
  container.appendChild(resetBtn);
}

function showAddRuleModal(accounts, debts, currentRules, rerenderFn) {
  const destinations = [
    ...accounts.map(a => ({ type: 'account', id: a.id, name: a.name })),
    ...debts.map(d => ({ type: 'debt', id: d.id, name: d.name })),
  ];

  const content = document.createElement('div');
  content.className = 'flex flex-col gap-sm';
  content.innerHTML = `
    <div class="form-group">
      <label class="form-label">Destino</label>
      <select class="form-input form-select" id="rule-dest">
        ${destinations.map(d => `<option value="${d.type}:${d.id}" data-name="${d.name}">${d.type === 'account' ? '🏦' : '💳'} ${d.name}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">Tipo de monto</label>
      <select class="form-input form-select" id="rule-type">
        <option value="fixed">Monto fijo (S/)</option>
        <option value="percentage">Porcentaje (%)</option>
        <option value="rest">El resto</option>
      </select>
    </div>
    <div class="form-group" id="rule-amount-wrap">
      <label class="form-label">Monto</label>
      <input type="number" class="form-input" id="rule-amount" placeholder="0">
    </div>
  `;

  const typeSel = content.querySelector('#rule-type');
  const amountWrap = content.querySelector('#rule-amount-wrap');
  typeSel.addEventListener('change', () => {
    amountWrap.style.display = typeSel.value === 'rest' ? 'none' : '';
  });

  import('../ui/components.js').then(({ openModal, closeModal }) => {
    openModal({
      title: 'Nueva regla',
      content,
      actions: [
        {
          label: 'Agregar',
          class: 'btn btn-primary',
          onClick: () => {
            const destSel = content.querySelector('#rule-dest');
            const opt = destSel.options[destSel.selectedIndex];
            const [dest_type, dest_id_raw] = destSel.value.split(':');
            const dest_id = isNaN(dest_id_raw) ? dest_id_raw : parseInt(dest_id_raw);
            const amount_type = typeSel.value;
            const amount = parseFloat(content.querySelector('#rule-amount').value) || 0;

            if (amount_type !== 'rest' && !amount) { import('../ui/components.js').then(m => m.showToast('Ingresa el monto', 'error')); return; }

            const newRule = {
              order: currentRules.length + 1,
              dest_type,
              dest_id,
              dest_name: opt.dataset.name,
              amount_type,
              amount,
            };
            currentRules.push(newRule);
            closeModal();
            rerenderFn();
          },
        },
        { label: 'Cancelar', class: 'btn btn-ghost', onClick: () => import('../ui/components.js').then(m => m.closeModal()) },
      ],
    });
  });
}

function showEditAccountModal(acc, container) {
  const roles = ['operation', 'personal', 'savings', 'other'];
  const content = document.createElement('div');
  content.className = 'flex flex-col gap-sm';
  content.innerHTML = `
    <div class="form-group">
      <label class="form-label">Nombre</label>
      <input class="form-input" id="acc-name" value="${acc.name}">
    </div>
    <div class="form-group">
      <label class="form-label">Rol</label>
      <select class="form-input form-select" id="acc-role">
        ${roles.map(r => `<option value="${r}" ${acc.role===r?'selected':''}>${r}</option>`).join('')}
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">Saldo actual (S/)</label>
      <input type="number" class="form-input" id="acc-balance" value="${acc.balance || 0}" step="0.01">
    </div>
    <div class="form-group">
      <label class="form-label">Emoji</label>
      <input class="form-input" id="acc-emoji" value="${acc.emoji || '🏦'}" maxlength="2">
    </div>
  `;

  import('../ui/components.js').then(({ openModal, closeModal }) => {
    openModal({
      title: `Editar: ${acc.name}`,
      content,
      actions: [
        {
          label: 'Guardar',
          class: 'btn btn-primary',
          onClick: async () => {
            const { Accounts } = await import('../core/db.js');
            await Accounts.put({
              ...acc,
              name: content.querySelector('#acc-name').value.trim(),
              role: content.querySelector('#acc-role').value,
              balance: parseFloat(content.querySelector('#acc-balance').value) || 0,
              emoji: content.querySelector('#acc-emoji').value || '🏦',
            });
            closeModal();
            renderSettings(container);
          },
        },
        { label: 'Cancelar', class: 'btn btn-ghost', onClick: () => import('../ui/components.js').then(m => m.closeModal()) },
      ],
    });
  });
}
