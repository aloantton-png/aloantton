/**
 * app.js — Router, boot, Service Worker registration
 */

import { Config, isEmpty, importAll } from './core/db.js';
import { setState } from './core/state.js';
import { scheduleDailyCheck } from './services/notifications.js';

import { renderOnboarding } from './screens/onboarding.js';
import { renderDashboard } from './screens/dashboard.js';
import { renderMovements } from './screens/movements.js';
import { renderTreasury } from './screens/treasury.js';
import { renderCalendar } from './screens/calendar.js';
import { renderDebts } from './screens/debts.js';
import { renderGoals } from './screens/goals.js';
import { renderAnalysis } from './screens/analysis.js';
import { renderSettings } from './screens/settings.js';

const screen = document.getElementById('screen');
const navItems = document.querySelectorAll('.nav-item');

let _currentScreen = null;

export function navigate(route) {
  _currentScreen = route;

  // Update nav active state
  const navMap = {
    dashboard: 'dashboard',
    'movements-income': 'movements',
    'movements-expense': 'movements',
    movements: 'movements',
    treasury: 'movements',
    calendar: 'calendar',
    goals: 'goals',
    debts: 'goals',
    analysis: 'analysis',
    settings: 'settings',
    liev: 'liev',
  };

  navItems.forEach(item => {
    item.classList.toggle('active', item.dataset.route === navMap[route]);
  });

  // Show/hide bottom nav
  const nav = document.querySelector('.bottom-nav');
  if (nav) nav.style.display = route === 'onboarding' ? 'none' : '';

  // Render screen
  switch (route) {
    case 'onboarding':        renderOnboarding(screen); break;
    case 'dashboard':         renderDashboard(screen); break;
    case 'movements':         renderMovements(screen, 'choose'); break;
    case 'movements-income':  renderMovements(screen, 'income'); break;
    case 'movements-expense': renderMovements(screen, 'expense'); break;
    case 'treasury':          renderTreasury(screen); break;
    case 'calendar':          renderCalendar(screen); break;
    case 'debts':             renderDebts(screen); break;
    case 'goals':             renderGoals(screen); break;
    case 'analysis':          renderAnalysis(screen); break;
    case 'settings':          renderSettings(screen); break;
    case 'liev':              renderPremiumLock(screen); break;
    default:                  renderDashboard(screen);
  }
}

function renderPremiumLock(container) {
  container.innerHTML = `
    <div class="premium-lock-screen screen-enter">
      <div class="premium-lock-icon">🦁</div>
      <div class="premium-lock-title">LIEV IA</div>
      <div class="premium-lock-msg">
        Tu asesor financiero personal con inteligencia artificial.<br>
        Analiza tus patrones, anticipa problemas y propone estrategias.<br><br>
        <strong>Próximamente — versión Premium.</strong>
      </div>
      <div class="badge gold" style="font-size:0.85rem;padding:8px 20px">🔒 Próximamente</div>
    </div>
  `;
}

async function boot() {
  // Show splash
  const splash = document.getElementById('splash');

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('/sw.js');
    } catch (e) {
      console.warn('[SW] Registration failed:', e);
    }
  }

  // Apply saved theme
  const theme = await Config.get('theme');
  if (theme) document.documentElement.setAttribute('data-theme', theme);

  // Wire nav buttons
  navItems.forEach(item => {
    item.addEventListener('click', () => {
      navigate(item.dataset.route);
    });
  });

  // Check if onboarding done
  const done = await Config.get('onboarding_done');

  // Check if DB is empty and offer restore
  if (!done) {
    const dbEmpty = await isEmpty();
    if (!dbEmpty) {
      // Has data but no onboarding flag — just go to dashboard
      navigate('dashboard');
    } else {
      navigate('onboarding');
    }
  } else {
    navigate('dashboard');

    // Check for 24h pending impulse purchases
    checkPendingImpulses();

    // Schedule notification checks
    scheduleDailyCheck();
  }

  // Hide splash after a short delay
  setTimeout(() => {
    if (splash) {
      splash.classList.add('fade-out');
      setTimeout(() => splash.remove(), 600);
    }
  }, 800);
}

async function checkPendingImpulses() {
  const { Transactions } = await import('./core/db.js');
  const txns = await Transactions.getAll();
  const pending = txns.filter(t =>
    t.pending_confirm &&
    t.confirm_after &&
    Date.now() >= t.confirm_after
  );

  if (!pending.length) return;

  const { openModal, closeModal } = await import('./ui/components.js');

  pending.forEach(async t => {
    openModal({
      title: '¿Fue una decisión real?',
      content: `<div class="text-secondary text-sm">
        Ayer registraste un gasto de <strong>${t.description}</strong> por <strong>S/ ${t.amount}</strong>.<br><br>
        Ahora que pasó la noche, ¿fue una decisión real o un impulso?
      </div>`,
      actions: [
        {
          label: 'Fue una decisión real — confirmar',
          class: 'btn btn-primary',
          onClick: async () => {
            await Transactions.put({ ...t, pending_confirm: false });
            closeModal();
          },
        },
        {
          label: 'Fue un impulso — eliminar',
          class: 'btn btn-danger',
          onClick: async () => {
            await Transactions.delete(t.id);
            // Restore to account
            if (t.account_id) {
              const { Accounts } = await import('./core/db.js');
              const accs = await Accounts.getAll();
              const acc = accs.find(a => a.id === t.account_id);
              if (acc) await Accounts.put({ ...acc, balance: acc.balance + t.amount });
            }
            closeModal();
            import('./ui/components.js').then(m => m.showToast('Gasto eliminado — buen autocontrol 💪', 'success'));
          },
        },
      ],
    });
  });
}

// Expose navigate for deep links (?screen=X in index.html)
window.__lievNavigate = navigate;

// Start
boot();
