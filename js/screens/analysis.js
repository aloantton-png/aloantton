/**
 * analysis.js — Analytics module
 * 4 charts (Chart.js). Date range picker. Índice LIEV history.
 * Charts ONLY here — never on dashboard.
 */

import { Transactions, LievIndex, IncomeSources } from '../core/db.js';
import { formatSoles, sectionHeader } from '../ui/components.js';
import { computeScore } from '../services/liev-index.js';

export async function renderAnalysis(container) {
  container.innerHTML = '<div class="spinner" style="margin:40px auto"></div>';

  const now = new Date();
  let rangeStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  let rangeEnd = Date.now();
  let filterType = 'both';

  async function render() {
    container.innerHTML = '';
    container.classList.add('screen-enter');

    const header = document.createElement('h2');
    header.textContent = 'Análisis';
    container.appendChild(header);

    // ── Range pills ────────────────────────────────────────────────
    const rangePills = document.createElement('div');
    rangePills.className = 'range-pills mt-md';

    const ranges = [
      { label: 'Esta semana', id: 'week' },
      { label: 'Este mes', id: 'month' },
      { label: 'Mes pasado', id: 'last_month' },
      { label: 'Trimestre', id: 'quarter' },
    ];

    ranges.forEach(r => {
      const pill = document.createElement('button');
      pill.className = 'range-pill';
      pill.textContent = r.label;
      pill.onclick = () => {
        const n = new Date();
        if (r.id === 'week') {
          rangeStart = new Date(n.getFullYear(), n.getMonth(), n.getDate() - n.getDay()).getTime();
          rangeEnd = Date.now();
        } else if (r.id === 'month') {
          rangeStart = new Date(n.getFullYear(), n.getMonth(), 1).getTime();
          rangeEnd = Date.now();
        } else if (r.id === 'last_month') {
          rangeStart = new Date(n.getFullYear(), n.getMonth() - 1, 1).getTime();
          rangeEnd = new Date(n.getFullYear(), n.getMonth(), 0).getTime();
        } else if (r.id === 'quarter') {
          rangeStart = new Date(n.getFullYear(), n.getMonth() - 2, 1).getTime();
          rangeEnd = Date.now();
        }
        rangePills.querySelectorAll('.range-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        render();
      };
      if (r.id === 'month') pill.classList.add('active');
      rangePills.appendChild(pill);
    });

    container.appendChild(rangePills);

    // ── Type filter ────────────────────────────────────────────────
    const typeFilter = document.createElement('div');
    typeFilter.className = 'flex gap-sm mt-sm';
    ['Ambos', 'Ingresos', 'Gastos'].forEach((label, i) => {
      const types = ['both', 'income', 'expense'];
      const btn = document.createElement('button');
      btn.className = `btn btn-sm ${filterType === types[i] ? 'btn-primary' : 'btn-secondary'}`;
      btn.textContent = label;
      btn.onclick = () => { filterType = types[i]; render(); };
      typeFilter.appendChild(btn);
    });
    container.appendChild(typeFilter);

    // ── Load data ──────────────────────────────────────────────────
    const allTxns = await Transactions.getAll();
    const filtered = allTxns.filter(t => {
      if (t.date < rangeStart || t.date > rangeEnd) return false;
      if (filterType !== 'both' && t.type !== filterType) return false;
      return true;
    });

    const income = filtered.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = filtered.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const net = income - expense;

    // ── Summary hero ───────────────────────────────────────────────
    const heroCard = document.createElement('div');
    heroCard.className = 'card mt-md';
    heroCard.innerHTML = `
      <div class="flex justify-between">
        <div>
          <div class="section-label">Ingresos</div>
          <div class="bold text-green">${formatSoles(income)}</div>
        </div>
        <div style="text-align:center">
          <div class="section-label">Balance</div>
          <div class="bold ${net >= 0 ? 'text-green' : 'text-red'}">${formatSoles(net)}</div>
        </div>
        <div style="text-align:right">
          <div class="section-label">Gastos</div>
          <div class="bold text-red">${formatSoles(expense)}</div>
        </div>
      </div>
    `;
    container.appendChild(heroCard);

    if (!filtered.length && filterType !== 'both') {
      const empty = document.createElement('div');
      empty.className = 'text-secondary text-sm italic mt-lg';
      empty.textContent = 'Sin movimientos en el periodo seleccionado.';
      container.appendChild(empty);
    }

    // ── Chart 1: Expenses by category ─────────────────────────────
    container.appendChild(sectionHeader('Gastos por categoría'));
    const catData = buildCategoryData(filtered.filter(t => t.type === 'expense'));
    if (catData.labels.length) {
      const ctx1 = createCanvas(container, 'chart-categories', 220);
      renderHorizontalBar(ctx1, catData);
    } else {
      container.appendChild(noDataMsg());
    }

    // ── Chart 2: LIEV Index over time ─────────────────────────────
    container.appendChild(sectionHeader('Índice LIEV en el tiempo'));
    const lievHistory = await LievIndex.getLast30();
    if (lievHistory.length >= 2) {
      const ctx2 = createCanvas(container, 'chart-liev', 200);
      renderLineChart(ctx2, {
        labels: lievHistory.map(h => h.date.slice(5)),
        data: lievHistory.map(h => h.total),
        color: '#FFD700',
        label: 'Índice LIEV',
      });
    } else {
      container.appendChild(noDataMsg('El índice aparece aquí después de 2 días de uso.'));
    }

    // ── Chart 3: Projected vs Real ─────────────────────────────────
    container.appendChild(sectionHeader('Proyectado vs. Real'));
    const sources = await IncomeSources.getAll();
    const projVsReal = buildProjectedVsReal(filtered, sources);
    if (projVsReal.labels.length) {
      const ctx3 = createCanvas(container, 'chart-projected', 200);
      renderGroupedBar(ctx3, projVsReal);
    } else {
      container.appendChild(noDataMsg());
    }

    // ── Chart 4: Income vs Expenses weekly ────────────────────────
    container.appendChild(sectionHeader('Ingresos vs. Gastos'));
    const weeklyData = buildWeeklyData(filtered, rangeStart, rangeEnd);
    if (weeklyData.labels.length) {
      const ctx4 = createCanvas(container, 'chart-weekly', 200);
      renderGroupedBar(ctx4, weeklyData);
    } else {
      container.appendChild(noDataMsg());
    }

    // ── LIEV Index breakdown ───────────────────────────────────────
    container.appendChild(sectionHeader('Desglose del Índice LIEV'));
    const score = await computeScore();
    const scoreCard = document.createElement('div');
    scoreCard.className = 'card';

    const totalRow = document.createElement('div');
    totalRow.className = 'flex justify-between items-center mb-md';
    totalRow.innerHTML = `<span class="bold">Índice LIEV hoy</span><span class="bold text-gold" style="font-size:1.5rem">${score.total}</span>`;
    scoreCard.appendChild(totalRow);

    Object.values(score.components).forEach(c => {
      const row = document.createElement('div');
      row.className = 'mt-sm';
      row.innerHTML = `
        <div class="flex justify-between text-sm mb-xs">
          <span class="text-secondary">${c.label}</span>
          <span>${c.score}/100 <span class="text-xs text-secondary">(${c.weight}%)</span></span>
        </div>
      `;
      const { createProgressBar } = { createProgressBar: createPB };
      const pb = document.createElement('div');
      pb.className = 'progress-bar-wrap';
      pb.innerHTML = `<div class="progress-bar-fill ${c.score >= 70 ? 'green' : c.score >= 40 ? 'amber' : 'red'}" style="width:${c.score}%"></div>`;
      row.appendChild(pb);
      scoreCard.appendChild(row);
    });

    container.appendChild(scoreCard);
  }

  await render();
}

function createPB(pct, cls) {
  const wrap = document.createElement('div');
  wrap.className = 'progress-bar-wrap';
  const fill = document.createElement('div');
  fill.className = `progress-bar-fill ${cls}`;
  fill.style.width = pct + '%';
  wrap.appendChild(fill);
  return wrap;
}

function createCanvas(container, id, height) {
  const wrap = document.createElement('div');
  wrap.className = 'card mt-sm';
  wrap.style.padding = '12px';
  const canvas = document.createElement('canvas');
  canvas.id = id;
  canvas.style.maxHeight = height + 'px';
  wrap.appendChild(canvas);
  container.appendChild(wrap);
  return canvas.getContext('2d');
}

function noDataMsg(msg = 'Sin datos suficientes para este gráfico.') {
  const el = document.createElement('div');
  el.className = 'text-secondary text-sm italic mt-sm';
  el.style.padding = '16px';
  el.textContent = msg;
  return el;
}

function buildCategoryData(expenses) {
  const cats = {};
  expenses.forEach(t => {
    const c = t.category || 'otro';
    cats[c] = (cats[c] || 0) + t.amount;
  });
  const sorted = Object.entries(cats).sort(([,a],[,b]) => b - a);
  return {
    labels: sorted.map(([k]) => k),
    data: sorted.map(([,v]) => v),
  };
}

function buildProjectedVsReal(txns, sources) {
  const labels = [];
  const projected = [];
  const real = [];

  sources.forEach(src => {
    const srcTxns = txns.filter(t => t.type === 'income' && t.source_id === src.id);
    const totalReal = srcTxns.reduce((s, t) => s + t.amount, 0);
    const proj = src.projected_monthly || 0;
    if (proj > 0 || totalReal > 0) {
      labels.push(src.name);
      projected.push(proj);
      real.push(totalReal);
    }
  });

  return { labels, datasets: [
    { label: 'Proyectado', data: projected, color: '#8A9BB5' },
    { label: 'Real', data: real, color: '#97C459' },
  ]};
}

function buildWeeklyData(txns, start, end) {
  const weeks = {};
  txns.forEach(t => {
    const date = new Date(t.date);
    const weekKey = `Sem ${Math.ceil(date.getDate() / 7)}`;
    if (!weeks[weekKey]) weeks[weekKey] = { income: 0, expense: 0 };
    if (t.type === 'income') weeks[weekKey].income += t.amount;
    else weeks[weekKey].expense += t.amount;
  });

  const labels = Object.keys(weeks);
  return { labels, datasets: [
    { label: 'Ingresos', data: labels.map(k => weeks[k].income), color: '#97C459' },
    { label: 'Gastos', data: labels.map(k => weeks[k].expense), color: '#F09595' },
  ]};
}

function renderHorizontalBar(ctx, { labels, data }) {
  if (typeof Chart === 'undefined') { ctx.canvas.parentElement.innerHTML = '<div class="text-secondary text-sm italic" style="padding:12px">Chart.js no cargado.</div>'; return; }
  new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{ data, backgroundColor: '#378ADD', borderRadius: 4 }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#8A9BB5', callback: v => `S/${v}` }, grid: { color: '#1C3358' } },
        y: { ticks: { color: '#C7D2E3' }, grid: { display: false } },
      },
    },
  });
}

function renderLineChart(ctx, { labels, data, color, label }) {
  if (typeof Chart === 'undefined') return;
  new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label,
        data,
        borderColor: color,
        backgroundColor: color + '22',
        fill: true,
        tension: 0.4,
        pointRadius: 2,
      }],
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#8A9BB5', maxTicksLimit: 8 }, grid: { color: '#1C3358' } },
        y: { min: 0, max: 100, ticks: { color: '#8A9BB5' }, grid: { color: '#1C3358' } },
      },
    },
  });
}

function renderGroupedBar(ctx, { labels, datasets }) {
  if (typeof Chart === 'undefined') return;
  new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: datasets.map(d => ({
        label: d.label,
        data: d.data,
        backgroundColor: d.color,
        borderRadius: 4,
      })),
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: '#C7D2E3' } } },
      scales: {
        x: { ticks: { color: '#8A9BB5' }, grid: { color: '#1C3358' } },
        y: { ticks: { color: '#8A9BB5', callback: v => `S/${v}` }, grid: { color: '#1C3358' } },
      },
    },
  });
}
