/**
 * calendar.js — Monthly calendar with payment states
 * Reuses same data as fixed_expenses and debts — no data duplication.
 */

import { FixedExpenses, Debts, Transactions, Accounts } from '../core/db.js';
import { formatSoles, sectionHeader } from '../ui/components.js';
import { navigate } from '../app.js';

export async function renderCalendar(container) {
  container.innerHTML = '<div class="spinner" style="margin:40px auto"></div>';

  const [fixedExp, debts, transactions, accounts] = await Promise.all([
    FixedExpenses.getAll(),
    Debts.getAll(),
    Transactions.getAll(),
    Accounts.getAll(),
  ]);

  container.innerHTML = '';
  container.classList.add('screen-enter');

  const now = new Date();
  let viewYear = now.getFullYear();
  let viewMonth = now.getMonth();

  function render() {
    container.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'flex justify-between items-center';
    header.innerHTML = `
      <button class="btn btn-ghost" id="prev-month">‹</button>
      <h2>${new Date(viewYear, viewMonth, 1).toLocaleDateString('es-PE', { month: 'long', year: 'numeric' })}</h2>
      <button class="btn btn-ghost" id="next-month">›</button>
    `;
    container.appendChild(header);
    header.querySelector('#prev-month').onclick = () => {
      viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; } render();
    };
    header.querySelector('#next-month').onclick = () => {
      viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; } render();
    };

    // Build calendar grid
    const firstDay = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalBalance = accounts.reduce((s, a) => s + (a.balance || 0), 0);

    // Map day -> events
    const eventsByDay = {};
    const dayOfMonth = now.getMonth() === viewMonth && now.getFullYear() === viewYear ? now.getDate() : 0;

    fixedExp.forEach(e => {
      if (!e.day) return;
      if (!eventsByDay[e.day]) eventsByDay[e.day] = [];
      let state = 'blue'; // programado
      if (e.paid_this_month) state = 'green';
      else if (e.day < dayOfMonth) state = 'red'; // vencido
      else if (e.day - dayOfMonth <= 5) state = 'yellow'; // próximo
      eventsByDay[e.day].push({ name: e.name, amount: e.amount, emoji: e.emoji || '📌', state });
    });

    debts.filter(d => d.cuota_day).forEach(d => {
      if (!eventsByDay[d.cuota_day]) eventsByDay[d.cuota_day] = [];
      let state = 'blue';
      if (d.paid_this_month) state = 'green';
      else if (d.cuota_day < dayOfMonth) state = 'red';
      else if (d.cuota_day - dayOfMonth <= 5) state = 'yellow';
      eventsByDay[d.cuota_day].push({ name: d.name, amount: d.cuota_amount, emoji: '💳', state });
    });

    // Calendar grid
    const grid = document.createElement('div');
    grid.className = 'cal-grid mt-md';

    const dayNames = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
    dayNames.forEach(d => {
      const h = document.createElement('div');
      h.className = 'cal-day-header';
      h.textContent = d;
      grid.appendChild(h);
    });

    // Empty cells before first day
    for (let i = 0; i < firstDay; i++) {
      const empty = document.createElement('div');
      empty.className = 'cal-day other-month';
      grid.appendChild(empty);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const cell = document.createElement('div');
      cell.className = 'cal-day';
      if (d === now.getDate() && viewMonth === now.getMonth() && viewYear === now.getFullYear()) {
        cell.classList.add('today');
      }
      cell.textContent = d;

      const events = eventsByDay[d] || [];
      if (events.length) {
        const dot = document.createElement('div');
        dot.className = `cal-day-dot ${events[0].state}`;
        cell.appendChild(dot);
        cell.style.cursor = 'pointer';
        cell.addEventListener('click', () => showDayEvents(d, events));
      }

      grid.appendChild(cell);
    }

    container.appendChild(grid);

    // Legend
    const legend = document.createElement('div');
    legend.className = 'flex gap-md mt-md';
    legend.style.flexWrap = 'wrap';
    legend.innerHTML = `
      <span class="text-xs" style="color:var(--blue-info)">🔵 Programado</span>
      <span class="text-xs" style="color:var(--amber)">🟡 Próximo</span>
      <span class="text-xs" style="color:var(--green)">🟢 Cubierto</span>
      <span class="text-xs" style="color:var(--red)">🔴 Vencido</span>
    `;
    container.appendChild(legend);

    // Upcoming events list
    if (dayOfMonth > 0) {
      const upcoming = Object.entries(eventsByDay)
        .filter(([day]) => parseInt(day) >= dayOfMonth)
        .sort(([a], [b]) => parseInt(a) - parseInt(b))
        .slice(0, 5);

      if (upcoming.length) {
        container.appendChild(sectionHeader('Próximos vencimientos'));
        const list = document.createElement('div');
        list.className = 'flex flex-col gap-sm';

        upcoming.forEach(([day, events]) => {
          events.forEach(e => {
            const card = document.createElement('div');
            card.className = 'card flex justify-between items-center';
            card.style.padding = '10px 14px';
            card.innerHTML = `
              <div class="flex items-center gap-sm">
                <span>${e.emoji}</span>
                <div>
                  <div style="font-size:0.875rem;font-weight:600">${e.name}</div>
                  <div class="text-xs text-secondary">Día ${day}</div>
                </div>
              </div>
              <div class="flex items-center gap-sm">
                <span class="bold text-sm">${formatSoles(e.amount || 0)}</span>
                <span class="cal-day-dot ${e.state}" style="position:static"></span>
              </div>
            `;
            list.appendChild(card);
          });
        });
        container.appendChild(list);
      }
    }
  }

  render();

  function showDayEvents(day, events) {
    const content = document.createElement('div');
    content.className = 'flex flex-col gap-sm';
    events.forEach(e => {
      const row = document.createElement('div');
      row.className = 'card flex justify-between items-center';
      row.style.padding = '10px 14px';
      const stateLabels = { blue: '🔵 Programado', yellow: '🟡 Próximo', green: '🟢 Cubierto', red: '🔴 Vencido' };
      row.innerHTML = `
        <div>
          <div class="bold text-sm">${e.emoji} ${e.name}</div>
          <div class="text-xs text-secondary">${stateLabels[e.state]}</div>
        </div>
        <div class="bold">${formatSoles(e.amount || 0)}</div>
      `;
      content.appendChild(row);
    });

    import('../ui/components.js').then(({ openModal, closeModal }) => {
      openModal({
        title: `Día ${day}`,
        content,
        actions: [{ label: 'Cerrar', class: 'btn btn-ghost', onClick: closeModal }],
      });
    });
  }
}
