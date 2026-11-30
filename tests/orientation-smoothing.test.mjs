// Tests for the light smoothing in sdk/orientation/core/smoothing.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSmoothing, smoothRotation, SMOOTHING_MS } from '../sdk/orientation/core/smoothing.js';
import { identity, rotationY, angleBetween } from '../sdk/orientation/core/math.js';

const DEG = Math.PI / 180;

function assertClose(actual, expected, label = 'value', epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label}: expected ${expected}, got ${actual}`);
}

/** Feeds readings of `target` every `interval` ms, after one reading of the identity at time 0. */
function stepResponse(target, interval, until, timeConstant = SMOOTHING_MS) {
  let state = smoothRotation(createSmoothing(timeConstant), identity(), 0);
  for (let k = 1; k * interval <= until + 1e-9; k++) state = smoothRotation(state, target, k * interval);
  return state.rotation;
}

test('the first reading is used directly', () => {
  const q = rotationY(1);
  assert.deepEqual(smoothRotation(createSmoothing(), q, 1234).rotation, q);
});

test('the view closes the gap to a new reading with a 40 ms time constant', () => {
  const target = rotationY(90 * DEG);
  const after40 = stepResponse(target, 40, 40);
  assertClose(angleBetween(after40, target), 90 * DEG * Math.exp(-1), 'left after 40 ms');
  const after200 = stepResponse(target, 20, 200);
  assert.ok(angleBetween(after200, target) < 1 * DEG, 'nearly there after 200 ms');
});

test('30 and 60 readings per second give the same view at the same moment', () => {
  const target = rotationY(60 * DEG);
  const at60 = stepResponse(target, 1000 / 60, 100);
  const at30 = stepResponse(target, 1000 / 30, 100);
  assertClose(angleBetween(at60, at30), 0, 'difference', 1e-6);
  assertClose(angleBetween(at60, target), 60 * DEG * Math.exp(-100 / SMOOTHING_MS), 'left after 100 ms', 1e-6);
});

test('smoothing takes the short way round', () => {
  // -q is the same rotation as q: a 10° turn must not go 350° the other way.
  const q = rotationY(10 * DEG);
  const flipped = { x: -q.x, y: -q.y, z: -q.z, w: -q.w };
  let state = smoothRotation(createSmoothing(), identity(), 0);
  state = smoothRotation(state, flipped, 16);
  assert.ok(angleBetween(state.rotation, identity()) < 10 * DEG);
  assert.ok(angleBetween(state.rotation, q) < 10 * DEG);
});

test('after a gap of over 500 ms, or a time that goes backwards, the new reading is used directly', () => {
  const q = rotationY(1);
  let state = smoothRotation(createSmoothing(), identity(), 0);
  assert.deepEqual(smoothRotation(state, q, 501).rotation, q);
  state = smoothRotation(state, identity(), 1000);
  assert.deepEqual(smoothRotation(state, q, 900).rotation, q);
  // 500 ms exactly still smooths.
  assert.notDeepEqual(smoothRotation(state, q, 1500).rotation, q);
});

test('with the time constant set to 0, each reading is used directly', () => {
  let state = smoothRotation(createSmoothing(0), identity(), 0);
  const q = rotationY(0.5);
  state = smoothRotation(state, q, 16);
  assert.deepEqual(state.rotation, q);
});
