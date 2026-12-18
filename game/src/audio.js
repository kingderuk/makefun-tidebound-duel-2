// Procedural harbour sounds: no audio files, just oscillators shaped into
// card snaps, bell tolls and a low sea swell. Everything is created lazily
// after the first user gesture, as browsers require.

let context = null;
let muted = false;

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone({ freq, end, type = 'sine', gain = 0.12, length = 0.18, delay = 0 }) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (end) osc.frequency.exponentialRampToValueAtTime(end, start + length);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

function noiseBurst({ gain = 0.08, length = 0.12, delay = 0, cutoff = 1800 }) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const frames = Math.max(1, Math.floor(ctx.sampleRate * length));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(start);
}

export const sounds = {
  draw() {
    noiseBurst({ gain: 0.05, length: 0.09, cutoff: 2600 });
  },
  play() {
    noiseBurst({ gain: 0.1, length: 0.08, cutoff: 3200 });
    tone({ freq: 392, type: 'triangle', gain: 0.07, length: 0.14, delay: 0.02 });
  },
  summon() {
    tone({ freq: 196, end: 294, type: 'triangle', gain: 0.1, length: 0.22 });
    tone({ freq: 587, type: 'sine', gain: 0.05, length: 0.2, delay: 0.08 });
  },
  attack() {
    tone({ freq: 720, end: 180, type: 'sawtooth', gain: 0.05, length: 0.16 });
    noiseBurst({ gain: 0.09, length: 0.1, cutoff: 1200, delay: 0.05 });
  },
  hurt() {
    tone({ freq: 160, end: 90, type: 'square', gain: 0.06, length: 0.16 });
  },
  heal() {
    tone({ freq: 523, type: 'sine', gain: 0.07, length: 0.25 });
    tone({ freq: 784, type: 'sine', gain: 0.06, length: 0.3, delay: 0.09 });
  },
  spell() {
    tone({ freq: 880, end: 1320, type: 'sine', gain: 0.06, length: 0.24 });
    noiseBurst({ gain: 0.04, length: 0.2, cutoff: 4200 });
  },
  turn() {
    tone({ freq: 659, type: 'triangle', gain: 0.08, length: 0.18 });
    tone({ freq: 988, type: 'triangle', gain: 0.06, length: 0.22, delay: 0.1 });
  },
  bell() {
    tone({ freq: 233, type: 'sine', gain: 0.14, length: 0.9 });
    tone({ freq: 466, type: 'sine', gain: 0.05, length: 0.7 });
    tone({ freq: 699, type: 'sine', gain: 0.03, length: 0.5 });
  },
  victory() {
    [392, 523, 659, 784].forEach((freq, i) =>
      tone({ freq, type: 'triangle', gain: 0.1, length: 0.4, delay: i * 0.13 }));
  },
  defeat() {
    [392, 330, 262, 196].forEach((freq, i) =>
      tone({ freq, type: 'triangle', gain: 0.1, length: 0.45, delay: i * 0.16 }));
  },
};

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}
