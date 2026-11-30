// Tests for the compass drift helper in sdk/calibration/core.js, with synthetic drift.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDrift, driftReading, COMPASS_MAX_RATE } from '../sdk/calibration/core.js';

const DEG = Math.PI / 180;

function assertClose(actual, expected, label = 'value', epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label}: expected ${expected}, got ${actual}`);
}

/**
 * Replays a player standing still for `seconds`, with readings every 250 ms.
 * The compass reads `bias` plus `disturbance(t)`, and the gyroscope's heading
 * reads `start` plus `drift(t)`. Returns the correction after each reading.
 */
function replay({ seconds, drift = () => 0, disturbance = () => 0, bias = 1.2, start = -0.4 }) {
  let state = createDrift();
  const corrections = [];
  for (let time = 0; time <= seconds * 1000; time += 250) {
    const t = time / 1000;
    state = driftReading(state, { compass: bias + disturbance(t), sensor: start + drift(t) }, time);
    corrections.push(state.correction);
  }
  return corrections;
}

test('without drift, the correction stays at 0', () => {
  const corrections = replay({ seconds: 30 });
  assert.ok(corrections.every((value) => Math.abs(value) < 1e-12));
});

test('slow gyroscope drift is undone', () => {
  // The gyroscope's heading wanders left by 10° over a minute, slower than 1° per second.
  const corrections = replay({ seconds: 60, drift: (t) => (10 * DEG * t) / 60 });
  assertClose(corrections.at(-1), -10 * DEG, 'correction after a minute', 0.3 * DEG);
});

test('the correction moves by at most 1° per second', () => {
  // A sudden 10° difference: the view turns back over about 10 s, never in a jump.
  const corrections = replay({ seconds: 15, drift: (t) => (t > 0 ? 10 * DEG : 0) });
  for (let k = 1; k < corrections.length; k++) {
    assert.ok(Math.abs(corrections[k] - corrections[k - 1]) <= COMPASS_MAX_RATE * 250 + 1e-12, `step ${k}`);
  }
  assertClose(corrections[8], -2 * DEG, 'after 2 s', 1e-9);
  assertClose(corrections.at(-1), -10 * DEG, 'after 15 s', 1e-9);
});

test('a compass reading more than 20° off, as near a speaker, is ignored', () => {
  // Between 5 s and 10 s, a magnet pulls the compass 40° away.
  const corrections = replay({ seconds: 15, disturbance: (t) => (t >= 5 && t < 10 ? 40 * DEG : 0) });
  assert.ok(corrections.every((value) => Math.abs(value) < 1e-12));
});

test('a long gap between readings doesn\'t allow a big step', () => {
  let state = createDrift();
  state = driftReading(state, { compass: 0, sensor: 0 }, 0);
  state = driftReading(state, { compass: 0, sensor: -15 * DEG }, 60_000);
  assertClose(state.correction, 1 * DEG, 'one second worth at most');
});

test('starting again clears the correction', () => {
  const corrections = replay({ seconds: 20, drift: (t) => (5 * DEG * t) / 20 });
  assert.ok(Math.abs(corrections.at(-1)) > 1 * DEG);
  assert.deepEqual(createDrift(), { offset: null, correction: 0, time: null });
});

test('headings that wrap around ±180° don\'t look like drift', () => {
  let state = createDrift();
  state = driftReading(state, { compass: 179 * DEG, sensor: -179 * DEG }, 0);
  state = driftReading(state, { compass: -179 * DEG, sensor: -177 * DEG }, 250);
  assertClose(state.correction, 0, 'correction');
});
