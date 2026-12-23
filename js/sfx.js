// Pure Web Audio API procedural sound effects (100% offline, zero audio files).
(() => {
  'use strict';
  window.App = window.App || {};

let audioCtx = null;
let muted = false;

function ensureContext() {
  if (muted) return null;
  if (typeof window === 'undefined') return null;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freqStart, freqEnd, duration, type = 'sine', volume = 0.16, delay = 0) {
  const ctx = ensureContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Ignore transient Web Audio errors on restricted devices
  }
}

function playNoise(duration, volume = 0.16, filterFreq = 900) {
  const ctx = ensureContext();
  if (!ctx) return;
  try {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    source.stop(ctx.currentTime + duration + 0.02);
  } catch {
    // Ignore transient Web Audio errors
  }
}

function setMuted(value) {
  muted = Boolean(value);
}

function isMuted() {
  return muted;
}

function toggleMute() {
  muted = !muted;
  if (!muted) {
    ensureContext();
  }
  return muted;
}

function playPop() {
  playTone(360, 740, 0.09, 'sine', 0.16);
  playTone(680, 960, 0.06, 'triangle', 0.08, 0.02);
}

function playShoot() {
  playTone(540, 170, 0.14, 'sawtooth', 0.1);
  playTone(320, 120, 0.12, 'triangle', 0.12);
}

function playBounce() {
  playTone(260, 520, 0.11, 'sine', 0.14);
}

function playHit() {
  playTone(190, 75, 0.09, 'square', 0.1);
  playNoise(0.06, 0.1, 1400);
}

function playExplosion() {
  playNoise(0.32, 0.24, 680);
  playTone(120, 42, 0.3, 'sawtooth', 0.16);
}

function playFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(freq, freq, idx === 3 ? 0.38 : 0.14, 'triangle', 0.16, idx * 0.1);
  });
  playTone(1046.5, 1318.5, 0.28, 'sine', 0.1, 0.42);
}

function playBossAlarm() {
  for (let i = 0; i < 3; i++) {
    const start = i * 0.26;
    playTone(680, 420, 0.18, 'sawtooth', 0.12, start);
    playTone(340, 220, 0.18, 'square', 0.07, start);
  }
}

function playTick() {
  playTone(900, 700, 0.04, 'square', 0.06);
}

  window.App.sfx = {
    setMuted,
    isMuted,
    toggleMute,
    playPop,
    playShoot,
    playBounce,
    playHit,
    playExplosion,
    playFanfare,
    playBossAlarm,
    playTick,
  };
})();
