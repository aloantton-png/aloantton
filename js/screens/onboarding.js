/**
 * onboarding.js — Conversational onboarding flow (8 steps)
 */

import { Config } from '../core/db.js';
import { seedData } from '../core/seed.js';
import { showToast } from '../ui/components.js';
import { navigate } from '../app.js';

const PLATFORMS = ['Uber', 'InDriver', 'Rappi', 'Glovo', 'DiDi'];

let _answers = {
  name: '',
  work_types: [],
  platforms: [],
  platform_other: '',
  emprendimientos: [],
  salary_day: null,
  accounts: [],
  debts: [],
};

let _currentStep = 0;

export function renderOnboarding(container) {
  _answers = { name: '', work_types: [], platforms: [], platform_other: '', emprendimientos: [], salary_day: null, accounts: [], debts: [] };
  _currentStep = 0;
  showStep(container, 0);
}

function showStep(container, step) {
  container.innerHTML = '';
  container.style.padding = '0';
  _currentStep = step;

  const steps = [
    stepWelcome,
    stepWorkType,
    stepPlatforms,
    stepEmprendimiento,
    stepSalaryDay,
    stepAccounts,
    stepDebts,
    stepConfirm,
  ];

  // Skip steps based on answers
  if (step === 2 && !_answers.work_types.includes('platforms')) return showStep(container, 3);
  if (step === 3 && !_answers.work_types.includes('emprendimiento')) return showStep(container, 4);
  if (step === 4 && !_answers.work_types.includes('salary')) return showStep(container, 5);

  if (step >= steps.length) return finishOnboarding(container);

  const el = steps[step](container);
  container.appendChild(el);
  el.classList.add('screen-enter');
}

function nav(container, back, forward, onNext) {
  const div = document.createElement('div');
  div.className = 'onboarding-nav';
  if (back > 0) {
    const btnBack = document.createElement('button');
    btnBack.className = 'btn btn-secondary';
    btnBack.textContent = '← Atrás';
    btnBack.onclick = () => showStep(container, back);
    div.appendChild(btnBack);
  }
  const btnNext = document.createElement('button');
  btnNext.className = 'btn btn-primary';
  btnNext.style.flex = '1';
  btnNext.textContent = forward >= 7 ? 'Activar LIEV →' : 'Siguiente →';
  btnNext.onclick = () => {
    if (onNext && !onNext()) return;
    showStep(container, forward);
  };
  div.appendChild(btnNext);
  return div;
}

function stepWelcome() {
  const el = document.createElement('div');
  el.className = 'onboarding-screen';
  el.innerHTML = `
    <div class="onboarding-top" style="align-items:center;text-align:center;gap:24px">
      <div style="font-size:4rem">🦁</div>
      <div>
        <div class="onboarding-q" style="font-size:1.75rem">Hola.</div>
        <div class="onboarding-sub" style="margin-bottom:0;font-size:1rem">
          Soy LIEV. Vamos a ordenar tus finanzas — no para siempre, sino
          <em>empezando hoy</em>. Sin tecnicismos, sin fórmulas difíciles.
          Solo claridad brutal sobre tu dinero.
        </div>
      </div>
      <div class="form-group" style="width:100%;text-align:left">
        <label class="form-label">¿Cómo te llamo?</label>
        <input class="form-input" id="onboarding-name" placeholder="Tu nombre" value="${_answers.name}" autocomplete="given-name">
      </div>
      <div class="text-secondary text-sm italic">
        "La pregunta que siempre respondo: entró dinero, ¿qué hago exactamente con él ahora mismo?"
      </div>
    </div>
  `;
  const navEl = document.createElement('div');
  navEl.className = 'onboarding-nav';
  const btn = document.createElement('button');
  btn.className = 'btn btn-primary btn-full';
  btn.textContent = 'Empecemos →';
  btn.onclick = () => {
    const nameVal = el.querySelector('#onboarding-name').value.trim();
    if (!nameVal) { showToast('¿Cómo te llamo?', 'error'); return; }
    _answers.name = nameVal;
    showStep(el.parentElement || document.querySelector('#screen'), 1);
  };
  navEl.appendChild(btn);
  el.appendChild(navEl);
  return el;
}

function stepWorkType(container) {
  const el = document.createElement('div');
  el.className = 'onboarding-screen';

  const options = [
    { id: 'salary', label: 'Tengo un sueldo fijo', emoji: '💼' },
    { id: 'platforms', label: 'Trabajo con plataformas digitales', emoji: '📱' },
    { id: 'emprendimiento', label: 'Tengo un emprendimiento propio', emoji: '🚀' },
  ];

  const selected = new Set(_answers.work_types);

  el.innerHTML = `
    <div class="onboarding-top">
      <div class="onboarding-step">Paso 1 de 7</div>
      <div class="onboarding-q">¿Cuál de estas describe tu situación?</div>
      <div class="onboarding-sub">Puedes marcar más de una.</div>
      <div class="onboarding-options" id="work-opts"></div>
    </div>
  `;

  const opts = el.querySelector('#work-opts');
  options.forEach(opt => {
    const div = document.createElement('div');
    div.className = `check-option ${selected.has(opt.id) ? 'selected' : ''}`;
    div.innerHTML = `<div class="check-box"></div><span>${opt.emoji} ${opt.label}</span>`;
    div.onclick = () => {
      if (selected.has(opt.id)) { selected.delete(opt.id); div.classList.remove('selected'); }
      else { selected.add(opt.id); div.classList.add('selected'); }
    };
    opts.appendChild(div);
  });

  el.appendChild(nav(container, 0, 2, () => {
    if (selected.size === 0) { showToast('Elige al menos una opción', 'error'); return false; }
    _answers.work_types = [...selected];
    return true;
  }));

  return el;
}

function stepPlatforms(container) {
  const el = document.createElement('div');
  el.className = 'onboarding-screen';

  const selected = new Set(_answers.platforms);
  let other = _answers.platform_other;

  el.innerHTML = `
    <div class="onboarding-top">
      <div class="onboarding-step">Paso 2 de 7</div>
      <div class="onboarding-q">¿En cuáles plataformas trabajas?</div>
      <div class="onboarding-options" id="plat-opts"></div>
      <div class="form-group mt-md">
        <label class="form-label">Otra plataforma (opcional)</label>
        <input class="form-input" id="plat-other" placeholder="Nombre de la plataforma" value="${other}">
      </div>
    </div>
  `;

  const opts = el.querySelector('#plat-opts');
  PLATFORMS.forEach(p => {
    const div = document.createElement('div');
    div.className = `check-option ${selected.has(p) ? 'selected' : ''}`;
    div.innerHTML = `<div class="check-box"></div><span>${p}</span>`;
    div.onclick = () => {
      if (selected.has(p)) { selected.delete(p); div.classList.remove('selected'); }
      else { selected.add(p); div.classList.add('selected'); }
    };
    opts.appendChild(div);
  });

  el.appendChild(nav(container, 1, 3, () => {
    _answers.platforms = [...selected];
    _answers.platform_other = el.querySelector('#plat-other').value.trim();
    return true;
  }));

  return el;
}

function stepEmprendimiento(container) {
  const el = document.createElement('div');
  el.className = 'onboarding-screen';

  const emps = _answers.emprendimientos.length
    ? _answers.emprendimientos
    : [{ name: '', model: 'fixed_clients' }];

  function renderEmps() {
    const list = el.querySelector('#emp-list');
    if (!list) return;
    list.innerHTML = '';
    emps.forEach((emp, i) => {
      const card = document.createElement('div');
      card.className = 'card mt-sm';
      card.innerHTML = `
        <div class="form-group">
          <label class="form-label">Nombre del emprendimiento</label>
          <input class="form-input emp-name" placeholder="Ej: XpressoBlack" value="${emp.name}">
        </div>
        <div class="form-group mt-sm">
          <label class="form-label">¿Cómo funciona?</label>
          <select class="form-input form-select emp-model">
            <option value="fixed_clients" ${emp.model==='fixed_clients'?'selected':''}>Tengo clientes fijos que se repiten</option>
            <option value="variable_sales" ${emp.model==='variable_sales'?'selected':''}>Vendo productos o servicios variables</option>
            <option value="both" ${emp.model==='both'?'selected':''}>Ambos</option>
          </select>
        </div>
        ${emps.length > 1 ? `<button class="btn btn-ghost text-red text-sm mt-sm remove-emp" data-i="${i}">Eliminar</button>` : ''}
      `;
      list.appendChild(card);
    });
    list.querySelectorAll('.remove-emp').forEach(btn => {
      btn.onclick = () => { emps.splice(parseInt(btn.dataset.i), 1); renderEmps(); };
    });
  }

  el.innerHTML = `
    <div class="onboarding-top">
      <div class="onboarding-step">Paso 3 de 7</div>
      <div class="onboarding-q">Cuéntame de tu emprendimiento</div>
      <div id="emp-list"></div>
      <button class="btn btn-secondary btn-full mt-md" id="add-emp">+ Agregar otro emprendimiento</button>
    </div>
  `;

  renderEmps();
  el.querySelector('#add-emp').onclick = () => { emps.push({ name: '', model: 'fixed_clients' }); renderEmps(); };

  el.appendChild(nav(container, 1, 4, () => {
    const names = el.querySelectorAll('.emp-name');
    const models = el.querySelectorAll('.emp-model');
    emps.forEach((e, i) => {
      e.name = names[i].value.trim();
      e.model = models[i].value;
    });
    const invalid = emps.find(e => !e.name);
    if (invalid) { showToast('Escribe el nombre del emprendimiento', 'error'); return false; }
    _answers.emprendimientos = emps;
    return true;
  }));

  return el;
}

function stepSalaryDay(container) {
  const el = document.createElement('div');
  el.className = 'onboarding-screen';
  el.innerHTML = `
    <div class="onboarding-top">
      <div class="onboarding-step">Paso 4 de 7</div>
      <div class="onboarding-q">¿Qué día cobras tu sueldo?</div>
      <div class="onboarding-sub">Día del mes, de 1 a 31.</div>
      <div class="form-group">
        <input type="number" class="form-input" id="salary-day" min="1" max="31"
          placeholder="Ej: 30" value="${_answers.salary_day || ''}">
      </div>
    </div>
  `;
  el.appendChild(nav(container, 1, 5, () => {
    const val = parseInt(el.querySelector('#salary-day').value);
    if (!val || val < 1 || val > 31) { showToast('Ingresa un día válido (1-31)', 'error'); return false; }
    _answers.salary_day = val;
    return true;
  }));
  return el;
}

function stepAccounts(container) {
  const el = document.createElement('div');
  el.className = 'onboarding-screen';

  const accs = _answers.accounts.length
    ? _answers.accounts
    : [{ name: '', role: 'operation', balance: 0 }, { name: '', role: 'personal', balance: 0 }, { name: '', role: 'savings', balance: 0 }];

  const roles = [
    { value: 'operation', label: 'Operación' },
    { value: 'personal', label: 'Personal' },
    { value: 'savings', label: 'Ahorro' },
    { value: 'other', label: 'Otro' },
  ];

  function renderAccs() {
    const list = el.querySelector('#acc-list');
    list.innerHTML = '';
    accs.forEach((acc, i) => {
      const card = document.createElement('div');
      card.className = 'card mt-sm';
      card.innerHTML = `
        <div class="flex gap-sm items-center">
          <div class="form-group" style="flex:2">
            <input class="form-input acc-name" placeholder="Nombre del banco / billetera" value="${acc.name}">
          </div>
          <div class="form-group" style="flex:1">
            <select class="form-input form-select acc-role">
              ${roles.map(r => `<option value="${r.value}" ${acc.role===r.value?'selected':''}>${r.label}</option>`).join('')}
            </select>
          </div>
          ${accs.length > 1 ? `<button class="btn btn-ghost text-red remove-acc" data-i="${i}" style="padding:8px">✕</button>` : ''}
        </div>
        <div class="form-group mt-xs">
          <input type="number" class="form-input acc-balance" placeholder="Saldo actual (S/)" value="${acc.balance || ''}" step="0.01" min="0">
        </div>
      `;
      list.appendChild(card);
    });
    list.querySelectorAll('.remove-acc').forEach(btn => {
      btn.onclick = () => { accs.splice(parseInt(btn.dataset.i), 1); renderAccs(); };
    });
  }

  el.innerHTML = `
    <div class="onboarding-top">
      <div class="onboarding-step">Paso 5 de 7</div>
      <div class="onboarding-q">¿Qué cuentas usas para tu dinero?</div>
      <div class="onboarding-sub">Ponle nombre, rol y saldo actual a cada una.</div>
      <div id="acc-list"></div>
      <button class="btn btn-secondary btn-full mt-md" id="add-acc">+ Agregar cuenta</button>
    </div>
  `;

  renderAccs();
  el.querySelector('#add-acc').onclick = () => { accs.push({ name: '', role: 'other', balance: 0 }); renderAccs(); };

  el.appendChild(nav(container, _answers.work_types.includes('salary') ? 4 : _answers.work_types.includes('emprendimiento') ? 3 : _answers.work_types.includes('platforms') ? 2 : 1, 6, () => {
    el.querySelectorAll('.acc-name').forEach((inp, i) => { accs[i].name = inp.value.trim(); });
    el.querySelectorAll('.acc-role').forEach((sel, i) => { accs[i].role = sel.value; });
    el.querySelectorAll('.acc-balance').forEach((inp, i) => { accs[i].balance = parseFloat(inp.value) || 0; });
    if (accs.some(a => !a.name)) { showToast('Nombra todas las cuentas', 'error'); return false; }
    _answers.accounts = accs;
    return true;
  }));

  return el;
}

function stepDebts(container) {
  const el = document.createElement('div');
  el.className = 'onboarding-screen';

  let hasDebts = _answers.debts.length > 0;
  const debts = _answers.debts.length ? _answers.debts : [];

  const priorities = [
    { value: 'critical', label: '🔴 Muy alta' },
    { value: 'high', label: '🟠 Alta' },
    { value: 'medium', label: '🟡 Media' },
  ];

  function renderDebts() {
    const list = el.querySelector('#debt-list');
    list.innerHTML = '';
    if (!hasDebts) {
      list.innerHTML = `<div class="text-secondary text-sm italic mt-sm">Sin deudas registradas. ¡Eso es libertad!</div>`;
      return;
    }
    debts.forEach((d, i) => {
      const card = document.createElement('div');
      card.className = 'card mt-sm';
      card.innerHTML = `
        <div class="form-group">
          <label class="form-label">Nombre de la deuda</label>
          <input class="form-input debt-name" placeholder="Ej: BBVA, SUNAT" value="${d.name || ''}">
        </div>
        <div class="flex gap-sm mt-sm">
          <div class="form-group" style="flex:1">
            <label class="form-label">Monto total (S/)</label>
            <input type="number" class="form-input debt-amount" placeholder="0.00" value="${d.total_amount || ''}">
          </div>
          <div class="form-group" style="flex:1">
            <label class="form-label">Prioridad</label>
            <select class="form-input form-select debt-priority">
              ${priorities.map(p => `<option value="${p.value}" ${d.priority===p.value?'selected':''}>${p.label}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="flex gap-sm mt-sm">
          <div class="form-group" style="flex:1">
            <label class="form-label">Cuota fija (S/, opcional)</label>
            <input type="number" class="form-input debt-cuota" placeholder="—" value="${d.cuota_amount || ''}">
          </div>
          <div class="form-group" style="flex:1">
            <label class="form-label">Día del mes</label>
            <input type="number" class="form-input debt-day" placeholder="—" min="1" max="31" value="${d.cuota_day || ''}">
          </div>
        </div>
        <button class="btn btn-ghost text-red text-sm mt-sm remove-debt" data-i="${i}">Eliminar</button>
      `;
      list.appendChild(card);
    });
    list.querySelectorAll('.remove-debt').forEach(btn => {
      btn.onclick = () => { debts.splice(parseInt(btn.dataset.i), 1); if (!debts.length) hasDebts = false; renderDebts(); };
    });
  }

  el.innerHTML = `
    <div class="onboarding-top">
      <div class="onboarding-step">Paso 6 de 7</div>
      <div class="onboarding-q">¿Tienes deudas activas?</div>
      <div class="onboarding-sub">Registrarlas ahora te da claridad total.</div>
      <div class="flex gap-sm">
        <button class="btn ${hasDebts?'btn-primary':'btn-secondary'}" id="btn-yes-debt" style="flex:1">Sí, tengo</button>
        <button class="btn ${!hasDebts?'btn-primary':'btn-secondary'}" id="btn-no-debt" style="flex:1">No, por ahora no</button>
      </div>
      <div id="debt-list" class="mt-md"></div>
      <div id="add-debt-wrap" class="${hasDebts?'':'hidden'}">
        <button class="btn btn-secondary btn-full mt-md" id="add-debt">+ Agregar deuda</button>
      </div>
    </div>
  `;

  renderDebts();

  el.querySelector('#btn-yes-debt').onclick = () => {
    hasDebts = true;
    if (!debts.length) debts.push({ name: '', total_amount: '', priority: 'high' });
    el.querySelector('#btn-yes-debt').className = 'btn btn-primary';
    el.querySelector('#btn-no-debt').className = 'btn btn-secondary';
    el.querySelector('#add-debt-wrap').classList.remove('hidden');
    renderDebts();
  };
  el.querySelector('#btn-no-debt').onclick = () => {
    hasDebts = false;
    el.querySelector('#btn-yes-debt').className = 'btn btn-secondary';
    el.querySelector('#btn-no-debt').className = 'btn btn-primary';
    el.querySelector('#add-debt-wrap').classList.add('hidden');
    renderDebts();
  };
  el.querySelector('#add-debt').onclick = () => {
    debts.push({ name: '', total_amount: '', priority: 'high' });
    renderDebts();
  };

  el.appendChild(nav(container, 5, 7, () => {
    if (hasDebts) {
      el.querySelectorAll('.debt-name').forEach((inp, i) => { debts[i].name = inp.value.trim(); });
      el.querySelectorAll('.debt-amount').forEach((inp, i) => { debts[i].total_amount = parseFloat(inp.value) || 0; });
      el.querySelectorAll('.debt-priority').forEach((sel, i) => { debts[i].priority = sel.value; });
      el.querySelectorAll('.debt-cuota').forEach((inp, i) => { debts[i].cuota_amount = parseFloat(inp.value) || null; });
      el.querySelectorAll('.debt-day').forEach((inp, i) => { debts[i].cuota_day = parseInt(inp.value) || null; });
      if (debts.some(d => !d.name)) { showToast('Nombra todas las deudas', 'error'); return false; }
      _answers.debts = debts;
    }
    return true;
  }));

  return el;
}

function stepConfirm(container) {
  const el = document.createElement('div');
  el.className = 'onboarding-screen';

  const modules = [];
  if (_answers.work_types.includes('platforms')) modules.push(`📱 Plataformas: ${[..._answers.platforms, _answers.platform_other].filter(Boolean).join(', ')}`);
  if (_answers.work_types.includes('emprendimiento')) modules.push(`🚀 Emprendimiento: ${_answers.emprendimientos.map(e => e.name).join(', ')}`);
  if (_answers.work_types.includes('salary')) modules.push(`💼 Sueldo fijo — día ${_answers.salary_day}`);
  modules.push(`🏦 ${_answers.accounts.length} cuenta(s): ${_answers.accounts.map(a => a.name).join(', ')}`);
  if (_answers.debts.length) modules.push(`💳 ${_answers.debts.length} deuda(s) registrada(s)`);

  el.innerHTML = `
    <div class="onboarding-top">
      <div class="onboarding-step">Paso 7 de 7</div>
      <div class="onboarding-q">Tu LIEV está listo.</div>
      <div class="onboarding-sub">Activando estos módulos para ti:</div>
      <div class="flex flex-col gap-sm mt-md" id="module-list">
        ${modules.map(m => `<div class="alert-chip success">✓ ${m}</div>`).join('')}
      </div>
      <div class="text-secondary text-sm italic mt-lg">
        "Desde hoy, cada sol que entre va a tener un destino claro. Ese es el primer paso."
      </div>
    </div>
  `;

  const navEl = document.createElement('div');
  navEl.className = 'onboarding-nav';
  const btnBack = document.createElement('button');
  btnBack.className = 'btn btn-secondary';
  btnBack.textContent = '← Atrás';
  btnBack.onclick = () => showStep(container, 6);
  const btnStart = document.createElement('button');
  btnStart.className = 'btn btn-primary';
  btnStart.style.flex = '1';
  btnStart.textContent = 'Activar LIEV 🦁';
  btnStart.onclick = () => finishOnboarding(container);
  navEl.appendChild(btnBack);
  navEl.appendChild(btnStart);
  el.appendChild(navEl);

  return el;
}

async function finishOnboarding(container) {
  container.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:60dvh;gap:24px;text-align:center">
      <div class="spinner"></div>
      <div class="text-secondary text-sm">Configurando tu LIEV...</div>
    </div>
  `;

  try {
    await seedData(_answers);

    // Persist storage request
    if (navigator.storage?.persist) {
      await navigator.storage.persist();
    }

    await Config.set('onboarding_done', true);
    await Config.set('user_name', _answers.name);
    await Config.set('onboarding_answers', _answers);

    navigate('dashboard');
  } catch (e) {
    console.error('Onboarding error', e);
    showToast('Error al guardar la configuración. Intenta de nuevo.', 'error');
  }
}
