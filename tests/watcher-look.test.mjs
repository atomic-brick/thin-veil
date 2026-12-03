// Tests for the watcher's look: opacity, the glow, the bob and the flicker when
// seen (spec study-restyle, 3). Time comes in as a parameter, so they replay exactly.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  watcherProblems, checkWatcherSettings, createWatcher, watcherFrame, watcherEvent,
  figureHeight, glowShells, gazeAngle, flickerLevel, SEEN_ANGLE, FLICKER_LOW, FLICKER_SPEED, MAX_BOB_HEIGHT,
} from '../sdk/addons/watcher/core.js';

const DEG = Math.PI / 180;
const near = (actual, expected, message, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} is not ${expected}`);

const ghost = (extra = {}) => ({
  position: [1.4, 0, 1.5],
  parts: [
    { shape: 'cylinder', size: [0.56, 0.95, 0.5], position: [0, 0.475, 0], color: '#6d6d72' },
    { shape: 'sphere', size: [0.2, 0.25, 0.21], position: [0, 1.65, 0.01], color: '#ece8e1' },
  ],
  ...extra,
});

/** The player looks along a heading (yaw, positive turns left) and pitch (positive looks up), as a quaternion with -Z forward. */
function looking(yaw, pitch = 0) {
  const [cy, sy, cp, sp] = [Math.cos(yaw / 2), Math.sin(yaw / 2), Math.cos(pitch / 2), Math.sin(pitch / 2)];
  // yaw about +y, then pitch about +x
  return { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp };
}

/** Runs frames every 16 ms for `ms` and returns every pose. */
function run(state, { ms, gaze = null, from = 0 }) {
  const poses = [];
  for (let now = from; now <= from + ms; now += 16) poses.push({ now, ...watcherFrame(state, { now, gaze }) });
  return poses;
}

test('the new settings pass, get their defaults, and leave older settings as they were', () => {
  const settings = ghost({ opacity: 0.5, glow: { color: '#6f8fd6' }, bob: { height: 0.08 }, flickerWhenSeen: true });
  assert.deepEqual(watcherProblems(settings), []);
  const checked = checkWatcherSettings(settings);
  assert.equal(checked.opacity, 0.5);
  assert.deepEqual(checked.glow, { color: '#6f8fd6', size: 1 });
  assert.deepEqual(checked.bob, { height: 0.08, speed: 0.2 });
  assert.equal(checked.flickerWhenSeen, true);
  const plain = checkWatcherSettings(ghost());
  assert.deepEqual([plain.opacity, plain.glow, plain.bob, plain.flickerWhenSeen], [1, null, null, false]);
});

test('every new setting problem names the field and says how to fix it', () => {
  const at = (settings, where) => watcherProblems(settings).filter((p) => p.where === where).map((p) => p.message);
  assert.match(at(ghost({ opacity: 0 }), 'opacity')[0], /above 0 and at most 1/);
  assert.match(at(ghost({ opacity: 2 }), 'opacity')[0], /such as 0\.5/);
  assert.match(at(ghost({ glow: { size: 1 } }), 'glow.color')[0], /the halo's color/);
  assert.match(at(ghost({ glow: { color: 'blue' } }), 'glow.color')[0], /'#6f8fd6'/);
  assert.match(at(ghost({ glow: { color: '#fff', size: 9 } }), 'glow.size')[0], /up to 5/);
  assert.match(at(ghost({ glow: { colour: '#fff', color: '#fff' } }), 'glow.colour')[0], /Did you mean "color"\?/);
  assert.match(at({ position: [0, 0, 0], model: 'assets/ghost.glb', glow: { color: '#fff' } }, 'glow')[0], /works with parts/);
  assert.match(at(ghost({ bob: {} }), 'bob.height')[0], /is needed/);
  assert.match(at(ghost({ bob: { height: 2 } }), 'bob.height')[0], new RegExp(`up to ${MAX_BOB_HEIGHT}`));
  assert.match(at(ghost({ bob: { height: 0.1, speed: 5 } }), 'bob.speed')[0], /stays slow/);
  assert.match(at(ghost({ flickerWhenSeen: 'yes' }), 'flickerWhenSeen')[0], /true or false/);
});

test('opacity scales the pose, and the approach fade still reaches 0 and 1', () => {
  const state = createWatcher(checkWatcherSettings(ghost({ opacity: 0.5 })));
  assert.equal(run(state, { ms: 200 }).at(-1).opacity, 0.5);
  const reduced = createWatcher(checkWatcherSettings(ghost({ opacity: 0.5 })), { reduceMotion: true });
  watcherEvent(reduced, 'game:ended', { result: 'timeout' });
  const poses = run(reduced, { ms: 2100 });
  assert.ok(poses.some((pose) => pose.opacity < 0.01), 'it fades out');
  assert.equal(poses.at(-1).opacity, 0.5, 'and back to her own opacity');
});

test('the bob rises and falls slowly by the height, and stays above the floor offset', () => {
  const state = createWatcher(checkWatcherSettings(ghost({ bob: { height: 0.08, speed: 0.25 } })));
  const poses = run(state, { ms: 8000 });
  const ys = poses.map((pose) => pose.position[1]);
  near(Math.max(...ys), 0.04, 'up by half the height', 1e-3);
  near(Math.min(...ys), -0.04, 'down by half the height', 1e-3);
  for (let k = 1; k < ys.length; k++) assert.ok(Math.abs(ys[k] - ys[k - 1]) < 0.002, 'never a jump');
  assert.deepEqual([poses[5].position[0], poses[5].position[2]], [1.4, 1.5], 'only height changes');
});

test('reduce motion turns the bob and the flicker off, and calm mode turns the flicker off', () => {
  const settings = checkWatcherSettings(ghost({ opacity: 0.5, bob: { height: 0.1 }, flickerWhenSeen: true }));
  const reduced = run(createWatcher(settings, { reduceMotion: true }), { ms: 6000, gaze: 0 });
  assert.ok(reduced.every((pose) => pose.position[1] === 0 && pose.opacity === 0.5));
  const calm = run(createWatcher(settings, { calm: true }), { ms: 6000, gaze: 0 });
  assert.ok(calm.every((pose) => pose.opacity === 0.5), 'calm: steady');
  assert.ok(calm.some((pose) => pose.position[1] !== 0), 'calm keeps the gentle float');
  const state = createWatcher(settings);
  run(state, { ms: 1000, gaze: 0 });
  watcherEvent(state, 'reduceMotion', true);
  const after = run(state, { from: 1100, ms: 3000, gaze: 0 });
  assert.ok(after.every((pose) => pose.position[1] === 0 && pose.opacity === 0.5), 'turned on during play');
});

test('she flickers only while looked at, between FLICKER_LOW and her opacity, with no flashes', () => {
  const settings = checkWatcherSettings(ghost({ opacity: 0.5, flickerWhenSeen: true }));
  const away = run(createWatcher(settings), { ms: 4000, gaze: 90 * DEG });
  assert.ok(away.every((pose) => pose.opacity === 0.5), 'not looked at: steady');
  const unknown = run(createWatcher(settings), { ms: 4000, gaze: null });
  assert.ok(unknown.every((pose) => pose.opacity === 0.5), 'no view known: steady');

  const poses = run(createWatcher(settings), { ms: 10_000, gaze: 5 * DEG });
  const late = poses.filter((pose) => pose.now > 1000);
  const lowest = Math.min(...late.map((pose) => pose.opacity));
  assert.ok(lowest < 0.45 * 0.9 && lowest >= 0.5 * FLICKER_LOW - 1e-9, `lowest ${lowest}`);
  assert.ok(Math.max(...late.map((pose) => pose.opacity)) <= 0.5 + 1e-9);
  // Her opacity moves smoothly, so no frame jumps by more than a small step.
  for (let k = 1; k < poses.length; k++) assert.ok(Math.abs(poses[k].opacity - poses[k - 1].opacity) < 0.05, `jump at ${poses[k].now}`);
  // Direction reversals (up to down) per second stay under 3, so nothing flashes more than 3 times a second.
  let turns = 0;
  for (let k = 2; k < late.length; k++) {
    const before = late[k - 1].opacity - late[k - 2].opacity;
    const now = late[k].opacity - late[k - 1].opacity;
    if (before * now < 0) turns += 1;
  }
  const seconds = (late.at(-1).now - late[0].now) / 1000;
  assert.ok(turns / seconds <= 3 + 1e-9, `${(turns / seconds).toFixed(2)} direction changes a second`);
});

test('the flicker eases in and out when she is looked at and when the player looks away', () => {
  const state = createWatcher(checkWatcherSettings(ghost({ flickerWhenSeen: true })));
  run(state, { ms: 500, gaze: 90 * DEG });
  assert.equal(state.seen, 0);
  run(state, { from: 600, ms: 100, gaze: 0 });
  assert.ok(state.seen > 0 && state.seen < 1, 'part of the way after 100 ms');
  run(state, { from: 800, ms: 1500, gaze: 0 });
  assert.equal(state.seen, 1);
  run(state, { from: 3000, ms: 1500, gaze: 90 * DEG });
  assert.equal(state.seen, 0);
});

test('flickerLevel is smooth noise, always between FLICKER_LOW and 1, that replays exactly', () => {
  const levels = [];
  for (let t = 0; t < 30; t += 0.01) levels.push(flickerLevel(t));
  assert.ok(levels.every((level) => level >= FLICKER_LOW - 1e-12 && level <= 1 + 1e-12));
  assert.ok(Math.max(...levels) - Math.min(...levels) > 0.3, 'it does vary');
  for (let k = 1; k < levels.length; k++) assert.ok(Math.abs(levels[k] - levels[k - 1]) < 0.03, 'smooth');
  assert.equal(flickerLevel(12.34), flickerLevel(12.34));
  assert.ok(FLICKER_SPEED < 3, 'under 3 new levels a second');
});

test('gazeAngle: 0 straight at her, larger as the player looks away, null when unknown', () => {
  const position = [0, 0, -3];
  const chest = Math.atan2(1.2 - 1.5, 3);
  near(gazeAngle(looking(0, chest), { x: 0, z: 0 }, position), 0, 'looking right at her chest', 1e-9);
  near(gazeAngle(looking(0, 0), { x: 0, z: 0 }, position), Math.abs(chest), 'level, a little above her chest', 1e-9);
  near(gazeAngle(looking(30 * DEG, chest), { x: 0, z: 0 }, position), Math.acos(Math.cos(30 * DEG) * Math.cos(chest) ** 2 + Math.sin(chest) ** 2), 'turned 30° left', 1e-9);
  assert.ok(gazeAngle(looking(180 * DEG), { x: 0, z: 0 }, position) > 170 * DEG, 'looking away from her');
  assert.ok(gazeAngle(looking(0, chest), { x: 0, z: 0 }, position) < SEEN_ANGLE);
  assert.ok(gazeAngle(looking(20 * DEG, chest), { x: 0, z: 0 }, position) > SEEN_ANGLE);
  assert.equal(gazeAngle(null, null, position), null);
  assert.equal(gazeAngle({ x: 0, y: 0, z: 0 }, null, position), null);
  near(gazeAngle(looking(0, chest), null, position), 0, 'no player position: the calibration spot', 1e-9);
});

test('the glow is three nested translucent ellipsoids around the figure, the outer ones dimmer', () => {
  const settings = checkWatcherSettings(ghost({ glow: { color: '#6f8fd6', size: 1.2 } }));
  near(figureHeight(settings), 1.775, 'the top of her head', 1e-9);
  const shells = glowShells(settings.glow, figureHeight(settings));
  assert.equal(shells.length, 3);
  assert.ok(shells.every((shell) => shell.shape === 'sphere' && shell.position[0] === 0 && shell.position[2] === 0));
  near(shells[0].size[0], 1.2, 'the outer one is the glow width');
  assert.ok(shells[0].size[0] > shells[1].size[0] && shells[1].size[0] > shells[2].size[0]);
  assert.ok(shells[0].size[1] > 1.775, 'taller than her');
  const brightness = (shell) => parseInt(shell.color.slice(5, 7), 16);
  assert.ok(brightness(shells[0]) < brightness(shells[1]) && brightness(shells[1]) < brightness(shells[2]), 'dimmer outside');
  assert.ok(shells.every((shell) => /^#[0-9a-f]{6}$/.test(shell.color)));
  // The halo is valid part data for the actor.
  const withHalo = { ...ghost(), parts: [...shells, ...ghost().parts] };
  assert.deepEqual(watcherProblems(withHalo), []);
  assert.equal(figureHeight({ parts: null }), 1.7, 'a model counts as 1.7 m');
});

test('without the new settings, the pose is what it always was', () => {
  const state = createWatcher(checkWatcherSettings(ghost()));
  const pose = run(state, { ms: 500, gaze: 0 }).at(-1);
  assert.deepEqual(pose.position, [1.4, 0, 1.5]);
  assert.equal(pose.opacity, 1);
});
