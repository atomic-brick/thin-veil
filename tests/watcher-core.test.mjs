// Tests for the watcher addon's logic: the settings check, turning toward the
// player, the approach, calm mode and reduce motion.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  watcherProblems, checkWatcherSettings, wrapAngle, yawToward, turnToward, smoothstep, planApproach, approachPose,
  createWatcher, watcherFrame, watcherEvent, MAX_TURN_RATE, STOP_DISTANCE, MAX_FRAME_MS,
} from '../sdk/addons/watcher/core.js';

const near = (actual, expected, message, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} is not ${expected}`);
const DEG = Math.PI / 180;

/** A pale woman in a grey dress, made of shapes. */
const woman = () => ({
  position: [1.5, 0, -2.5],
  parts: [
    { shape: 'cylinder', size: [0.5, 1, 0.45], position: [0, 0.5, 0], color: '#6f6f73' },
    { shape: 'box', size: [0.34, 0.45, 0.22], position: [0, 1.22, 0], color: '#7a7a7f' },
    { shape: 'sphere', size: [0.2, 0.24, 0.21], position: [0, 1.6, 0], color: '#e9e4dc' },
  ],
  turnToPlayer: true,
});

/** Runs frames every 16 ms for `ms`, and returns every pose. */
function run(state, { from = 0, ms, player = { x: 0, z: 0 } }) {
  const poses = [];
  for (let now = from; now <= from + ms; now += 16) poses.push({ now, ...watcherFrame(state, { now, player: typeof player === 'function' ? player(now) : player }) });
  return poses;
}

test('valid settings pass and get their defaults', () => {
  assert.deepEqual(watcherProblems(woman()), []);
  const checked = checkWatcherSettings(woman());
  assert.deepEqual(checked.approach, { seconds: 2 });
  assert.equal(checked.turnToPlayer, true);
  assert.equal(checked.model, null);
  const model = checkWatcherSettings({ position: [0, 0, -2], model: 'assets/ghost.glb', approach: false });
  assert.deepEqual([model.parts, model.model, model.approach, model.turnToPlayer], [null, 'assets/ghost.glb', null, false]);
  assert.deepEqual(checkWatcherSettings({ ...woman(), approach: { seconds: 5 } }).approach, { seconds: 5 });
});

test('every settings problem names the field and says how to fix it', () => {
  const at = (settings, where) => watcherProblems(settings).filter((p) => p.where === where).map((p) => p.message);
  assert.match(at({ ...woman(), postion: [0, 0, 0] }, 'postion')[0], /Did you mean "position"\?/);
  assert.match(at({ ...woman(), position: [1, 0] }, 'position')[0], /is needed: \[x, y, z\]/);
  assert.match(at({ ...woman(), model: 'assets/ghost.glb' }, 'model')[0], /and so is parts/);
  assert.match(at({ position: [0, 0, 0] }, 'parts')[0], /is needed, or a model/);
  assert.match(at({ ...woman(), parts: [] }, 'parts')[0], /at least one shape/);
  const bad = woman();
  bad.parts[0].shape = 'cone';
  bad.parts[1].size = [0.3, 0, 0.2];
  bad.parts[2].color = 'grey';
  bad.parts.push({ shape: 'plane', size: [0.3, 0.4, 0.1], position: [0, 1, 0.2], rotation: 'tilted', colour: '#fff' });
  assert.match(at(bad, 'parts[0].shape')[0], /"cone" isn't a shape\. Shapes are box, cylinder, sphere and plane/);
  assert.match(at(bad, 'parts[1].size')[0], /A flat shape is a plane/);
  assert.match(at(bad, 'parts[2].color')[0], /must be a color/);
  assert.match(at(bad, 'parts[3].size')[0], /exactly one 0/);
  assert.match(at(bad, 'parts[3].rotation')[0], /in degrees/);
  assert.match(at(bad, 'parts[3].colour')[0], /Did you mean "color"\?/);
  assert.match(at({ position: [0, 0, 0], model: 'models/Ghost.glb' }, 'model')[0], /assets\/ folder/);
  assert.match(at({ ...woman(), turnToPlayer: 'yes' }, 'turnToPlayer')[0], /true or false/);
  assert.match(at({ ...woman(), approach: true }, 'approach')[0], /\{ seconds: 2 \}, or false/);
  assert.match(at({ ...woman(), approach: { seconds: 0 } }, 'approach.seconds')[0], /above 0/);
  assert.match(watcherProblems(null)[0].message, /must be an object/);
  assert.throws(() => checkWatcherSettings({ position: [0, 0], parts: [] }), /Watcher addon: the settings in scene\.js \(addons\.watcher\) have 2 problems:\n- position: .*\n- parts: /);
});

test('yaw 0 faces +z, and turning takes the shorter way round', () => {
  near(yawToward([0, 0, 0], { x: 0, z: 1 }), 0);
  near(yawToward([0, 0, 0], { x: 1, z: 0 }), Math.PI / 2);
  near(yawToward([0, 0, -2], { x: 0, z: 0 }), 0, 'from behind, facing the calibration spot');
  assert.equal(yawToward([1, 0, 1], { x: 1, z: 1 }), null);
  near(wrapAngle(3 * Math.PI), Math.PI);
  near(wrapAngle(-Math.PI), Math.PI);
  near(turnToward(170 * DEG, -170 * DEG, 1, Math.PI), -170 * DEG, 'across ±180°, the short way');
  near(turnToward(170 * DEG, -170 * DEG, 0.01), wrapAngle(170 * DEG + MAX_TURN_RATE * 0.01));
  near(turnToward(0, 10 * DEG, 1), 10 * DEG, 'no overshoot');
  near(turnToward(0, -90 * DEG, 1), -30 * DEG, '30° in a second');
});

test('turnToPlayer turns at most 30° per second, and only when it\'s on', () => {
  const state = createWatcher(checkWatcherSettings(woman()));
  near(state.yaw, yawToward([1.5, 0, -2.5], { x: 0, z: 0 }), 'starts facing the calibration spot');
  const poses = run(state, { ms: 2000, player: { x: 3, z: 0 } });
  for (let k = 1; k < poses.length; k++) {
    const turned = Math.abs(wrapAngle(poses[k].yaw - poses[k - 1].yaw));
    assert.ok(turned <= MAX_TURN_RATE * 0.016 + 1e-9, `turned ${turned / DEG}° in 16 ms`);
  }
  assert.ok(Math.abs(wrapAngle(poses.at(-1).yaw - poses[0].yaw)) > 50 * DEG, 'it did turn');

  const still = createWatcher(checkWatcherSettings({ ...woman(), turnToPlayer: false }));
  const start = still.yaw;
  run(still, { ms: 1000, player: { x: -3, z: 0 } });
  assert.equal(still.yaw, start);
});

test('a long frame counts as 0.1 s, so the watcher never jumps', () => {
  const state = createWatcher(checkWatcherSettings(woman()));
  watcherFrame(state, { now: 0, player: { x: -3, z: 0 } });
  const before = state.yaw;
  watcherFrame(state, { now: 10_000, player: { x: -3, z: 0 } });
  near(Math.abs(wrapAngle(state.yaw - before)), MAX_TURN_RATE * (MAX_FRAME_MS / 1000));
});

test('the approach plan stops 0.8 m from the player, on the line between them', () => {
  const plan = planApproach([3, 0, -4], { x: 0, z: 0 }, 2);
  near(Math.hypot(plan.to[0], plan.to[2]), STOP_DISTANCE);
  near(plan.to[0] / plan.to[2], 3 / -4, 'on the line');
  near(plan.faceYaw, yawToward(plan.to, { x: 0, z: 0 }));
  assert.equal(plan.durationMs, 2000);
  const close = planApproach([0.3, 0, -0.4], { x: 0, z: 0 }, 2);
  assert.deepEqual(close.to, [0.3, 0, -0.4], 'already within 0.8 m: it stays');
});

test('the glide starts and stops with speed 0, and takes the given seconds', () => {
  const plan = planApproach([3, 0, -4], { x: 0, z: 0 }, 2);
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const total = distance(plan.from, plan.to);
  const at = (ms) => approachPose(plan, ms, false).position;
  assert.ok(distance(at(0), at(20)) < total * 0.001, 'barely moves in the first 20 ms');
  assert.ok(distance(at(1980), at(2000)) < total * 0.001, 'barely moves in the last 20 ms');
  near(distance(at(1000), plan.from), total / 2, 'halfway at half time', 1e-9);
  assert.deepEqual(at(2000), plan.to);
  assert.equal(approachPose(plan, 1999, false).done, false);
  assert.equal(approachPose(plan, 2000, false).done, true);
  near(smoothstep(0.5), 0.5);
  assert.equal(smoothstep(-1), 0);
  assert.equal(smoothstep(2), 1);
});

test('with reduce motion, the approach is a fade, and the watcher never moves while visible', () => {
  const plan = planApproach([3, 0, -4], { x: 0, z: 0 }, 3);
  let last = null;
  for (let ms = 0; ms <= 3000; ms += 10) {
    const pose = approachPose(plan, ms, true);
    const where = pose.atStop ? plan.to : plan.from;
    assert.deepEqual(pose.position, where, `${ms} ms`);
    if (last && last.atStop !== pose.atStop) assert.ok(last.opacity < 0.01 && pose.opacity < 0.01, 'it moves only when unseen');
    last = pose;
  }
  near(approachPose(plan, 0, true).opacity, 1);
  near(approachPose(plan, 1000, true).opacity, 0);
  near(approachPose(plan, 3000, true).opacity, 1);
});

test('time running out makes the watcher glide to the player and say so once', () => {
  const state = createWatcher(checkWatcherSettings(woman()));
  run(state, { ms: 100 });
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  const poses = run(state, { from: 200, ms: 2300 });
  const approached = poses.filter((pose) => pose.approached);
  assert.equal(approached.length, 1);
  assert.deepEqual(approached[0].approached, { arrived: true });
  assert.ok(approached[0].now >= 2200 && approached[0].now <= 2250, `arrived at ${approached[0].now} ms`);
  near(Math.hypot(poses.at(-1).position[0], poses.at(-1).position[2]), STOP_DISTANCE, 'stops 0.8 m away', 1e-9);
  for (let k = 1; k < poses.length; k++) {
    assert.ok(Math.abs(wrapAngle(poses[k].yaw - poses[k - 1].yaw)) <= MAX_TURN_RATE * 0.016 + 1e-9, 'turns no faster than 30° per second on the way');
    assert.equal(poses[k].opacity, 1);
  }
  const at = [...state.position];
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  assert.equal(run(state, { from: 3000, ms: 3000 }).filter((pose) => pose.approached).length, 0, 'a second timeout does nothing');
  assert.deepEqual(state.position, at);
});

test('other results, no approach and calm mode don\'t approach', () => {
  for (const [settings, modes, detail] of [
    [woman(), {}, { result: 'win' }],
    [woman(), {}, { result: 'lose' }],
    [{ ...woman(), approach: false }, {}, { result: 'timeout' }],
    [woman(), { calm: true }, { result: 'timeout' }],
  ]) {
    const state = createWatcher(checkWatcherSettings(settings), modes);
    watcherEvent(state, 'game:ended', detail);
    const poses = run(state, { ms: 3000 });
    assert.ok(poses.every((pose) => pose.approached === null), JSON.stringify(detail));
    assert.deepEqual(state.position, [1.5, 0, -2.5]);
  }
});

test('calm mode and reduce motion stop the turning', () => {
  for (const modes of [{ calm: true }, { reduceMotion: true }]) {
    const state = createWatcher(checkWatcherSettings(woman()), modes);
    const start = state.yaw;
    run(state, { ms: 1000, player: { x: -3, z: 0 } });
    assert.equal(state.yaw, start, JSON.stringify(modes));
  }
  const state = createWatcher(checkWatcherSettings(woman()));
  watcherEvent(state, 'calm', true);
  const start = state.yaw;
  run(state, { ms: 1000, player: { x: -3, z: 0 } });
  assert.equal(state.yaw, start, 'calm turned on during play');
  watcherEvent(state, 'calm', false);
  run(state, { from: 2000, ms: 500, player: { x: -3, z: 0 } });
  assert.notEqual(state.yaw, start, 'and off again');
});

test('calm mode turning on during the approach stops it where it is', () => {
  const state = createWatcher(checkWatcherSettings(woman()));
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  run(state, { ms: 1000 });
  const midway = [...state.position];
  assert.deepEqual(watcherEvent(state, 'calm', true), { approached: { arrived: false } });
  const poses = run(state, { from: 1100, ms: 2000 });
  assert.ok(poses.every((pose) => pose.approached === null));
  assert.deepEqual(state.position, midway);
});

test('reduce motion when time runs out fades the watcher out and in near the player', () => {
  const state = createWatcher(checkWatcherSettings(woman()), { reduceMotion: true });
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  const poses = run(state, { ms: 2100 });
  const home = [1.5, 0, -2.5];
  const stop = planApproach(home, { x: 0, z: 0 }, 2).to;
  for (const pose of poses) {
    const atHome = pose.position.every((v, k) => v === home[k]);
    const atStop = pose.position.every((v, k) => Math.abs(v - stop[k]) < 1e-12);
    assert.ok(atHome || atStop, 'never between the two');
  }
  assert.equal(poses.filter((pose) => pose.approached).length, 1);
  assert.equal(state.opacity, 1);
  near(state.yaw, yawToward(stop, { x: 0, z: 0 }), 'facing the player');
});

test('scene:loaded puts the watcher back in its place, fully visible', () => {
  const state = createWatcher(checkWatcherSettings(woman()), { reduceMotion: true });
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  run(state, { ms: 800 });
  assert.ok(state.opacity < 1);
  watcherEvent(state, 'scene:loaded');
  assert.deepEqual(state.position, [1.5, 0, -2.5]);
  assert.equal(state.opacity, 1);
  assert.equal(state.phase, 'watching');
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  assert.equal(state.phase, 'approaching', 'and it can approach again');
  assert.throws(() => watcherEvent(state, 'game:started'), /Use game:ended, scene:loaded, calibrated, calm or reduceMotion/);
});
