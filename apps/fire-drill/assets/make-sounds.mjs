// Makes Fire Drill's sounds: small mono 16-bit .wav files at 22.05 kHz, made
// from sine waves and seeded noise, so every run gives the same bytes and no
// sound file is downloaded or licensed. Run it from the repo root:
//
//   node apps/fire-drill/assets/make-sounds.mjs
//
// No dependencies. tests/fire-drill-sounds.test.mjs checks the committed
// files are exactly what this script makes.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SAMPLE_RATE = 22050;

/** A seeded random generator (mulberry32), from 0 up to but not including 1. */
function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Silence of the given length in seconds. */
const silence = (seconds) => new Float32Array(Math.round(seconds * SAMPLE_RATE));

/** Adds `part` into `track` starting at `at` seconds. With `wrap`, what runs past the end continues at the start, so a loop has no seam. */
function mix(track, part, at, gain = 1, wrap = false) {
  const start = Math.round(at * SAMPLE_RATE);
  for (let i = 0; i < part.length; i++) {
    let k = start + i;
    if (k >= track.length) {
      if (!wrap) break;
      k %= track.length;
    }
    track[k] += part[i] * gain;
  }
}

/** A sine tone with a short attack and release, so it doesn't click. */
function tone(frequency, seconds, { attack = 0.005, release = 0.01, harmonic = 0 } = {}) {
  const out = silence(seconds);
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    const envelope = Math.min(1, t / attack, (seconds - t) / release);
    const phase = 2 * Math.PI * frequency * t;
    out[i] = (Math.sin(phase) + harmonic * Math.sin(2 * phase)) * Math.max(0, envelope);
  }
  return out;
}

/** A damped sine, such as a bell or a knock. `decay` is how many seconds it takes to fall to about a third. */
function ping(frequency, seconds, decay, { sweep = 0 } = {}) {
  const out = silence(seconds);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / SAMPLE_RATE;
    phase += (2 * Math.PI * (frequency + sweep * t)) / SAMPLE_RATE;
    out[i] = Math.sin(phase) * Math.exp(-t / decay);
  }
  return out;
}

/** White noise, from a seeded generator. */
function noise(seconds, random) {
  const out = silence(seconds);
  for (let i = 0; i < out.length; i++) out[i] = random() * 2 - 1;
  return out;
}

/** One-pole low-pass, in place. A higher cutoff lets more through. */
function lowPass(samples, cutoff) {
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SAMPLE_RATE);
  let y = 0;
  for (let i = 0; i < samples.length; i++) {
    y += a * (samples[i] - y);
    samples[i] = y;
  }
  return samples;
}

/** One-pole high-pass, in place: what the low-pass leaves out. */
function highPass(samples, cutoff) {
  const low = lowPass(Float32Array.from(samples), cutoff);
  for (let i = 0; i < samples.length; i++) samples[i] -= low[i];
  return samples;
}

/** Fades the start and the end of a sound over `seconds`, in place. */
function fade(samples, seconds) {
  const n = Math.min(Math.floor(samples.length / 2), Math.round(seconds * SAMPLE_RATE));
  for (let i = 0; i < n; i++) {
    const g = i / n;
    samples[i] *= g;
    samples[samples.length - 1 - i] *= g;
  }
  return samples;
}

/** Scales the loudest sample to `peak`, so no sound clips. */
function normalise(samples, peak) {
  let loudest = 0;
  for (const s of samples) loudest = Math.max(loudest, Math.abs(s));
  if (loudest === 0) return samples;
  const gain = peak / loudest;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
}

/** A smoke alarm: three beeps at 3.1 kHz and a pause, 2 seconds, ending in silence so it loops cleanly. */
function smokeAlarm() {
  const track = silence(2);
  for (let beep = 0; beep < 3; beep++) mix(track, tone(3100, 0.22, { harmonic: 0.25 }), beep * 0.5);
  return normalise(track, 0.5);
}

/** Fire crackling: a low rumble that swells and fades, and random pops. 3 seconds, and it loops without a seam. */
function fireCrackle() {
  const random = createRandom(11);
  const seconds = 3;
  const track = silence(seconds);
  const bed = lowPass(noise(seconds, random), 700);
  for (let i = 0; i < track.length; i++) {
    const t = i / SAMPLE_RATE;
    // Both swells repeat a whole number of times in 3 seconds, so the end meets the start.
    const swell = 0.6 + 0.25 * Math.sin((2 * Math.PI * t * 2) / seconds) + 0.15 * Math.sin((2 * Math.PI * t * 5) / seconds + 1);
    track[i] = bed[i] * 2.2 * swell;
  }
  let at = 0;
  while (at < seconds) {
    at += -Math.log(1 - random()) / 16;
    if (at >= seconds) break;
    const length = 0.004 + random() * 0.02;
    const pop = highPass(noise(length, random), 1200 + random() * 2000);
    for (let i = 0; i < pop.length; i++) pop[i] *= Math.exp((-i / SAMPLE_RATE) / (length / 3));
    mix(track, pop, at, 0.5 + random() * 1.8, true);
  }
  return normalise(fade(track, 0.03), 0.6);
}

/** The extinguisher's spray: a hiss of filtered noise, 1 second, which plays in a loop while the player squeezes. */
function extinguisherHiss() {
  const random = createRandom(23);
  const hiss = lowPass(highPass(noise(1, random), 1800), 7500);
  return normalise(fade(hiss, 0.012), 0.55);
}

/** The pin coming out: a sharp click, then a smaller metal tick. */
function pinClick() {
  const random = createRandom(31);
  const track = silence(0.14);
  const burst = highPass(noise(0.004, random), 1500);
  mix(track, burst, 0, 1.2);
  mix(track, ping(2300, 0.06, 0.012), 0, 0.8);
  mix(track, ping(3300, 0.05, 0.008), 0.045, 0.45);
  return normalise(track, 0.7);
}

/** The stove knob: a lower, rounder click-clack. */
function knobClick() {
  const random = createRandom(41);
  const track = silence(0.12);
  mix(track, ping(850, 0.08, 0.016), 0, 1);
  mix(track, highPass(noise(0.005, random), 800), 0, 0.5);
  mix(track, ping(1250, 0.05, 0.01), 0.055, 0.5);
  return normalise(track, 0.7);
}

/** The breaker switching off: a heavy thunk with a knock on top. */
function breakerClunk() {
  const random = createRandom(53);
  const track = silence(0.4);
  mix(track, ping(95, 0.3, 0.07, { sweep: -80 }), 0, 1);
  mix(track, ping(420, 0.1, 0.02), 0, 0.5);
  mix(track, lowPass(noise(0.03, random), 2500), 0, 0.6);
  mix(track, ping(260, 0.12, 0.03), 0.07, 0.3);
  return normalise(track, 0.8);
}

/** Success: three rising bell notes, C, E and G. */
function successChime() {
  const track = silence(1.3);
  [523.25, 659.25, 783.99].forEach((frequency, k) => {
    mix(track, ping(frequency, 1.1, 0.28), k * 0.14, 1);
    mix(track, ping(frequency * 2, 0.6, 0.12), k * 0.14, 0.25);
  });
  return normalise(fade(track, 0.004), 0.55);
}

/** The sounds, by file name. */
const MAKERS = {
  'smoke-alarm.wav': smokeAlarm,
  'fire-crackle.wav': fireCrackle,
  'extinguisher-hiss.wav': extinguisherHiss,
  'pin-click.wav': pinClick,
  'knob-click.wav': knobClick,
  'breaker-clunk.wav': breakerClunk,
  'success-chime.wav': successChime,
};

/**
 * Turns samples from -1 to 1 into a mono 16-bit PCM .wav file.
 * @param {Float32Array} samples
 * @returns {Buffer}
 */
export function encodeWav(samples) {
  const dataBytes = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const clipped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clipped * 32767), 44 + i * 2);
  }
  return buffer;
}

/**
 * Makes every sound.
 * @returns {Map<string, Buffer>}  The .wav bytes by file name.
 */
export function makeSounds() {
  return new Map(Object.entries(MAKERS).map(([name, make]) => [name, encodeWav(make())]));
}

// Run as a script: write the files next to this one. Imported by a test: do nothing.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let total = 0;
  for (const [name, bytes] of makeSounds()) {
    writeFileSync(new URL(name, import.meta.url), bytes);
    total += bytes.length;
    console.log(`${name}: ${bytes.length} bytes`);
  }
  console.log(`${total} bytes in all`);
}
