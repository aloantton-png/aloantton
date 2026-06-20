/**
 * sounds.js — Tone.js FM bell sounds
 * Warm, organic, FM synthesis with long reverb decay.
 */

let _toneReady = false;
let _reverb = null;
let _synth = null;

async function ensureTone() {
  if (_toneReady) return;
  // Tone.js loaded via CDN in index.html
  if (typeof Tone === 'undefined') return;
  await Tone.start();

  _reverb = new Tone.Reverb({ decay: 3, wet: 0.4 }).toDestination();
  await _reverb.ready;

  _synth = new Tone.FMSynth({
    harmonicity: 3,
    modulationIndex: 10,
    envelope: { attack: 0.01, decay: 0.5, sustain: 0.1, release: 2.5 },
    modulationEnvelope: { attack: 0.01, decay: 0.5, sustain: 0.2, release: 2 },
    oscillator: { type: 'sine' },
    modulation: { type: 'sine' },
    volume: -8,
  }).connect(_reverb);

  _toneReady = true;
}

function playNote(note, time = Tone.now(), dur = '2n') {
  if (!_synth) return;
  _synth.triggerAttackRelease(note, dur, time);
}

// ── GOAL 100% — ascending bell arpeggio (C5-E5-G5-C6) ─────────────
export async function soundGoalComplete() {
  await ensureTone();
  if (!_toneReady) return;
  const now = Tone.now();
  const notes = ['C5', 'E5', 'G5', 'C6'];
  notes.forEach((n, i) => playNote(n, now + i * 0.18, '2n'));
}

// ── DEBT PAID — deep bell resolving upward ──────────────────────────
export async function soundDebtPaid() {
  await ensureTone();
  if (!_toneReady) return;
  const now = Tone.now();
  const deepSynth = new Tone.FMSynth({
    harmonicity: 1.5,
    modulationIndex: 5,
    envelope: { attack: 0.02, decay: 1.2, sustain: 0.05, release: 3 },
    volume: -10,
  }).connect(_reverb);
  deepSynth.triggerAttackRelease('G3', '1n', now);
  deepSynth.triggerAttackRelease('C4', '2n', now + 0.6);
  deepSynth.triggerAttackRelease('G4', '2n', now + 1.1);
  setTimeout(() => deepSynth.dispose(), 5000);
}

// ── PAYMENT CONFIRMED — single clean bell ──────────────────────────
export async function soundPaymentConfirmed() {
  await ensureTone();
  if (!_toneReady) return;
  playNote('A4', Tone.now(), '4n');
}

// ── DAILY STREAK — wind chime sequence ────────────────────────────
export async function soundStreak() {
  await ensureTone();
  if (!_toneReady) return;
  const now = Tone.now();
  const notes = ['E5', 'G5', 'A5', 'B5', 'E6'];
  notes.forEach((n, i) => playNote(n, now + i * 0.09, '8n'));
}

// ── MILESTONE (25/50/75%) — short ascending pair ──────────────────
export async function soundMilestone() {
  await ensureTone();
  if (!_toneReady) return;
  const now = Tone.now();
  playNote('C5', now, '4n');
  playNote('E5', now + 0.15, '4n');
}

// ── INCOME REGISTERED ─────────────────────────────────────────────
export async function soundIncome() {
  await ensureTone();
  if (!_toneReady) return;
  const now = Tone.now();
  playNote('G4', now, '8n');
  playNote('C5', now + 0.12, '4n');
}
