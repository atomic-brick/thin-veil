// Writes the synthetic step fixtures until real ones are recorded with
// tools/recorder/. Run it from the repo root:
//
//   node tests/fixtures/steps-synthetic.mjs
//
// It's seeded, so it writes exactly the same files every time.
//
// The model: a phone held upright in portrait in front of the body, tilted
// back about 25 degrees, sampled at about 60 Hz with timing jitter, like
// devicemotion. Each step is a heel-strike pulse followed by a dip in the
// vertical acceleration, with sway, a forward and back jolt, hand tremor and
// sensor noise on top. Device axes follow the W3C spec: x to the right of the
// screen, y up the screen, z out of the screen. accelerationIncludingGravity
// reads +9.81 m/s2 straight up when the phone is still.

import { writeFileSync } from 'node:fs';

const G = 9.81;
const RATE_HZ = 60;
const JITTER_MS = 2;

/** A seeded random number generator (mulberry32), returning numbers in [0, 1). */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A normally distributed random number, from two uniform ones (Box-Muller). */
function gaussian(random) {
  const u = 1 - random();
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const bump = (t, center, width) => Math.exp(-((t - center) ** 2) / (2 * width * width));
const round = (value, places) => Number(value.toFixed(places));

/**
 * Samples one recording.
 * @param {object} model
 * @param {number} model.seed
 * @param {number} model.durationMs
 * @param {(t: number) => number} model.tiltDeg  How far the phone leans back.
 * @param {(t: number) => { up: number, right: number, back: number }} model.motion
 *   The phone's own acceleration in m/s2, in world directions relative to the player.
 * @param {() => number} random
 */
function sample({ durationMs, tiltDeg, motion }, random) {
  const tremor = [0, 1, 2].map(() => ({ phase: random() * 2 * Math.PI, hz: 8 + random() * 3 }));
  const rows = [];
  let t = 1000 + random() * 500;
  const end = t + durationMs;
  const start = t;
  while (t < end) {
    const local = t - start;
    const tilt = (tiltDeg(local) * Math.PI) / 180;
    const { up, right, back } = motion(local);
    // World directions in device axes: up is (0, cos, sin), toward the player is (0, -sin, cos).
    const vertical = G + up;
    const axes = [
      right,
      vertical * Math.cos(tilt) - back * Math.sin(tilt),
      vertical * Math.sin(tilt) + back * Math.cos(tilt),
    ];
    const reading = axes.map((value, k) => {
      const shake = 0.08 * Math.sin(2 * Math.PI * tremor[k].hz * (local / 1000) + tremor[k].phase);
      return round(value + shake + 0.06 * gaussian(random), 3);
    });
    rows.push([round(t, 1), ...reading]);
    t += 1000 / RATE_HZ + (random() * 2 - 1) * JITTER_MS;
  }
  return rows;
}

/** A slow, smooth wander made of a few sine waves, for tilt and sway. */
function wander(random, amount, periodsMs) {
  const parts = periodsMs.map((period) => ({ period, phase: random() * 2 * Math.PI, size: amount * (0.5 + random() * 0.5) }));
  return (t) => parts.reduce((sum, { period, phase, size }) => sum + size * Math.sin((2 * Math.PI * t) / period + phase), 0) / parts.length;
}

/** A 10-step walk, with 1.5 s of standing still before and after. */
function walk() {
  const random = seeded(10);
  const steps = [];
  let t = 1500;
  for (let k = 0; k < 10; k++) {
    // The first and last steps are softer, as when starting and stopping.
    const size = k === 0 ? 0.75 : k === 1 ? 0.9 : k === 9 ? 0.8 : 0.9 + random() * 0.2;
    steps.push({ t, size });
    t += 530 + random() * 60;
  }
  const walkEnd = steps[9].t + 300;
  const tilt = wander(random, 3, [3100, 5300]);
  const motion = (now) => {
    let up = 0;
    let back = 0;
    for (const step of steps) {
      // Heel strike, then the body settles: the two have the same area, so the phone doesn't drift up or down.
      up += step.size * (3.0 * bump(now, step.t, 40) - 1.5 * bump(now, step.t + 150, 80));
      back += step.size * (1.2 * bump(now, step.t + 20, 50) - 1.2 * bump(now, step.t + 250, 50));
    }
    const walking = now > steps[0].t - 300 && now < walkEnd;
    const right = walking ? 0.6 * Math.sin((Math.PI * (now - steps[0].t)) / 560) : 0;
    return { up, right, back };
  };
  return {
    description: 'A 10-step walk at about 1.8 steps a second, with the phone held in front, and 1.5 s of standing still before and after.',
    expectedSteps: 10,
    rows: sample({ durationMs: walkEnd + 1500, tiltDeg: (now) => 25 + tilt(now), motion }, random),
  };
}

/** Standing still for 8 s: the hand wanders and twice adjusts its grip. */
function still() {
  const random = seeded(20);
  const tilt = wander(random, 6, [2900, 4100, 6700]);
  const sway = wander(random, 0.15, [1300, 2300]);
  const motion = (now) => ({
    up: 0.5 * bump(now, 3000, 60) - 0.25 * bump(now, 3200, 120) + 0.4 * bump(now, 5500, 60) - 0.2 * bump(now, 5700, 120),
    right: sway(now),
    back: sway(now + 700),
  });
  return {
    description: 'Standing still for 8 s, holding the phone in front, with a slowly wandering hand and two small grip adjustments.',
    expectedSteps: 0,
    rows: sample({ durationMs: 8000, tiltDeg: (now) => 25 + tilt(now), motion }, random),
  };
}

/** Turning in place: one full turn in 6 s with small shuffles of the feet. */
function turn() {
  const random = seeded(30);
  const tilt = wander(random, 8, [2700, 4300]);
  const turnStart = 1000;
  const turnMs = 6000;
  const reach = 0.35; // metres from the turning axis to the phone
  const peak = (4 * Math.PI) / (turnMs / 1000); // rad/s, so the raised-cosine profile adds up to one turn
  const shuffles = [];
  for (let t = turnStart + 300; t < turnStart + turnMs - 200; t += 600 + random() * 200) shuffles.push(t);
  const motion = (now) => {
    const phase = (now - turnStart) / turnMs;
    const turning = phase > 0 && phase < 1;
    const spin = turning ? (peak * (1 - Math.cos(2 * Math.PI * phase))) / 2 : 0;
    const spinRate = turning ? (peak * Math.PI * Math.sin(2 * Math.PI * phase)) / (turnMs / 1000) : 0;
    let up = 0;
    for (const t of shuffles) up += 0.5 * bump(now, t, 40) - 0.25 * bump(now, t + 150, 80);
    // Centripetal acceleration points from the phone toward the player; tangential is sideways.
    return { up, right: reach * spinRate, back: reach * spin * spin };
  };
  return {
    description: 'Turning in place: one full turn in 6 s with the phone held out in front, with small shuffles of the feet, and 1 s of standing still before and after.',
    expectedSteps: 0,
    rows: sample({ durationMs: turnStart + turnMs + 1000, tiltDeg: (now) => 25 + tilt(now), motion }, random),
  };
}

const fixtures = { walk, still, turn };
for (const [name, make] of Object.entries(fixtures)) {
  const { description, expectedSteps, rows } = make();
  const recording = {
    source: 'synthetic',
    generator: 'tests/fixtures/steps-synthetic.mjs',
    description,
    expectedSteps,
    units: { t: 'ms (devicemotion event.timeStamp)', x: 'm/s2', y: 'm/s2', z: 'm/s2' },
    columns: ['t', 'x', 'y', 'z'],
    samples: rows,
  };
  // One sample per line keeps the files readable and their diffs small.
  const lines = rows.map((row) => `    ${JSON.stringify(row)}`).join(',\n');
  const json = JSON.stringify({ ...recording, samples: [] }, null, 2).replace('"samples": []', `"samples": [\n${lines}\n  ]`);
  const file = new URL(`./steps-${name}.synthetic.json`, import.meta.url);
  writeFileSync(file, `${json}\n`);
  console.log(`steps-${name}.synthetic.json: ${rows.length} samples, ${expectedSteps} steps expected`);
}
