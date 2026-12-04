// Tests for moveWhenUnseen (spec study-restyle, 11.1): she moves only while she is out of the
// player's view, more than 50° off the look direction. In view she freezes, facing the player.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  watcherProblems, checkWatcherSettings, createWatcher, watcherFrame, watcherEvent, yawToward,
  forwardOf, groundForward, viewAngle, isInView, VIEW_ANGLE,
} from '../sdk/addons/watcher/core.js';

const DEG = Math.PI / 180;
const near = (actual, expected, message, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} is not ${expected}`);

const home = [1.4, 0, 1.5];
const parts = [{ shape: 'cylinder', size: [0.5, 1, 0.45], position: [0, 0.5, 0], color: '#6f6f73' }];
const settings = (extra = {}) => checkWatcherSettings({ position: home, parts, ...extra });

/** A view looking along a heading (positive turns left, from -Z toward -X), as a quaternion with -Z forward. */
const looking = (yaw, pitch = 0) => {
  const [cy, sy, cp, sp] = [Math.cos(yaw / 2), Math.sin(yaw / 2), Math.cos(pitch / 2), Math.sin(pitch / 2)];
  return { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp };
};
/** The view of a player at the calibration spot who looks toward a point on the floor. */
const lookingAt = (x, z) => looking(Math.atan2(-x, -z));
const atHer = lookingAt(home[0], home[2]);
const awayFromHer = lookingAt(-home[0], -home[2]);

/** Runs frames every 16 ms from `from` for `ms`, each with `rotation(now)` as the view. */
function run(state, { from = 0, ms, rotation }) {
  const poses = [];
  for (let now = from; now <= from + ms; now += 16) {
    poses.push({ now, ...watcherFrame(state, { now, player: { x: 0, z: 0 }, rotation: typeof rotation === 'function' ? rotation(now) : rotation }) });
  }
  return poses;
}

test('the view helpers: the look direction, the angle to a point, and the 50° rule', () => {
  const clean = (list) => list.map((n) => Math.round(n * 1e9) / 1e9 + 0);
  assert.deepEqual(clean(forwardOf(looking(0))), [0, 0, -1], 'identity looks along -z');
  const left = forwardOf(looking(90 * DEG));
  near(left[0], -1, 'a quarter turn left looks along -x');
  near(left[2], 0);
  const up = forwardOf(looking(0, 45 * DEG));
  near(up[1], Math.sin(45 * DEG), 'a positive pitch looks up');
  assert.equal(forwardOf(null), null);
  assert.equal(forwardOf({ x: 0, y: 0, z: 0 }), null);
  assert.deepEqual(clean(groundForward(looking(0, 30 * DEG))), [0, -1], 'along the floor, without the pitch');
  assert.equal(groundForward(looking(0, 89.9 * DEG)), null, 'straight up has no direction along the floor');
  near(viewAngle(looking(0), [0, 1.5, 0], [0, 1.5, -3]), 0, 'a point dead ahead');
  near(viewAngle(looking(0), [0, 1.5, 0], [3, 1.5, 0]), 90 * DEG, 'a point to the side');
  assert.equal(viewAngle(looking(0), [0, 1.5, 0], [0, 1.5, 0]), null, 'the same spot');
  assert.equal(viewAngle(null, [0, 1.5, 0], [0, 1.5, -3]), null);
  assert.equal(VIEW_ANGLE, 50 * DEG);
  assert.equal(isInView(49.9 * DEG), true);
  assert.equal(isInView(50.1 * DEG), false);
  assert.equal(isInView(null), false, 'a view that is unknown counts as out of view');
});

test('moveWhenUnseen is a setting that is false by default, and says how to fix a wrong value', () => {
  assert.equal(settings().moveWhenUnseen, false);
  assert.equal(settings({ moveWhenUnseen: true }).moveWhenUnseen, true);
  const problems = watcherProblems({ position: home, parts, moveWhenUnseen: 'yes' });
  assert.match(problems.find((problem) => problem.where === 'moveWhenUnseen').message, /must be true or false/);
});

test('without moveWhenUnseen she glides to the player whether or not she is seen, as before', () => {
  const state = createWatcher(settings());
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, rotation: atHer });
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  const poses = run(state, { from: 16, ms: 2400, rotation: atHer });
  assert.equal(poses.filter((pose) => pose.approached).length, 1, 'she arrived, in full view');
  near(Math.hypot(state.position[0], state.position[2]), 0.8, 'stopped 0.8 m away', 1e-9);
});

test('with moveWhenUnseen she freezes while the player looks at her, facing them', () => {
  const state = createWatcher(settings({ moveWhenUnseen: true, approach: { seconds: 2 } }));
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, rotation: atHer });
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  const poses = run(state, { from: 16, ms: 5000, rotation: atHer });
  assert.ok(poses.every((pose) => pose.inView), 'she is in view');
  assert.ok(poses.every((pose) => pose.approached === null), 'she never arrives');
  assert.deepEqual(state.position, home, 'she has not moved at all');
  for (const pose of poses) near(pose.yaw, yawToward(home, { x: 0, z: 0 }), 'facing the player, at once');
});

test('and she moves again, from where she stopped, only while the player looks away', () => {
  const state = createWatcher(settings({ moveWhenUnseen: true, approach: { seconds: 2 } }));
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, rotation: awayFromHer });
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  // Out of view for 1 second: half the glide.
  const first = run(state, { from: 16, ms: 1000, rotation: awayFromHer });
  assert.ok(first.every((pose) => !pose.inView), 'out of view');
  const half = [...state.position];
  assert.notDeepEqual(half, home, 'she moved');
  // In view for 3 seconds: she holds still.
  const held = run(state, { from: 1100, ms: 3000, rotation: atHer });
  assert.ok(held.every((pose) => pose.approached === null));
  assert.deepEqual(state.position, half, 'she stood still while looked at');
  // Out of view again: the other half takes about another second, and she arrives once.
  const rest = run(state, { from: 4200, ms: 1600, rotation: awayFromHer });
  const arrived = rest.filter((pose) => pose.approached);
  assert.equal(arrived.length, 1);
  assert.ok(arrived[0].now - 4200 > 700 && arrived[0].now - 4200 < 1300, `she arrived ${arrived[0].now - 4200} ms after the player looked away`);
  near(Math.hypot(state.position[0], state.position[2]), 0.8, 'stopped 0.8 m from the player', 1e-9);
});

test('a player who turns just past 50° lets her move, and just inside keeps her still', () => {
  const state = createWatcher(settings({ moveWhenUnseen: true, approach: { seconds: 2 } }));
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, rotation: atHer });
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  // The chest is a little below the eyes, so turn the view by an angle, and measure what the watcher measures.
  const off = (degrees) => looking(Math.atan2(-home[0], -home[2]) + degrees * DEG);
  const angleOf = (rotation) => viewAngle(rotation, [0, 1.5, 0], [home[0], 1.2, home[2]]);
  assert.ok(angleOf(off(45)) < VIEW_ANGLE && angleOf(off(60)) > VIEW_ANGLE, 'the test views are on each side of the rule');
  run(state, { from: 16, ms: 1000, rotation: off(40) });
  assert.deepEqual(state.position, home, 'still, at about 40° off');
  run(state, { from: 1100, ms: 1000, rotation: off(70) });
  assert.notDeepEqual(state.position, home, 'moving, at about 70° off');
});

test('with no view known she counts as out of view, so she moves', () => {
  const state = createWatcher(settings({ moveWhenUnseen: true, approach: { seconds: 2 } }));
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 } });
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  const poses = run(state, { from: 16, ms: 2400, rotation: null });
  assert.equal(poses.filter((pose) => pose.approached).length, 1);
  assert.ok(poses.every((pose) => pose.inView === false));
});

test('a gaze given as an angle works like a view', () => {
  const state = createWatcher(settings({ moveWhenUnseen: true, approach: { seconds: 2 } }));
  watcherFrame(state, { now: 0, player: { x: 0, z: 0 }, gaze: 0 });
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  for (let now = 16; now <= 2000; now += 16) watcherFrame(state, { now, player: { x: 0, z: 0 }, gaze: 10 * DEG });
  assert.deepEqual(state.position, home);
  for (let now = 2016; now <= 4400; now += 16) watcherFrame(state, { now, player: { x: 0, z: 0 }, gaze: 120 * DEG });
  assert.notDeepEqual(state.position, home);
});

test('the flicker uses the same view', () => {
  const state = createWatcher(settings({ flickerWhenSeen: true, opacity: 0.5 }));
  const poses = run(state, { ms: 6000, rotation: atHer });
  assert.ok(Math.min(...poses.slice(100).map((pose) => pose.opacity)) < 0.45, 'it flickers while she is looked at');
  const away = createWatcher(settings({ flickerWhenSeen: true, opacity: 0.5 }));
  assert.ok(run(away, { ms: 6000, rotation: awayFromHer }).every((pose) => pose.opacity === 0.5), 'and not when she is not');
});
