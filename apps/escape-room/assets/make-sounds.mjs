// Makes the Silent Study's sounds: small mono 22,050 Hz 16-bit .wav files,
// written next to this script. No dependencies, and no randomness except a
// seeded generator, so every run makes the same files.
//
//   node apps/escape-room/assets/make-sounds.mjs
//
// The sounds are made from sine waves and filtered noise, so they're our own
// work and free to use. Each one has a caption in scene.js.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RATE = 22050;
const TAU = Math.PI * 2;
const here = (name) => fileURLToPath(new URL(name, import.meta.url));

/** A small seeded random number generator (mulberry32): the same numbers on every run. */
function random(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const samplesFor = (seconds) => Math.round(seconds * RATE);
const silence = (seconds) => new Float32Array(samplesFor(seconds));

/** White noise from -1 to 1. */
function noise(seconds, rand) {
  const out = silence(seconds);
  for (let i = 0; i < out.length; i++) out[i] = rand() * 2 - 1;
  return out;
}

/** A one-pole low-pass filter: the sound without what is above `cutoff` Hz. */
function lowPass(input, cutoff) {
  const a = 1 - Math.exp((-TAU * cutoff) / RATE);
  const out = new Float32Array(input.length);
  let y = 0;
  for (let i = 0; i < input.length; i++) {
    y += a * (input[i] - y);
    out[i] = y;
  }
  return out;
}

/** The sound without what is below `cutoff` Hz. */
function highPass(input, cutoff) {
  const low = lowPass(input, cutoff);
  return input.map((x, i) => x - low[i]);
}

/**
 * A band-pass filter whose center can change over time: a state-variable filter.
 * @param {Float32Array} input
 * @param {(t: number) => number} centre  The center in Hz at time t in seconds, up to about 3,500.
 * @param {number} q  Higher is narrower.
 */
function bandPass(input, centre, q) {
  const out = new Float32Array(input.length);
  let low = 0;
  let band = 0;
  for (let i = 0; i < input.length; i++) {
    const f = 2 * Math.sin((Math.PI * centre(i / RATE)) / RATE);
    low += f * band;
    const high = input[i] - low - band / q;
    band += f * high;
    out[i] = band;
  }
  return out;
}

/** Adds `part` into `into`, starting at `seconds`, times `gain`. */
function mixIn(into, part, seconds, gain = 1) {
  const start = samplesFor(seconds);
  for (let i = 0; i < part.length && start + i < into.length; i++) into[start + i] += part[i] * gain;
}

/**
 * Makes a sound that loops with no click: the last `fade` seconds blend into the first.
 * The result is `fade` seconds shorter than the input.
 */
function loopable(input, fade) {
  const n = samplesFor(fade);
  const out = input.slice(0, input.length - n);
  for (let i = 0; i < n; i++) {
    const w = i / n;
    out[i] = input[i] * Math.sin((w * Math.PI) / 2) + input[out.length + i] * Math.cos((w * Math.PI) / 2);
  }
  return out;
}

/** Scales the sound so its loudest sample is `peak` (0 to 1), and softens the first and last few milliseconds. */
function finish(input, peak, { edges = true } = {}) {
  let loudest = 0;
  for (const x of input) loudest = Math.max(loudest, Math.abs(x));
  const scale = loudest > 0 ? peak / loudest : 0;
  const ramp = samplesFor(0.006);
  return input.map((x, i) => {
    const edge = edges ? Math.min(1, i / ramp, (input.length - 1 - i) / ramp) : 1;
    return x * scale * edge;
  });
}

/** 16-bit mono PCM in a WAV file. */
function wavFile(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((x, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** A bell-like note: a few inharmonic partials that die away at different speeds. */
function bell(freq, seconds, rand) {
  const out = silence(seconds);
  const drift = 1 + (rand() - 0.5) * 0.012;
  const partials = [[1, 1, 2.4], [2.76, 0.45, 4.5], [5.4, 0.2, 7], [8.93, 0.08, 11]];
  for (const [ratio, gain, decay] of partials) {
    const w = TAU * freq * ratio * drift;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      out[i] += Math.sin(w * t) * gain * Math.exp(-decay * t);
    }
  }
  // The tiny tick of the comb hitting the pin.
  const tick = highPass(noise(0.01, rand), 2500);
  for (let i = 0; i < tick.length; i++) out[i] += tick[i] * 0.12 * (1 - i / tick.length);
  return out;
}

/** Room tone: a low drone and a faint, slow breath of air. Loops. */
function roomTone() {
  const rand = random(11);
  const seconds = 8;
  const out = silence(seconds);
  // Every frequency fits a whole number of times into 8 seconds, so the drone loops exactly.
  for (const [freq, gain] of [[55, 1], [55.125, 0.7], [82.5, 0.5], [110, 0.3], [164.5, 0.12]]) {
    const w = TAU * freq;
    for (let i = 0; i < out.length; i++) out[i] += Math.sin(w * (i / RATE)) * gain;
  }
  for (let i = 0; i < out.length; i++) out[i] *= 0.8 + 0.2 * Math.sin((TAU * 2 * i) / out.length);
  const air = loopable(bandPass(noise(seconds + 1, rand), (t) => 420 + 260 * Math.sin(TAU * 0.11 * t), 1.5), 1);
  for (let i = 0; i < out.length; i++) out[i] += air[i] * 0.7;
  return finish(out, 0.5, { edges: false });
}

/** A candle: a faint hiss and now and then a tiny pop. Loops. */
function candleCrackle() {
  const rand = random(23);
  const seconds = 6;
  const fade = 0.5;
  const out = silence(seconds + fade);
  const hiss = highPass(lowPass(noise(seconds + fade, rand), 5000), 1500);
  for (let i = 0; i < out.length; i++) out[i] = hiss[i] * 0.05;
  for (let t = rand() * 0.4; t < seconds + fade - 0.1; t += 0.12 + rand() * 0.55) {
    const length = 0.004 + rand() * 0.02;
    const pop = highPass(noise(length, rand), 600 + rand() * 1500);
    const gain = 0.25 + rand() * 0.75;
    for (let i = 0; i < pop.length; i++) pop[i] *= gain * (1 - i / pop.length) ** 2;
    mixIn(out, pop, t);
  }
  return finish(loopable(out, fade), 0.5, { edges: false });
}

/** A slow, slightly off-key music box tune in a minor key, with a flat second note. */
function musicBox() {
  const rand = random(37);
  const beat = 0.39;
  // [semitones above A4, beats]
  const tune = [
    [7, 1], [3, 1], [7, 1], [12, 1.5], [10, 0.5], [8, 1], [7, 2],
    [8, 1], [5, 1], [8, 1], [10, 1.5], [8, 0.5], [7, 1], [3, 2],
    [2, 1], [3, 1], [0, 3],
  ];
  const total = tune.reduce((sum, [, beats]) => sum + beats, 0) * beat + 2.2;
  const out = silence(total);
  let at = 0;
  for (const [semitones, beats] of tune) {
    mixIn(out, bell(440 * 2 ** (semitones / 12), 2, rand), at, 0.8);
    at += beats * beat;
  }
  return finish(out, 0.6);
}

/** A drawer that sticks and gives: a rough, rising and falling groan. */
function drawerCreak() {
  const rand = random(41);
  const seconds = 1.5;
  const out = silence(seconds);
  const grain = lowPass(noise(seconds, rand), 40);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const freq = 150 + 130 * Math.sin((Math.PI * t) / seconds) ** 1.5 + grain[i] * 600;
    phase += freq / RATE;
    const saw = 2 * (phase % 1) - 1;
    const slip = 0.45 + 0.55 * Math.abs(grain[i] * 14);
    const envelope = Math.min(1, t / 0.12) * Math.min(1, (seconds - t) / 0.45);
    out[i] = saw * Math.min(1, slip) * envelope;
  }
  const rough = lowPass(out, 1400);
  const wood = lowPass(noise(seconds, rand), 300);
  for (let i = 0; i < rough.length; i++) rough[i] += wood[i] * 0.5 * Math.sin((Math.PI * i) / rough.length);
  return finish(rough, 0.55);
}

/** A brass key picked up: two small metallic taps. */
function keyClink() {
  const out = silence(0.7);
  for (const [seconds, gain] of [[0, 1], [0.16, 0.55]]) {
    const hit = silence(0.5);
    for (const [freq, level, decay] of [[2637, 1, 14], [3520, 0.6, 20], [4978, 0.35, 30], [6644, 0.15, 45]]) {
      for (let i = 0; i < hit.length; i++) hit[i] += Math.sin(TAU * freq * (i / RATE)) * level * Math.exp((-decay * i) / RATE);
    }
    mixIn(out, hit, seconds, gain);
  }
  return finish(out, 0.6);
}

/** A lock turning: a sharp tick, a heavy thunk, and the bolt sliding back. */
function doorUnlock() {
  const rand = random(53);
  const out = silence(1.1);
  const tick = highPass(noise(0.03, rand), 2000);
  for (let i = 0; i < tick.length; i++) tick[i] *= Math.exp((-i / RATE) * 160);
  mixIn(out, tick, 0, 0.9);
  const thunk = silence(0.35);
  for (let i = 0; i < thunk.length; i++) {
    const t = i / RATE;
    thunk[i] = Math.sin(TAU * (60 + 50 * Math.exp(-t * 18)) * t) * Math.exp(-t * 14);
  }
  mixIn(out, thunk, 0.14, 1);
  const slide = lowPass(noise(0.3, rand), 900);
  for (let i = 0; i < slide.length; i++) slide[i] *= Math.sin((Math.PI * i) / slide.length) * 0.35;
  mixIn(out, slide, 0.5);
  const last = highPass(noise(0.02, rand), 1500);
  for (let i = 0; i < last.length; i++) last[i] *= Math.exp((-i / RATE) * 200);
  mixIn(out, last, 0.85, 0.6);
  return finish(out, 0.7);
}

/** Breath and a few soft syllables, too quiet to make out. `syllables` are [centre, width, gain] in seconds. */
function whisperOf(seed, seconds, syllables, peak) {
  const rand = random(seed);
  const voiced = bandPass(noise(seconds, rand), (t) => 1700 + 1300 * Math.sin(TAU * 0.8 * t + 1), 3);
  const breath = highPass(lowPass(noise(seconds, rand), 6000), 3000);
  const out = silence(seconds);
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    let envelope = 0.04;
    for (const [centre, width, gain] of syllables) envelope += gain * Math.exp(-(((t - centre) / width) ** 2));
    out[i] = (voiced[i] * 1.4 + breath[i] * 0.5) * envelope;
  }
  return finish(out, peak);
}

/** A whisper from the dark, behind you. Comes from her, in 3D. */
const whisper = () => whisperOf(67, 2.6, [[0.5, 0.2, 1], [1.1, 0.14, 0.7], [1.75, 0.3, 0.9]], 0.45);

/** A closer, longer whisper, for the moment she has you. */
const caughtWhisper = () => whisperOf(71, 1.6, [[0.25, 0.14, 1], [0.7, 0.12, 0.8], [1.1, 0.2, 1]], 0.7);

/** A heartbeat, lub-dub, that loops: one beat takes `period` seconds, and the second thump comes `gap` seconds after the first. */
function beat(period, gap) {
  const out = silence(period);
  for (const [seconds, low, high, gain] of [[0, 45, 80, 1], [gap, 52, 95, 0.7]]) {
    const thump = silence(0.3);
    for (let i = 0; i < thump.length; i++) {
      const t = i / RATE;
      thump[i] = Math.sin(TAU * (low + (high - low) * Math.exp(-t * 30)) * t) * Math.min(1, t / 0.006) * Math.exp(-t * 17);
    }
    mixIn(out, thump, seconds, gain);
  }
  return finish(out, 0.85, { edges: false });
}

/** A slow heartbeat. Loops: one beat takes 0.8 seconds. */
const heartbeat = () => beat(0.8, 0.27);

/** A fast heartbeat, for when she is near. Loops: one beat takes 0.5 seconds. */
const heartbeatFast = () => beat(0.5, 0.17);

/** Slow breathing, in and out, close by. Loops: the breath dies away to nothing at both ends. */
function breath() {
  const rand = random(83);
  const seconds = 3.2;
  const air = bandPass(noise(seconds, rand), (t) => 900 + 500 * Math.sin(TAU * 0.31 * t), 1.8);
  const out = silence(seconds);
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    // In from 0.1 to 1.3 seconds, out from 1.7 to 3.1.
    const inhale = t > 0.1 && t < 1.3 ? Math.sin((Math.PI * (t - 0.1)) / 1.2) ** 2 : 0;
    const exhale = t > 1.7 && t < 3.1 ? 0.8 * Math.sin((Math.PI * (t - 1.7)) / 1.4) ** 2 : 0;
    out[i] = air[i] * (inhale + exhale);
  }
  return finish(out, 0.5, { edges: false });
}

/** Three notes of the music box, by themselves, a little wrong. */
function musicBoxNotes() {
  const rand = random(97);
  const out = silence(4);
  // B, C and F sharp above: a half step, then a tritone.
  [[2, 0], [3, 0.6], [8, 1.3]].forEach(([semitones, seconds]) => mixIn(out, bell(440 * 2 ** (semitones / 12), 2.4, rand), seconds, 0.8));
  return finish(out, 0.55);
}

/** A book hitting a wooden floor: a low knock and a short slap. */
function bookThud() {
  const rand = random(101);
  const out = silence(0.8);
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    out[i] = Math.sin(TAU * (38 + 50 * Math.exp(-t * 22)) * t) * Math.exp(-t * 9) * Math.min(1, t / 0.004);
  }
  const slap = lowPass(noise(0.08, rand), 700);
  for (let i = 0; i < slap.length; i++) slap[i] *= Math.exp((-i / RATE) * 60);
  mixIn(out, slap, 0, 0.6);
  return finish(out, 0.8);
}

const sounds = {
  'room-tone': roomTone,
  'candle-crackle': candleCrackle,
  'music-box': musicBox,
  'drawer-creak': drawerCreak,
  'key-clink': keyClink,
  'door-unlock': doorUnlock,
  whisper,
  heartbeat,
  'heartbeat-fast': heartbeatFast,
  breath,
  'music-box-notes': musicBoxNotes,
  'book-thud': bookThud,
  'caught-whisper': caughtWhisper,
};

let total = 0;
for (const [name, make] of Object.entries(sounds)) {
  const file = wavFile(make());
  writeFileSync(here(`${name}.wav`), file);
  total += file.length;
  console.log(`${name}.wav  ${(file.length / 1024).toFixed(0)} KB  ${((file.length - 44) / 2 / RATE).toFixed(1)} s`);
}
console.log(`Total ${(total / 1024 / 1024).toFixed(2)} MB`);
