// Tests for the pure effects: flicker, particles and the frame monitor.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom, flickerFactor, MAX_FLICKER } from '../sdk/space/core/flicker.js';
import { createParticles, stepParticles, alphaOf, visibleCount, MAX_PARTICLES, STATIC_PARTICLES } from '../sdk/space/core/particles.js';
import { createFrameMonitor } from '../sdk/space/core/quality.js';

const AREA = { min: [-1, 0, -1], max: [1, 2, 1] };

test('the seeded generator repeats, and stays between 0 and 1', () => {
  const a = createRandom(7);
  const b = createRandom(7);
  for (let k = 0; k < 100; k++) {
    const value = a();
    assert.equal(value, b());
    assert.ok(value >= 0 && value < 1);
  }
  assert.notEqual(createRandom(1)(), createRandom(2)());
});

test('flicker is never fully off, and never below 1 minus its amount', () => {
  for (const amount of [0.1, 0.25, 0.4, 0.9]) {
    const floor = 1 - Math.min(amount, MAX_FLICKER);
    for (let t = 0; t < 60; t += 0.013) {
      const value = flickerFactor(t, { amount, speed: 2, seed: 3 });
      assert.ok(value >= floor - 1e-9 && value <= 1 && value > 0, `${value} at ${t}`);
    }
  }
});

test('flicker is smooth: it changes slowly between samples', () => {
  let previous = flickerFactor(0, { amount: 0.4, speed: 3, seed: 5 });
  for (let t = 0.01; t < 30; t += 0.01) {
    const value = flickerFactor(t, { amount: 0.4, speed: 3, seed: 5 });
    assert.ok(Math.abs(value - previous) < 0.04, `jump of ${Math.abs(value - previous)} at ${t}`);
    previous = value;
  }
});

test('flicker has no big change more than 3 times a second, even with a speed of 50', () => {
  // The speed is limited to 3, so a speed of 50 is the same light.
  for (let t = 0; t < 10; t += 0.07) {
    assert.equal(flickerFactor(t, { amount: 0.4, speed: 50, seed: 11 }), flickerFactor(t, { amount: 0.4, speed: 3, seed: 11 }));
  }
  // Between two noise points the light only rises or only falls, so each turn of direction is one change.
  let direction = 0;
  const turns = [];
  let previous = flickerFactor(0, { amount: 0.4, speed: 50, seed: 11 });
  for (let t = 0.002; t < 40; t += 0.002) {
    const value = flickerFactor(t, { amount: 0.4, speed: 50, seed: 11 });
    const now = Math.sign(value - previous) || direction;
    if (direction !== 0 && now !== direction) turns.push(t);
    direction = now;
    previous = value;
  }
  for (let second = 0; second < 39; second++) {
    const inside = turns.filter((t) => t >= second && t < second + 1).length;
    assert.ok(inside <= 3, `${inside} changes of direction in second ${second}`);
  }
});

test('flicker stays steady with reduce motion, and without an amount', () => {
  for (let t = 0; t < 10; t += 0.37) {
    assert.equal(flickerFactor(t, { amount: 0.4, speed: 2 }, true), 1);
    assert.equal(flickerFactor(t, { amount: 0 }), 1);
  }
});

test('flicker is repeatable, and differs between seeds', () => {
  assert.equal(flickerFactor(1.7, { amount: 0.3, seed: 2 }), flickerFactor(1.7, { amount: 0.3, seed: 2 }));
  assert.notEqual(flickerFactor(1.7, { amount: 0.3, seed: 2 }), flickerFactor(1.7, { amount: 0.3, seed: 9 }));
});

test('particles start inside their area, and the count is capped at 300', () => {
  const state = createParticles({ kind: 'dust', count: 5000, area: AREA, seed: 4 });
  assert.equal(state.count, MAX_PARTICLES);
  for (let k = 0; k < state.count; k++) {
    for (let axis = 0; axis < 3; axis++) {
      assert.ok(state.positions[k * 3 + axis] >= AREA.min[axis] && state.positions[k * 3 + axis] <= AREA.max[axis]);
    }
  }
});

test('the same seed gives the same particles, and a step moves them', () => {
  const a = createParticles({ kind: 'embers', count: 20, area: AREA, seed: 9 });
  const b = createParticles({ kind: 'embers', count: 20, area: AREA, seed: 9 });
  assert.deepEqual([...a.positions], [...b.positions]);
  const before = [...a.positions];
  stepParticles(a, 0.1);
  assert.notDeepEqual([...a.positions], before);
});

test('embers rise, and spray falls back under gravity', () => {
  const embers = createParticles({ kind: 'embers', count: 10, area: { min: [0, 1, 0], max: [0, 1, 0] }, seed: 1 });
  const y0 = embers.positions[1];
  stepParticles(embers, 0.5);
  assert.ok(embers.positions[1] > y0 || embers.ages[0] === 0);
  const spray = createParticles({ kind: 'spray', count: 1, area: { min: [0, 1, 0], max: [0, 1, 0] }, seed: 1 });
  const rise = spray.velocities[1];
  stepParticles(spray, 0.2);
  assert.ok(spray.velocities[1] < rise);
});

test('a particle that lived its life is born again in the area, while emitting', () => {
  const state = createParticles({ kind: 'dust', count: 10, area: AREA, seed: 2, rate: 10 });
  for (let t = 0; t < 20; t += 0.1) stepParticles(state, 0.1);
  for (let k = 0; k < state.count; k++) {
    assert.ok(state.ages[k] >= 0 && state.ages[k] <= state.lives[k]);
    assert.ok(state.positions[k * 3 + 1] > -2 && state.positions[k * 3 + 1] < 4);
  }
});

test('an on-demand emitter starts empty, emits while asked, and fades out after', () => {
  const state = createParticles({ kind: 'spray', count: 40, area: AREA, seed: 3, onDemand: true });
  const visible = () => Array.from({ length: state.count }, (_, k) => alphaOf(state, k)).filter((a) => a > 0).length;
  assert.equal(visible(), 0);
  stepParticles(state, 0.1, { emitting: false });
  assert.equal(visible(), 0, 'nothing is born without emitting');
  for (let t = 0; t < 2; t += 0.05) stepParticles(state, 0.05, { emitting: true });
  assert.ok(visible() > 10, `${visible()} visible while emitting`);
  for (let t = 0; t < 8; t += 0.05) stepParticles(state, 0.05, { emitting: false });
  assert.equal(visible(), 0, 'everything has faded out');
});

test('with reduce motion the particles stay where they are', () => {
  const state = createParticles({ kind: 'smoke', count: 12, area: AREA, seed: 6 });
  const before = [...state.positions];
  stepParticles(state, 1, { reduceMotion: true });
  assert.deepEqual([...state.positions], before);
});

test('alpha rises from 0, peaks in the middle and falls to 0', () => {
  const state = createParticles({ kind: 'dust', count: 1, area: AREA, seed: 1 });
  state.lives[0] = 4;
  state.ages[0] = 0;
  assert.equal(alphaOf(state, 0), 0);
  state.ages[0] = 2;
  assert.ok(Math.abs(alphaOf(state, 0) - 1) < 1e-9);
  state.ages[0] = 4;
  assert.ok(alphaOf(state, 0) < 1e-6);
  state.ages[0] = -1;
  assert.equal(alphaOf(state, 0), 0);
});

test('visibleCount shows a few with reduce motion, and half when turned down', () => {
  assert.equal(visibleCount(100), 100);
  assert.equal(visibleCount(100, { halved: true }), 50);
  assert.equal(visibleCount(101, { halved: true }), 51);
  assert.equal(visibleCount(1, { halved: true }), 1);
  assert.equal(visibleCount(100, { reduceMotion: true }), STATIC_PARTICLES);
  assert.equal(visibleCount(3, { reduceMotion: true }), 3);
});

/** Feeds the monitor frames at a rate for some seconds, and returns the time it fired, or null. */
function run(monitor, start, fps, seconds) {
  const step = 1000 / fps;
  for (let t = 0; t <= seconds * 1000; t += step) if (monitor.sample(start + t)) return start + t;
  return null;
}

test('the frame monitor stays quiet at 60 fps and at 31 fps', () => {
  assert.equal(run(createFrameMonitor(), 0, 60, 30), null);
  assert.equal(run(createFrameMonitor(), 0, 31, 30), null);
});

test('the frame monitor fires after 3 seconds under 30 fps, and only once', () => {
  const monitor = createFrameMonitor();
  const firedAt = run(monitor, 0, 20, 10);
  assert.ok(firedAt >= 3000 && firedAt <= 3600, `fired at ${firedAt}`);
  assert.equal(run(monitor, 20000, 20, 10), null);
});

test('the frame monitor does not fire for a 2.5 second dip, or after a recovery', () => {
  const monitor = createFrameMonitor();
  assert.equal(run(monitor, 0, 15, 2.5), null);
  assert.equal(run(monitor, 2600, 60, 1), null);
  assert.equal(run(monitor, 3700, 15, 2.5), null);
});

test('a long gap, such as a hidden tab, restarts the count', () => {
  const monitor = createFrameMonitor();
  assert.equal(run(monitor, 0, 15, 2.5), null);
  assert.equal(run(monitor, 60000, 15, 2.5), null);
});
