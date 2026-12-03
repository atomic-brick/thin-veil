// Tests for tracking quality: the One Euro filter, the confidence gate, the
// state's size and hold values, and the same gestures at 15, 20 and 30 detections a second.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOneEuro, createLandmarkFilter, smoothingFactor } from '../sdk/hand/core/one-euro.js';
import { MIN_CONFIDENCE, HOLD_MS, createGestures, LOST_MS } from '../sdk/hand/core.js';
import { ASPECT, OPEN, PINCHED, SCREEN, handLandmarks } from './fixtures/hand-make-fixtures.mjs';

const RATES = [15, 20, 30];

function noise(seed, sd) {
  let a = seed;
  const rand = () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
  return () => sd * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}

const stdev = (values) => {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);
};

test('smoothingFactor is 0 to 1 and grows with the cutoff', () => {
  assert.ok(smoothingFactor(1, 0.033) < smoothingFactor(10, 0.033));
  assert.ok(smoothingFactor(1, 0.033) > 0 && smoothingFactor(100, 0.033) < 1);
});

test('One Euro: a still signal with jitter comes out at least twice as steady, at every rate', () => {
  for (const rate of RATES) {
    const jitter = noise(7, 0.004);
    const filter = createOneEuro();
    const raw = [];
    const smooth = [];
    for (let k = 0; k < 150; k++) {
      const value = 0.5 + jitter();
      raw.push(value);
      smooth.push(filter.filter(value, (k * 1000) / rate));
    }
    assert.ok(stdev(smooth.slice(20)) * 2 < stdev(raw.slice(20)), `${rate} Hz: ${stdev(smooth.slice(20))} vs ${stdev(raw.slice(20))}`);
  }
});

test('One Euro: a quick move gets through within 150 ms, at every rate', () => {
  for (const rate of RATES) {
    const filter = createOneEuro();
    let time = 0;
    for (; time < 500; time += 1000 / rate) filter.filter(0.2, time);
    const jumpAt = time;
    let value = 0;
    while (time - jumpAt < 150) {
      value = filter.filter(0.5, time);
      time += 1000 / rate;
    }
    assert.ok(value > 0.45, `${rate} Hz reached ${value}`);
  }
});

test('One Euro: the first sample passes through, and a long gap starts again', () => {
  const filter = createOneEuro();
  assert.equal(filter.filter(0.3, 0), 0.3);
  filter.filter(0.31, 33);
  assert.equal(filter.filter(0.9, 5000), 0.9);
  filter.reset();
  assert.equal(filter.filter(0.1, 5033), 0.1);
});

test('One Euro: a repeated timestamp changes nothing', () => {
  const filter = createOneEuro();
  filter.filter(0.2, 0);
  const first = filter.filter(0.4, 33);
  assert.equal(filter.filter(0.9, 33), first);
});

test('the landmark filter keeps the landmark count and extra fields', () => {
  const filter = createLandmarkFilter();
  const hand = handLandmarks(OPEN).map((p) => ({ ...p, z: 0.01 }));
  const out = filter.smooth(hand, 0);
  assert.equal(out.length, 21);
  assert.ok(out.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)));
  assert.deepEqual(filter.smooth(handLandmarks(OPEN).map((p) => ({ x: p.x, y: p.y })), 33)[0].z, undefined);
});

/** Plays poses at a detection rate: each segment is [milliseconds, pose]. Returns event names with times. */
function play(rate, segments, { jitter = 0, seed = 3, filter = true, extra = () => ({}) } = {}) {
  const gestures = createGestures({ filter });
  const random = noise(seed, jitter);
  const found = [];
  const step = 1000 / rate;
  let time = 0;
  for (const [duration, pose] of segments) {
    for (const end = time + duration; time < end; time += step) {
      const landmarks = pose && handLandmarks(pose, jitter > 0 ? random : undefined);
      for (const event of gestures.update({ time, landmarks, ...SCREEN, aspect: ASPECT, ...extra(time) })) found.push([event.name, Math.round(time)]);
    }
  }
  return { found, names: found.map(([name]) => name), gestures };
}

test('a quick pinch is one tap at 15, 20 and 30 detections a second, with jitter', () => {
  for (const rate of RATES) {
    const { names } = play(rate, [[400, OPEN], [160, PINCHED], [400, OPEN]], { jitter: 0.002 });
    assert.deepEqual(names, ['hand:tapped'], `${rate} Hz`);
  }
});

test('a held pinch is held after about 300 ms and released, at every rate', () => {
  for (const rate of RATES) {
    const { found } = play(rate, [[400, OPEN], [800, PINCHED], [400, OPEN]], { jitter: 0.002 });
    assert.deepEqual(found.map(([name]) => name), ['hand:held', 'hand:released'], `${rate} Hz`);
    const heldAt = found[0][1] - 400;
    assert.ok(heldAt >= HOLD_MS - 70 && heldAt <= HOLD_MS + 200, `${rate} Hz: held ${heldAt} ms after the pinch began`);
  }
});

test('an open hand with jitter triggers nothing, at every rate', () => {
  for (const rate of RATES) {
    assert.deepEqual(play(rate, [[2000, OPEN]], { jitter: 0.004 }).names, [], `${rate} Hz`);
  }
});

test('a pinch is not lost to a few missed frames', () => {
  for (const rate of RATES) {
    const { names } = play(rate, [[400, OPEN], [500, PINCHED], [150, null], [400, PINCHED], [300, OPEN]]);
    assert.deepEqual(names, ['hand:held', 'hand:released'], `${rate} Hz`);
  }
});

test('frames below the confidence limit count as no hand', () => {
  assert.equal(MIN_CONFIDENCE, 0.5);
  const unsure = play(30, [[300, OPEN], [LOST_MS + 100, OPEN]], { extra: (time) => ({ confidence: time < 300 ? 0.9 : 0.3 }) });
  assert.deepEqual(unsure.names, ['hand:lost']);
  const sure = play(30, [[300, OPEN], [LOST_MS + 100, OPEN]], { extra: () => ({ confidence: 0.5 }) });
  assert.deepEqual(sure.names, []);
});

test('one unsure frame in the middle of a hold changes nothing', () => {
  const gestures = createGestures({ filter: true });
  const names = [];
  for (let k = 0; k < 40; k++) {
    const time = k * 33;
    const confidence = k === 20 ? 0.1 : 0.9;
    const events = gestures.update({ time, landmarks: handLandmarks(k < 5 ? OPEN : k < 35 ? PINCHED : OPEN), confidence, ...SCREEN, aspect: ASPECT });
    names.push(...events.map((e) => e.name));
  }
  assert.deepEqual(names, ['hand:held', 'hand:released']);
});

test('without confidence the frame counts as sure', () => {
  const gestures = createGestures();
  gestures.update({ time: 0, landmarks: handLandmarks(OPEN), ...SCREEN, aspect: ASPECT });
  assert.equal(gestures.getState().visible, true);
});

test('the state has the hand size, and it grows as the hand comes closer', () => {
  const gestures = createGestures();
  gestures.update({ time: 0, landmarks: handLandmarks(OPEN), ...SCREEN, aspect: ASPECT });
  const small = gestures.getState().size;
  gestures.update({ time: 33, landmarks: handLandmarks({ ...OPEN, size: OPEN.size * 1.5 }), ...SCREEN, aspect: ASPECT });
  const big = gestures.getState().size;
  assert.ok(Math.abs(small - OPEN.size) < 0.01, `size ${small}`);
  assert.ok(Math.abs(big / small - 1.5) < 0.01, `ratio ${big / small}`);
});

test('the hold value rises from 0 to 1 while a pinch is kept, and falls back to 0 when it opens', () => {
  const gestures = createGestures();
  const hold = (time, pose) => {
    gestures.update({ time, landmarks: handLandmarks(pose), ...SCREEN, aspect: ASPECT });
    return gestures.getState().hold;
  };
  assert.equal(hold(0, OPEN), 0);
  assert.equal(hold(33, PINCHED), 0);
  const half = hold(33 + HOLD_MS / 2, PINCHED);
  assert.ok(half > 0.4 && half < 0.6, `half way: ${half}`);
  assert.equal(hold(33 + HOLD_MS, PINCHED), 1);
  assert.equal(hold(33 + HOLD_MS + 100, PINCHED), 1);
  assert.equal(hold(33 + HOLD_MS + 133, OPEN), 0);
});

test('the state has no size and no hold when the hand is lost', () => {
  const gestures = createGestures();
  gestures.update({ time: 0, landmarks: handLandmarks(PINCHED), ...SCREEN, aspect: ASPECT });
  gestures.update({ time: LOST_MS + 1, landmarks: null, ...SCREEN, aspect: ASPECT });
  const state = gestures.getState();
  assert.equal(state.size, null);
  assert.equal(state.hold, 0);
});
