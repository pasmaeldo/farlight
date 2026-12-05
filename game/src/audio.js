// audio.js — every sound is synthesized with WebAudio: no audio files are
// loaded, so the game stays offline. Thrust hum, scan ping, discovery
// chime, flare alarm, dock clunk. Created lazily on first input (browsers
// block audio before a gesture); shot mode never needs it.

export function createAudio() {
  return { ctx: null, hum: null, humGain: null, enabled: true, muted: false };
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.humGain && audio.ctx) {
    audio.humGain.gain.setTargetAtTime(muted ? 0 : 0.05, audio.ctx.currentTime, 0.05);
  }
}

export function isMuted(audio) { return !!audio.muted; }

function ensureCtx(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    audio.ctx = new AC();
    // Thrust hum: a low sawtooth through a low-pass, gain follows thrust.
    const osc = audio.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    const gain = audio.ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter); filter.connect(gain); gain.connect(audio.ctx.destination);
    osc.start();
    audio.hum = osc; audio.humGain = gain;
  } catch (e) {
    audio.enabled = false;
  }
  return audio.ctx;
}

export function unlockAudio(audio) {
  if (!audio.enabled) return;
  const ctx = ensureCtx(audio);
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function setThrustHum(audio, on, boost) {
  if (!audio.ctx || !audio.humGain) return;
  const target = (on && !audio.muted) ? (boost ? 0.085 : 0.05) : 0;
  audio.humGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.08);
  if (audio.hum) audio.hum.frequency.setTargetAtTime(boost ? 74 : 52, audio.ctx.currentTime, 0.1);
}

function blip(audio, freq, dur, type, gainVal, when) {
  if (!audio.enabled || audio.muted) return;
  const ctx = ensureCtx(audio);
  if (!ctx) return;
  const t = ctx.currentTime + (when || 0);
  const osc = ctx.createOscillator();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(gainVal || 0.12, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain); gain.connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.05);
}

export function playScanPing(audio) { blip(audio, 1180, 0.35, 'sine', 0.1); }
export function playDiscovery(audio) {
  blip(audio, 660, 0.5, 'sine', 0.12);
  blip(audio, 990, 0.7, 'sine', 0.1, 0.12);
}
export function playTriangulation(audio) {
  blip(audio, 520, 0.4, 'triangle', 0.12);
  blip(audio, 780, 0.4, 'triangle', 0.12, 0.1);
  blip(audio, 1040, 0.8, 'triangle', 0.12, 0.2);
}
export function playDock(audio) { blip(audio, 220, 0.25, 'square', 0.07); blip(audio, 330, 0.4, 'sine', 0.1, 0.08); }
export function playUpgrade(audio) {
  blip(audio, 880, 0.35, 'sine', 0.11);
  blip(audio, 1174, 0.35, 'sine', 0.11, 0.09);
  blip(audio, 1568, 0.6, 'sine', 0.1, 0.18);
}
export function playDenied(audio) { blip(audio, 196, 0.25, 'square', 0.07); }
export function playMine(audio) { blip(audio, 180, 0.12, 'square', 0.05); }
export function playAlarm(audio) {
  blip(audio, 440, 0.3, 'sawtooth', 0.06);
  blip(audio, 415, 0.3, 'sawtooth', 0.06, 0.35);
}
export function playDamage(audio) { blip(audio, 140, 0.3, 'sawtooth', 0.1); }
