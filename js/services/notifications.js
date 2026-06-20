/**
 * notifications.js — Browser Notification API
 * Dynamic, rotating messages — not repetitive.
 */

import { FixedExpenses, Debts } from '../core/db.js';

const MESSAGES = {
  upcoming: [
    (name, amount, days) => `Para ${name} tienes S/ ${amount}. Te quedan ${days} días — vas bien.`,
    (name, amount, days) => `${name} se viene en ${days} días. Ya tienes S/ ${amount} listo.`,
    (name, _, days) => `${days} días para ${name}. Vas al día — eso es control real.`,
  ],
  covered: [
    name => `¡Listo! Ya tienes cubierto ${name}. Eso es control financiero real.`,
    name => `${name}: cubierto. Así se construye la tranquilidad.`,
    name => `Ya apartaste lo de ${name}. Un paso más hacia la libertad.`,
  ],
  overdue: [
    (name, days) => `${name} venció hace ${days} días. Vamos a revisar el plan.`,
    (name, days) => `${name} lleva ${days} días pendiente. Hablemos del plan.`,
    (name) => `${name} está vencido. No lo dejemos crecer — ¿qué podemos hacer hoy?`,
  ],
  lowBalance: [
    amount => `Tu disponible real es S/ ${amount}. Momento de ajustar el paso.`,
    () => `El dinero está justo. Cada sol cuenta esta semana.`,
  ],
};

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export async function requestPermission() {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  const result = await Notification.requestPermission();
  return result === 'granted';
}

export function notify(title, body, options = {}) {
  if (Notification.permission !== 'granted') return;
  const n = new Notification(title, {
    body,
    icon: '/assets/icons/icon-192.png',
    badge: '/assets/icons/icon-72.png',
    tag: options.tag || 'liev',
    ...options,
  });
  n.onclick = () => { window.focus(); n.close(); };
  return n;
}

export async function checkUpcomingPayments() {
  const today = new Date();
  const dayOfMonth = today.getDate();
  const advanceDays = 5; // configurable

  const [fixedExp, debts] = await Promise.all([
    FixedExpenses.getAll(),
    Debts.getAll(),
  ]);

  const upcoming = [];

  fixedExp.forEach(e => {
    if (!e.day || e.paid_this_month) return;
    const daysUntil = e.day - dayOfMonth;
    if (daysUntil >= 0 && daysUntil <= advanceDays) {
      upcoming.push({ name: e.name, amount: e.amount, daysUntil, type: 'fixed' });
    }
    if (daysUntil < 0) {
      upcoming.push({ name: e.name, amount: e.amount, daysOverdue: Math.abs(daysUntil), type: 'overdue' });
    }
  });

  debts.forEach(d => {
    if (!d.cuota_day || d.paid_this_month) return;
    const daysUntil = d.cuota_day - dayOfMonth;
    if (daysUntil >= 0 && daysUntil <= advanceDays) {
      upcoming.push({ name: d.name, amount: d.cuota_amount, daysUntil, type: 'debt' });
    }
  });

  return upcoming;
}

export async function sendDailyNotifications() {
  const hasPermission = await requestPermission();
  if (!hasPermission) return;

  const upcoming = await checkUpcomingPayments();

  upcoming.slice(0, 3).forEach(item => {
    if (item.type === 'overdue') {
      const msg = pick(MESSAGES.overdue)(item.name, item.daysOverdue);
      notify('⚠️ Pago pendiente', msg, { tag: `overdue-${item.name}` });
    } else {
      const msg = pick(MESSAGES.upcoming)(item.name, item.amount, item.daysUntil);
      notify('📅 Pago próximo', msg, { tag: `upcoming-${item.name}` });
    }
  });
}

// Schedule daily check at 9am
export function scheduleDailyCheck() {
  const now = new Date();
  const next9am = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0);
  if (next9am <= now) next9am.setDate(next9am.getDate() + 1);
  const msUntil = next9am - now;
  setTimeout(() => {
    sendDailyNotifications();
    setInterval(sendDailyNotifications, 24 * 60 * 60 * 1000);
  }, msUntil);
}
