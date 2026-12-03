// Tests for jerkyMotion (spec study-restyle, 11.2): when she walks in view she moves in sudden
// small snaps, one every 0.3 to 0.8 s, with a slow head tilt. With reduce motion she doesn't
// move in view at all. Time comes in as a parameter, so every walk replays exactly.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  watcherProblems, checkWatcherSettings, createWatcher, watcherFrame, watcherGoTo, watcherEvent,
  snapInterval, snapStep, tiltAt, WALK_SPEED, SNAP_MIN_SECONDS, SNAP_MAX_SECONDS, SNAP_MIN_STEP, SNAP_MAX_STEP, TILT_MAX,
} from '../sdk/addons/watcher/core.js';

const DEG = Math.PI / 180;
const near = (actual, expected, message, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} is not ${expected}`);

const home = [1.4, 0, 1.5];
const goal = [0.4, 0, 0.5];
const parts = [{ shape: 'cylinder', size: [0.5, 1, 0.45], position: [0, 0.5, 0], color: '#6f6f73' }];
const settings = (extra = {}) => checkWatcherSettings({ position: home, parts, ...extra });
const looking = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
const lookingAt = (x, z) => looking(Math.atan2(-x, -z));
const atHer = lookingAt(home[0], home[2]);
const awayFromHer = lookingAt(-home[0], -home[2]);

function walk(state, { from = 0, ms, rotation }) {
  const poses = [];
  for (let now = from; now <= from + ms; now += 16) {
    poses.push({ now, ...watcherFrame(state, { now, player: { x: 0, z: 0 }, rotation }), at: [...state.position] });
  }
  return poses;
}
const distance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

test('the snaps wait 0.3 to 0.8 seconds and go 0.25 to 0.4 metres, from a seeded sequence', () => {
  const waits = [];
  const steps = [];
  for (let count = 0; count < 2000; count++) {
    waits.push(snapInterval(count));
    steps.push(snapStep(count));
  }
  assert.ok(waits.every((wait) => wait >= SNAP_MIN_SECONDS && wait <= SNAP_MAX_SECONDS), 'every wait is 0.3 to 0.8 s');
  assert.ok(steps.every((step) => step >= SNAP_MIN_STEP && step <= SNAP_MAX_STEP), 'every snap is 0.25 to 0.4 m');
  assert.ok(Math.max(...waits) - Math.min(...waits) > 0.4, 'the waits vary');
  assert.ok(Math.max(...steps) - Math.min(...steps) > 0.1, 'and so do the steps');
  assert.equal(snapInterval(7), snapInterval(7), 'the same every time');
  assert.equal([SNAP_MIN_SECONDS, SNAP_MAX_SECONDS, SNAP_MIN_STEP, SNAP_MAX_STEP].join(), '0.3,0.8,0.25,0.4');
});

test('the tilt is a slow swing of at most 10°', () => {
  let biggest = 0;
  let fastest = 0;
  let last = tiltAt(0, 1);
  for (let clock = 0; clock < 30; clock += 0.01) {
    const tilt = tiltAt(clock, 1);
    biggest = Math.max(biggest, Math.abs(tilt));
    fastest = Math.max(fastest, Math.abs(tilt - last) / 0.01);
    last = tilt;
  }
  near(TILT_MAX, 10 * DEG);
  assert.ok(biggest <= TILT_MAX + 1e-9 && biggest > 9.5 * DEG, 'it reaches about 10°');
  assert.ok(fastest < 15 * DEG, `it moves at most ${(fastest / DEG).toFixed(1)}° a second, which is slow`);
  assert.equal(tiltAt(1, 0), 0, 'no tilt when she is not tilting');
});

test('jerkyMotion is a setting that is false by default, and says how to fix a wrong value', () => {
  assert.equal(settings().jerkyMotion, false);
  assert.equal(settings({ jerkyMotion: true }).jerkyMotion, true);
  assert.match(watcherProblems({ position: home, parts, jerkyMotion: 1 }).find((problem) => problem.where === 'jerkyMotion').message, /must be true or false/);
});

test('without jerkyMotion she glides to a place at a steady speed, in view or not', () => {
  for (const rotation of [atHer, awayFromHer]) {
    const state = createWatcher(settings());
    watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, rotation });
    assert.equal(watcherGoTo(state, goal), true);
    const poses = walk(state, { from: 16, ms: 3000, rotation });
    assert.ok(poses.every((pose) => !pose.snapped && pose.tilt === 0), 'no snaps and no tilt');
    near(distance(poses[0].at, home), WALK_SPEED * 0.016, 'a step of the glide', 1e-9);
    near(distance(poses[10].at, poses[9].at), WALK_SPEED * 0.016, 'the same step a moment later', 1e-9);
    assert.deepEqual(state.position, goal, 'she got there');
  }
});

test('with jerkyMotion, in view, she moves in snaps and tilts her head', () => {
  const state = createWatcher(settings({ jerkyMotion: true }));
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, rotation: atHer });
  watcherGoTo(state, goal);
  const poses = walk(state, { from: 16, ms: 12_000, rotation: atHer });
  const snaps = poses.filter((pose) => pose.snapped);
  assert.ok(snaps.length >= 4, `${snaps.length} snaps to cover ${distance(home, goal).toFixed(2)} m`);
  // Between snaps she is still.
  for (let k = 1; k < poses.length; k++) {
    if (!poses[k].snapped) assert.deepEqual(poses[k].at, poses[k - 1].at, `still at ${poses[k].now} ms`);
  }
  // Each snap, except the last, goes 0.25 to 0.4 m; the gaps are 0.3 to 0.8 s, give or take a frame.
  for (let k = 0; k < snaps.length; k++) {
    const before = poses[poses.indexOf(snaps[k]) - 1].at;
    const length = distance(before, snaps[k].at);
    if (k < snaps.length - 1) assert.ok(length >= SNAP_MIN_STEP - 1e-9 && length <= SNAP_MAX_STEP + 1e-9, `snap ${k} went ${length.toFixed(3)} m`);
    if (k > 0) {
      const wait = (snaps[k].now - snaps[k - 1].now) / 1000;
      assert.ok(wait >= SNAP_MIN_SECONDS - 0.001 && wait <= SNAP_MAX_SECONDS + 0.017, `the gap before snap ${k} was ${wait.toFixed(3)} s`);
    }
  }
  assert.deepEqual(state.position, goal, 'and she gets there');
  assert.ok(poses.some((pose) => Math.abs(pose.tilt) > 5 * DEG), 'her head tilts');
  assert.ok(poses.every((pose) => Math.abs(pose.tilt) <= TILT_MAX + 1e-9), 'by at most 10°');
  for (let k = 1; k < poses.length; k++) assert.ok(Math.abs(poses[k].tilt - poses[k - 1].tilt) < 1.5 * DEG, 'slowly: it never jumps');
});

test('the tilt eases away when she stops, and she glides, not snaps, when she is out of view', () => {
  const state = createWatcher(settings({ jerkyMotion: true }));
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, rotation: awayFromHer });
  watcherGoTo(state, goal);
  const unseen = walk(state, { from: 16, ms: 2000, rotation: awayFromHer });
  assert.ok(unseen.every((pose) => !pose.snapped && pose.tilt === 0), 'out of view she just glides');
  assert.deepEqual(state.position, goal);
  // A second walk in view, which ends, and the tilt fades.
  const again = createWatcher(settings({ jerkyMotion: true }));
  watcherFrame(again, { now: 0, player: { x: 0, z: 0 }, rotation: atHer });
  watcherGoTo(again, [home[0] - 0.3, 0, home[2] - 0.3]);
  walk(again, { from: 16, ms: 3000, rotation: atHer });
  const after = walk(again, { from: 3100, ms: 1500, rotation: atHer });
  assert.equal(after.at(-1).tilt, 0, 'no tilt once she has stopped');
});

test('with reduce motion she never moves, snaps or tilts in view, and walks when she is out of view', () => {
  const state = createWatcher(settings({ jerkyMotion: true }), { reduceMotion: true });
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, rotation: atHer });
  watcherGoTo(state, goal);
  const seen = walk(state, { from: 16, ms: 5000, rotation: atHer });
  assert.ok(seen.every((pose) => !pose.snapped && pose.tilt === 0), 'no snaps, no tilt');
  assert.deepEqual(state.position, home, 'and no movement in view');
  walk(state, { from: 5100, ms: 3000, rotation: awayFromHer });
  assert.deepEqual(state.position, goal, 'out of view she gets there');
});

test('with moveWhenUnseen she doesn\'t walk in view even with jerkyMotion, and walks when unseen', () => {
  const state = createWatcher(settings({ jerkyMotion: true, moveWhenUnseen: true }));
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, rotation: atHer });
  watcherGoTo(state, goal);
  walk(state, { from: 16, ms: 4000, rotation: atHer });
  assert.deepEqual(state.position, home);
  walk(state, { from: 4100, ms: 3000, rotation: awayFromHer });
  assert.deepEqual(state.position, goal);
});

test('watcherGoTo only works while she is watching, and takes a real place', () => {
  const state = createWatcher(settings());
  assert.equal(watcherGoTo(state, [1, 'x', 2]), false);
  assert.equal(watcherGoTo(state, [1, 0]), false);
  assert.equal(watcherGoTo(state, [1, 0, 2]), true);
  const ending = createWatcher(settings());
  watcherEvent(ending, 'game:ended', { result: 'timeout' });
  assert.equal(watcherGoTo(ending, goal), false, 'not during the approach');
});

test('scene:loaded puts her walk back too', () => {
  const state = createWatcher(settings({ jerkyMotion: true }));
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, rotation: atHer });
  watcherGoTo(state, goal);
  walk(state, { from: 16, ms: 600, rotation: atHer });
  watcherEvent(state, 'scene:loaded');
  assert.equal(state.walk.goal, null);
  assert.deepEqual(state.position, home);
});
