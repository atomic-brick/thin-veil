// Tests for watcher:distance (spec study-restyle, 11.5): how far she is from the player, four
// times a second, while she is in the room.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkWatcherSettings, createWatcher, watcherFrame, watcherEvent, DISTANCE_EVERY_MS } from '../sdk/addons/watcher/core.js';
import { start } from '../sdk/addons/watcher/web.js';

const home = [1.4, 0, 1.5];
const parts = [{ shape: 'cylinder', size: [0.5, 1, 0.45], position: [0, 0.5, 0], color: '#6f6f73' }];
const settings = (extra = {}) => checkWatcherSettings({ position: home, parts, ...extra });
const looking = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

function frames(state, { from = 0, ms, player = { x: 0, z: 0 }, rotation = looking(0) }) {
  const reported = [];
  for (let now = from; now <= from + ms; now += 16) {
    const pose = watcherFrame(state, { now, player, rotation });
    if (pose.distance !== null) reported.push({ now, metres: pose.distance });
  }
  return reported;
}

test('the distance is reported four times a second, in metres, to the centimetre', () => {
  assert.equal(DISTANCE_EVERY_MS, 250);
  const state = createWatcher(settings());
  const reported = frames(state, { ms: 5000 });
  assert.ok(reported.length >= 19 && reported.length <= 21, `${reported.length} reports in 5 seconds`);
  for (let k = 1; k < reported.length; k++) {
    const gap = reported[k].now - reported[k - 1].now;
    assert.ok(gap >= 250 && gap <= 270, `${gap} ms between reports`);
  }
  assert.ok(reported.every(({ metres }) => metres === Math.round(Math.hypot(1.4, 1.5) * 100) / 100), 'she is 2.05 m away');
});

test('the distance follows her and the player', () => {
  const state = createWatcher(settings());
  assert.equal(frames(state, { ms: 600, player: { x: 1.4, z: 0.5 } }).at(-1).metres, 1);
  assert.equal(frames(state, { from: 700, ms: 600, player: { x: 1.4, z: 1.5 } }).at(-1).metres, 0);
  assert.equal(frames(state, { from: 1400, ms: 600, player: { x: -1.6, z: -2.5 } }).at(-1).metres, 5);
});

test('there is no distance while she is hidden or only in the mirror', () => {
  const stages = [{ at: 240, position: 'mirror' }, { at: 180, position: 'corner' }];
  const state = createWatcher(settings({ stages, mirror: { position: [-1.99, 1, 0.55], facing: [1, 0], size: [0.49, 0.74] } }), { totalSeconds: 300 });
  watcherEvent(state, 'calibrated', { now: 0 });
  assert.equal(frames(state, { from: 1000, ms: 2000 }).length, 0, 'hidden');
  assert.equal(frames(state, { from: 61_000, ms: 2000 }).length, 0, 'only in the mirror');
  const room = frames(state, { from: 121_000, ms: 2000 });
  assert.ok(room.length >= 7, 'in the room, it reports again');
  assert.ok(room.every(({ metres }) => metres === 2.05));
});

test('the distance is from where she stands, not from where she floats', () => {
  const state = createWatcher(settings({ bob: { height: 0.4, speed: 1 } }));
  const reported = frames(state, { ms: 3000 });
  assert.ok(reported.every(({ metres }) => metres === 2.05), 'her bob goes up and down, not nearer');
});

test('start tells the app watcher:distance { metres }', async () => {
  const saved = { requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  const callbacks = [];
  globalThis.requestAnimationFrame = (callback) => callbacks.push(callback);
  globalThis.cancelAnimationFrame = () => {};
  try {
    const emitted = [];
    const sdk = {
      events: { on: () => () => {}, emit: (name, detail) => emitted.push({ name, detail }) },
      space: { addActor: async () => ({ setPose() {}, remove() {} }) },
      settings: { reduceMotion: false, calm: false },
      movement: { getPosition: () => ({ x: 1.4, z: 0.5 }) },
    };
    const watcher = await start(sdk, { position: home, parts });
    for (let now = 0; now <= 1100; now += 16) callbacks.shift()(now);
    const distances = emitted.filter(({ name }) => name === 'watcher:distance');
    assert.ok(distances.length >= 3 && distances.length <= 5, `${distances.length} in about a second`);
    assert.deepEqual(distances[0].detail, { metres: 1 });
    assert.equal(emitted.filter(({ name }) => name === 'watcher:stage').length, 0, 'without stages she is in the room from the start, so there is no change to tell');
    watcher.stop();
  } finally {
    Object.assign(globalThis, saved);
  }
});
