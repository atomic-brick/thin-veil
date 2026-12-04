// Tests for the mirror (spec study-restyle, 11.4): her reflection is a second figure placed at the
// image of her across the mirror's plane, seen only while the line from the player's eyes to it
// crosses the glass. It can show her even when she is not in the room. No real reflection.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  watcherProblems, checkWatcherSettings, createWatcher, watcherFrame, watcherEvent,
  mirrorProblems, normalizeMirror, reflectPoint, seenInGlass, yawFrom, GLASS_INSET, REFLECTION_HEIGHTS, REFLECTION_OPACITY,
} from '../sdk/addons/watcher/core.js';
import { start } from '../sdk/addons/watcher/web.js';

const near = (actual, expected, message, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} is not ${expected}`);

// The study: a mirror on the left wall at z = 0.55, facing +x, and her corner at the back right.
const home = [1.4, 0, 1.5];
const parts = [{ shape: 'cylinder', size: [0.5, 1, 0.45], position: [0, 0.5, 0], color: '#6f6f73' }];
const mirrorSettings = { position: [-1.99, 1, 0.55], facing: [1, 0], size: [0.49, 0.74] };
const mirror = normalizeMirror(mirrorSettings, home);
const eye = [0, 1.5, 0];

const looking = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
const ahead = looking(0);

test('mirrorProblems names the field and says how to fix it', () => {
  const at = (value, where) => mirrorProblems(value).filter((problem) => problem.where === where).map((problem) => problem.message);
  assert.deepEqual(mirrorProblems(mirrorSettings), []);
  assert.deepEqual(mirrorProblems({ ...mirrorSettings, stands: [1, 0, 1] }), []);
  assert.deepEqual(mirrorProblems(undefined), []);
  assert.match(mirrorProblems('glass')[0].message, /must be an object, such as \{ position/);
  assert.match(at({ ...mirrorSettings, position: [1, 2] }, 'mirror.position')[0], /the middle of the glass/);
  assert.match(at({ ...mirrorSettings, facing: [0, 0] }, 'mirror.facing')[0], /the way the glass faces along the floor/);
  assert.match(at({ ...mirrorSettings, facing: 'east' }, 'mirror.facing')[0], /such as \[1, 0\]/);
  assert.match(at({ ...mirrorSettings, size: [0.5, 0] }, 'mirror.size')[0], /both above 0/);
  assert.match(at({ ...mirrorSettings, stands: [1, 2] }, 'mirror.stands')[0], /where her reflection stands/);
  assert.match(at({ ...mirrorSettings, glass: 1 }, 'mirror.glass')[0], /isn't a field here/);
  assert.match(watcherProblems({ position: home, parts, mirror: { size: [1, 1] } }).map((problem) => problem.where).join(), /mirror\.position.*mirror\.facing|mirror\.facing.*mirror\.position/);
});

test('the mirror gets a unit-length facing, and her reflection stands at her place unless it says', () => {
  const turned = normalizeMirror({ ...mirrorSettings, facing: [3, 4] }, home);
  near(turned.normal[0], 0.6);
  near(turned.normal[1], 0.8);
  assert.deepEqual(mirror.stands, home);
  assert.deepEqual(normalizeMirror({ ...mirrorSettings, stands: [0, 0, 1] }, home).stands, [0, 0, 1]);
  assert.deepEqual(checkWatcherSettings({ position: home, parts }).mirror, null, 'no mirror by default');
  assert.deepEqual(checkWatcherSettings({ position: home, parts, mirror: mirrorSettings }).mirror, mirror);
});

test('reflectPoint puts a point as far behind the glass as it is in front, at the same height', () => {
  const image = reflectPoint(home, mirror);
  near(image[0], -1.99 - (1.4 + 1.99), 'as far behind the plane x = -1.99');
  assert.equal(image[1], 0);
  assert.equal(image[2], 1.5, 'along the glass, the same');
  assert.deepEqual(reflectPoint(image, mirror).map((n) => Math.round(n * 1e9) / 1e9), home, 'reflecting twice is the point again');
  const onGlass = reflectPoint([-1.99, 0.7, 0.2], mirror);
  assert.deepEqual(onGlass.map((n) => Math.round(n * 1e9) / 1e9), [-1.99, 0.7, 0.2], 'a point on the glass is its own image');
  // A mirror on the back wall, facing -z.
  const back = normalizeMirror({ position: [0, 1, 1.99], facing: [0, -1], size: [1, 1] }, home);
  near(reflectPoint([0.5, 0, 0], back)[2], 1.99 + 1.99);
});

test('the glass shows her only along the line from the eyes to her image', () => {
  assert.equal(seenInGlass(mirror, eye, reflectPoint(home, mirror)), true, 'her corner is seen in the mirror from the middle of the room');
  // The same corner, mirrored to the other side of the room, is not.
  assert.equal(seenInGlass(mirror, eye, reflectPoint([1.4, 0, -1.5], mirror)), false, 'a spot whose line misses the glass');
  assert.equal(seenInGlass(mirror, [0, 1.5, 0.55], reflectPoint([1.4, 0, 0.55], mirror)), true, 'straight across from the middle of the glass, from a player at the same z');
  // The player behind the glass, or against it, sees nothing.
  assert.equal(seenInGlass(mirror, [-3, 1.5, 0.5], reflectPoint(home, mirror)), false);
  // The glass is a little smaller than it is, and a line near its edge misses.
  const edge = reflectPoint([1.4, 0, 0.55 + 0.245 + 0.5], mirror);
  assert.equal(seenInGlass(mirror, [0, 1.5, 0.55 + 0.245 + 0.5], edge), false, 'a line past the edge of the glass');
  assert.ok(GLASS_INSET < 1 && GLASS_INSET > 0.5);
  assert.equal(REFLECTION_HEIGHTS.length, 3, 'her legs, waist and chest are each tested');
  // Too high above the glass: only her head would show, which isn't tested, so she is not seen.
  assert.equal(seenInGlass({ ...mirror, position: [-1.99, 0, 0.55] }, [0, 1.5, 0], reflectPoint(home, mirror)), false);
});

test('yawFrom turns her image to look at the player', () => {
  near(yawFrom([-5, 0, 0], { x: 0, z: 0 }), Math.PI / 2, 'looking toward +x');
  near(yawFrom([0, 0, 5], { x: 0, z: 0 }), Math.PI, 'looking toward -z');
  assert.equal(yawFrom([1, 0, 1], { x: 1, z: 1 }), 0);
});

function run(state, { rotation = ahead, from = 0, ms = 100, player = { x: 0, z: 0 } } = {}) {
  let pose = null;
  for (let now = from; now <= from + ms; now += 16) pose = watcherFrame(state, { now, player, rotation });
  return pose;
}

test('without a mirror there is no reflection', () => {
  const state = createWatcher(checkWatcherSettings({ position: home, parts }));
  assert.equal(run(state).reflection, null);
});

test('in the room she is mirrored where she stands, a little fainter, looking at the player', () => {
  const state = createWatcher(checkWatcherSettings({ position: home, parts, mirror: mirrorSettings }));
  const pose = run(state);
  assert.equal(pose.opacity, 1);
  assert.deepEqual(pose.reflection.position.map((n) => Math.round(n * 1e9) / 1e9), reflectPoint(home, mirror).map((n) => Math.round(n * 1e9) / 1e9));
  near(pose.reflection.opacity, REFLECTION_OPACITY, 'a mirror shows a little less');
  near(pose.reflection.yaw, yawFrom(pose.reflection.position, { x: 0, z: 0 }));
  assert.ok(pose.reflection.yaw > Math.PI / 2 && pose.reflection.yaw < Math.PI, 'toward the player (+x, and a little -z), from behind the left wall');
});

test('her reflection moves with her, and her bob', () => {
  const state = createWatcher(checkWatcherSettings({ position: home, parts, mirror: mirrorSettings, bob: { height: 0.1 } }));
  let high = -Infinity;
  for (let now = 0; now <= 6000; now += 16) {
    const pose = watcherFrame(state, { now, player: { x: 0, z: 0 }, rotation: ahead });
    high = Math.max(high, pose.reflection.position[1]);
    near(pose.reflection.position[1], pose.position[1], 'the image is as high as she is');
  }
  assert.ok(high > 0.04, 'it floats too');
});

test('the reflection is dark when the line from the eyes misses the glass', () => {
  const away = createWatcher(checkWatcherSettings({ position: [1.4, 0, -1.5], parts, mirror: mirrorSettings }));
  const pose = run(away);
  assert.equal(pose.opacity, 1, 'she is in the room');
  assert.equal(pose.reflection.opacity, 0, 'but not in the glass');
  // The player steps to where the line crosses the glass: at z = 1.75 the line to her image crosses it at z = 0.55.
  const moved = run(away, { from: 200, player: { x: 0, z: 1.75 } });
  assert.ok(moved.reflection.opacity > 0, 'it comes back when the player stands where the line meets the glass');
});

test('with stages she is in the mirror before she is in the room, and not at all before that', () => {
  const stages = [{ at: 240, position: 'mirror' }, { at: 180, position: 'corner' }];
  const state = createWatcher(checkWatcherSettings({ position: home, parts, mirror: { ...mirrorSettings, stands: home }, stages, moveWhenUnseen: true, opacity: 0.5 }), { totalSeconds: 300 });
  watcherEvent(state, 'calibrated', { now: 0 });
  let pose = run(state, { from: 1000, ms: 100 });
  assert.equal(pose.mode, 'hidden');
  assert.equal(pose.reflection, null, 'hidden, she is nowhere, so not in the mirror');
  pose = run(state, { from: 61_000, ms: 100 });
  assert.equal(pose.mode, 'mirror');
  assert.equal(pose.opacity, 0, 'not in the room');
  near(pose.reflection.opacity, 0.5 * REFLECTION_OPACITY, 'but in the mirror, at her own opacity');
  assert.deepEqual(pose.reflection.position.map((n) => Math.round(n * 1e9) / 1e9), reflectPoint(home, mirror).map((n) => Math.round(n * 1e9) / 1e9), 'where her reflection stands');
  pose = run(state, { from: 121_000, ms: 100 });
  assert.equal(pose.mode, 'room');
  assert.ok(pose.opacity > 0);
  assert.ok(pose.reflection.opacity > 0, 'and in the mirror too');
});

test('the mirror stands her reflection where `stands` says', () => {
  const stages = [{ at: 240, position: 'mirror' }];
  const state = createWatcher(checkWatcherSettings({ position: [1.4, 0, 1.5], parts, stages, mirror: { ...mirrorSettings, stands: [1.4, 0, 1.2] } }), { totalSeconds: 300 });
  watcherEvent(state, 'calibrated', { now: 0 });
  const pose = run(state, { from: 61_000, ms: 100 });
  near(pose.reflection.position[2], 1.2, 'at the place `stands` says, not at her corner');
  assert.ok(pose.reflection.opacity > 0, 'and the line from the eyes to it crosses the glass');
});

test('start tells the app watcher:stage { stage, mode } when she is placed, once for each change', async () => {
  const saved = { requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  const callbacks = [];
  globalThis.requestAnimationFrame = (callback) => callbacks.push(callback);
  globalThis.cancelAnimationFrame = () => {};
  try {
    const handlers = {};
    const emitted = [];
    const sdk = {
      events: { on: (name, fn) => { handlers[name] = fn; return () => {}; }, emit: (name, detail) => emitted.push({ name, detail }) },
      space: { addActor: async () => ({ setPose() {}, remove() {} }) },
      settings: { reduceMotion: false, calm: false },
      scene: { addons: { timer: { seconds: 300 } } },
      orientation: { getRotation: () => ahead },
    };
    const watcher = await start(sdk, { position: home, parts, mirror: mirrorSettings, moveWhenUnseen: true, stages: [{ at: 240, position: 'mirror' }, { at: 180, position: 'corner' }] });
    handlers['calibration:completed']();
    // Her count started at the calibration, which was just now, so the frames count on from here.
    const base = performance.now();
    callbacks.shift()(base + 1000);
    callbacks.shift()(base + 61_000);
    callbacks.shift()(base + 62_000);
    callbacks.shift()(base + 121_000);
    callbacks.shift()(base + 122_000);
    const stages = emitted.filter(({ name }) => name === 'watcher:stage').map(({ detail }) => detail);
    assert.deepEqual(stages, [{ stage: 0, mode: 'mirror' }, { stage: 1, mode: 'room' }], 'one event for each change');
    watcher.stop();
  } finally {
    Object.assign(globalThis, saved);
  }
});

/** The page's frame loop, so web.js runs in Node. */
function withFrames(run) {
  const saved = { requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  const callbacks = [];
  globalThis.requestAnimationFrame = (callback) => callbacks.push(callback);
  globalThis.cancelAnimationFrame = () => {};
  return Promise.resolve(run(callbacks)).finally(() => Object.assign(globalThis, saved));
}

function fakeActors() {
  const actors = [];
  const addActor = async (look) => {
    const actor = { look, poses: [], removed: 0, setPose: (pose) => actor.poses.push(pose), remove: () => { actor.removed += 1; } };
    actors.push(actor);
    return actor;
  };
  return { actors, addActor };
}

const fakeSdk = (addActor, extra = {}) => ({
  events: { on: () => () => {}, emit: () => {} },
  space: { addActor },
  settings: { reduceMotion: false, calm: false },
  orientation: { getRotation: () => ahead },
  ...extra,
});

test('start makes a second figure for the reflection, drawn over the scene, and poses both every frame', () => withFrames(async (callbacks) => {
  const { actors, addActor } = fakeActors();
  const watcher = await start(fakeSdk(addActor), { position: home, parts, mirror: mirrorSettings });
  assert.equal(actors.length, 2, 'her, and her reflection');
  assert.equal(actors[0].look.overlay, undefined, 'she is drawn in the room');
  assert.equal(actors[1].look.overlay, true, 'the reflection is drawn over it');
  assert.deepEqual(actors[1].look.parts, actors[0].look.parts, 'with the same look');
  callbacks.shift()(1000);
  callbacks.shift()(1016);
  const [room, reflected] = actors.map((actor) => actor.poses.at(-1));
  assert.deepEqual(room.position, home);
  near(reflected.position[0], reflectPoint(home, mirror)[0]);
  assert.ok(reflected.opacity > 0 && room.opacity > 0);
  watcher.stop();
  assert.deepEqual(actors.map((actor) => actor.removed), [1, 1], 'both are removed');
}));

test('start with a photo gives the reflection the photo too, and a missing photo falls back for both', () => withFrames(async () => {
  const { actors, addActor } = fakeActors();
  (await start(fakeSdk(addActor), { position: home, parts, figure: { image: 'assets/ghost.png', height: 1.65 }, mirror: mirrorSettings })).stop();
  assert.deepEqual(actors.map((actor) => actor.look.image), ['assets/ghost.png', 'assets/ghost.png']);
  assert.deepEqual(actors.map((actor) => actor.look.overlay), [undefined, true]);
  // The space can't load the photo: she and her reflection both use the shapes.
  const fallbacks = [];
  const failing = async (look) => {
    fallbacks.push(look);
    if (look.image) throw new Error('not found');
    return { setPose() {}, remove() {} };
  };
  const warn = console.warn;
  console.warn = () => {};
  try {
    (await start(fakeSdk(failing), { position: home, parts, figure: { image: 'assets/ghost.png', height: 1.65 }, mirror: mirrorSettings })).stop();
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(fallbacks.map((look) => Boolean(look.image)), [true, false, false], 'the photo is tried once, then shapes, twice');
  assert.deepEqual(fallbacks.map((look) => look.overlay), [undefined, undefined, true]);
}));

test('without a mirror, start makes one figure, as before', () => withFrames(async () => {
  const { actors, addActor } = fakeActors();
  (await start(fakeSdk(addActor), { position: home, parts })).stop();
  assert.equal(actors.length, 1);
}));
