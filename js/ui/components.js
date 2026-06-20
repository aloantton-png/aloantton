/**
 * components.js — Shared UI primitives
 */

// ── TOAST ────────────────────────────────────────────────────────────
const toastContainer = document.createElement('div');
toastContainer.className = 'toast-container';
document.body.appendChild(toastContainer);

export function showToast(message, type = 'info', duration = 3000) {
  const toast = document.createElement('div');
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || ''}</span><span>${message}</span>`;
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'none';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-8px)';
    toast.style.transition = '300ms ease';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ── MODAL ─────────────────────────────────────────────────────────────
let _activeModal = null;

export function openModal({ title, content, actions = [] }) {
  closeModal();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-handle"></div>
      ${title ? `<div class="modal-title">${title}</div>` : ''}
      <div class="modal-body">${typeof content === 'string' ? content : ''}</div>
      ${actions.length ? `<div class="modal-actions flex flex-col gap-sm mt-md">${
        actions.map(a => `<button class="btn ${a.class || 'btn-secondary'}" data-action="${a.label}">${a.label}</button>`).join('')
      }</div>` : ''}
    </div>
  `;

  if (typeof content !== 'string') {
    overlay.querySelector('.modal-body').appendChild(content);
  }

  overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });
  overlay.querySelectorAll('[data-action]').forEach(btn => {
    const action = actions.find(a => a.label === btn.dataset.action);
    if (action?.onClick) btn.addEventListener('click', () => { action.onClick(); });
  });

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));
  _activeModal = overlay;
  return overlay;
}

export function closeModal() {
  if (!_activeModal) return;
  const modal = _activeModal;
  _activeModal = null;
  modal.classList.remove('open');
  setTimeout(() => modal.remove(), 400);
}

// ── CONFIRM DIALOG ────────────────────────────────────────────────────
export function confirm(title, message) {
  return new Promise(resolve => {
    openModal({
      title,
      content: `<p class="text-secondary text-sm">${message}</p>`,
      actions: [
        { label: 'Confirmar', class: 'btn btn-primary', onClick: () => { closeModal(); resolve(true); } },
        { label: 'Cancelar', class: 'btn btn-ghost', onClick: () => { closeModal(); resolve(false); } },
      ],
    });
  });
}

// ── PROGRESS BAR ──────────────────────────────────────────────────────
export function createProgressBar(pct, colorClass = '') {
  const wrap = document.createElement('div');
  wrap.className = 'progress-bar-wrap';
  const fill = document.createElement('div');
  fill.className = `progress-bar-fill ${colorClass}`;
  fill.style.width = '0%';
  wrap.appendChild(fill);
  requestAnimationFrame(() => {
    fill.style.width = Math.min(100, Math.max(0, pct)) + '%';
  });
  return wrap;
}

// ── LIEV INDEX RING ──────────────────────────────────────────────────
export function createLievRing(score) {
  const size = 56;
  const r = 22;
  const circ = 2 * Math.PI * r;
  const offset = circ - (score / 100) * circ;
  const color = score >= 70 ? '#97C459' : score >= 40 ? '#FAC775' : '#F09595';

  const div = document.createElement('div');
  div.className = 'liev-ring';
  div.innerHTML = `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="#1C3358" stroke-width="4"/>
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}"
        stroke-width="4" stroke-linecap="round"
        stroke-dasharray="${circ}" stroke-dashoffset="${offset}"
        style="transition: stroke-dashoffset 1s ease"/>
    </svg>
    <div class="ring-val">${score}</div>
  `;
  return div;
}

// ── PARTICLES ─────────────────────────────────────────────────────────
export function spawnParticles(count = 30, color = '#FFD700', origin = null) {
  const originX = origin?.x ?? window.innerWidth / 2;
  const originY = origin?.y ?? window.innerHeight / 3;

  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const size = 4 + Math.random() * 6;
    p.style.cssText = `
      left: ${originX + (Math.random() - 0.5) * 60}px;
      top: ${originY}px;
      width: ${size}px;
      height: ${size}px;
      background: ${color};
      animation-duration: ${1.5 + Math.random() * 1.5}s;
      animation-delay: ${Math.random() * 0.4}s;
    `;
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 3500);
  }
}

// ── MONEY FLOAT ANIMATION ─────────────────────────────────────────────
export function spawnMoneyFloat(amount, x, y) {
  const el = document.createElement('div');
  el.className = 'money-float';
  el.style.cssText = `left: ${x}px; top: ${y}px;`;
  el.textContent = `+S/ ${amount.toFixed(2)}`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}

// ── FORMAT HELPERS ────────────────────────────────────────────────────
export function formatSoles(n) {
  return `S/ ${Math.abs(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDate(ts) {
  return new Date(ts).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
}

export function relativeTime(ts) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'ahora mismo';
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours}h`;
  const days = Math.floor(hours / 24);
  return `hace ${days} días`;
}

// ── SECTION HEADER ────────────────────────────────────────────────────
export function sectionHeader(title) {
  const el = document.createElement('div');
  el.className = 'section-label mt-md';
  el.textContent = title;
  return el;
}

// ── EMPTY STATE ──────────────────────────────────────────────────────
export function emptyState(icon, message) {
  const el = document.createElement('div');
  el.style.cssText = 'text-align:center; padding:48px 16px; color:var(--text-secondary);';
  el.innerHTML = `<div style="font-size:2.5rem;margin-bottom:12px">${icon}</div>
    <div style="font-size:0.875rem;font-style:italic">${message}</div>`;
  return el;
}
