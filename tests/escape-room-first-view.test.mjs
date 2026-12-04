// The Silent Study, first view: the player starts at the middle facing -Z. The room is written in a
// layout frame (door ahead) and turned a quarter turn by turnLayout, so the table, candle, clock and
// mirror are ahead, and the door is on the right with a sconce beside it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { layout, scene, turnLayout, turnPoint } from '../apps/escape-room/scene.js';
import { validateScene, formatProblems } from '../sdk/space/core/scene-format.js';
import { checkWatcherSettings, createWatcher, watcherFrame, watcherEvent } from '../sdk/addons/watcher/core.js';

const root = new URL('../apps/escape-room/', import.meta.url);
const study = scene.scenes[0];
const old = layout.scenes[0];
const find = (list, id) => list.find((item) => item.id === id);
const object = (id) => find(study.objects, id);
const light = (id) => find(study.lights, id);

/** The angle of a point from straight ahead (-Z), in degrees: positive to the right, negative to the left. */
const bearing = ([x, , z]) => (Math.atan2(x, -z) * 180) / Math.PI;
const dist = ([x, , z]) => Math.hypot(x, z);

test('the turned scene is valid and the layout is not changed by turning it', () => {
  const before = JSON.stringify(layout);
  const turnedAgain = turnLayout(layout);
  assert.equal(JSON.stringify(layout), before);
  assert.deepEqual(turnedAgain, scene);
  const problems = validateScene(scene, { addonNames: ['timer', 'watcher'], fileExists: (path) => existsSync(new URL(path, root)) });
  assert.deepEqual(problems, [], formatProblems(problems));
});

test('turning keeps heights and distances from the middle, and four turns come back', () => {
  for (const p of [[1.4, 0, 1.5], [-1.6, 0.75, 0.66], [0, 1, -1.95]]) {
    const q = turnPoint(p);
    assert.equal(q[1], p[1]);
    assert.ok(Math.abs(dist(q) - dist(p)) < 1e-9);
    assert.deepEqual(turnPoint(turnPoint(turnPoint(turnPoint(p)))), p);
  }
  assert.equal(Object.is(turnPoint([0, 0, 0])[0], -0), false, 'no -0');
  assert.throws(() => turnLayout({ ...layout, scenes: [{ ...old, room: { ...old.room, furniture: [{ shape: 'box', size: [1, 1, 1], position: [0, 0, 0], rotation: [10, 0, 0] }] } }] }), /x rotation/);
});

test('the first view shows the table, candle, music box, drawer, portrait and mirror ahead', () => {
  const ahead = [
    object('candle-flame').position, object('music-box').position, object('desk-drawer').position,
    object('portrait-plaque').position, study.room.furniture.find((f) => f.model?.includes('ornate_mirror')).position,
    study.room.furniture.find((f) => f.model?.includes('woodentable')).position,
  ];
  for (const p of ahead) assert.ok(Math.abs(bearing(p)) < 40, `${JSON.stringify(p)} is ${bearing(p).toFixed(0)}° from straight ahead`);
  for (const p of ahead) assert.ok(p[2] < -1, 'and they are on the far wall');
  assert.ok(light('candle').position[2] < -1.4 && Math.abs(bearing(light('candle').position)) < 40);
});

test('the clock is ahead on the right, the door on the right wall, and the bookshelves are behind', () => {
  const clock = study.room.furniture.find((f) => f.model?.includes('grandfather'));
  assert.ok(bearing(clock.position) > 20 && bearing(clock.position) < 60, `the clock is ${bearing(clock.position).toFixed(0)}° to the right`);
  const door = object('study-door');
  assert.ok(Math.abs(bearing(door.position) - 90) < 1, 'the door is 90° to the right');
  assert.deepEqual(door.abilities.open.slide, [0, 0, 0.9], 'it slides along the wall');
  assert.deepEqual(door.size, [0.06, 2, 0.9]);
  const shelf = study.room.furniture.find((f) => f.shape === 'box' && f.size[1] === 2 && f.position[2] > 1.5);
  assert.ok(shelf, 'the bookshelves are on the back wall');
});

test('the drawer slides toward the player and the key is over the slid drawer', () => {
  const drawer = object('desk-drawer');
  assert.deepEqual(drawer.abilities.open.slide, [0, 0, 0.35]);
  const key = object('brass-key');
  const slid = [drawer.position[0] + drawer.abilities.open.slide[0], drawer.position[1] + 0.07, drawer.position[2] + drawer.abilities.open.slide[2]];
  assert.ok(Math.abs(key.position[0] - slid[0]) < 1e-9 && Math.abs(key.position[2] - slid[2]) < 1e-9);
});

test('the mirror line test holds: the table, the mirror and her reflection line up from the middle', () => {
  const settings = checkWatcherSettings(scene.addons.watcher);
  assert.deepEqual(scene.addons.watcher.mirror.facing, [0, 1], 'the glass faces the player');
  assert.ok(Math.abs(bearing([scene.addons.watcher.mirror.position[0], 0, scene.addons.watcher.mirror.position[2]])) < 40, 'and is in the first view');
  const state = createWatcher(settings, { totalSeconds: scene.addons.timer.seconds });
  watcherEvent(state, 'calibrated', { now: 0 });
  const rotation = { x: 0, y: 0, z: 0, w: 1 };
  watcherFrame(state, { now: 61000 - 16, player: { x: 0, z: 0 }, rotation });
  const pose = watcherFrame(state, { now: 61000, player: { x: 0, z: 0 }, rotation });
  assert.equal(pose.mode, 'mirror');
  assert.ok(pose.reflection.opacity > 0, 'her reflection shows from the middle of the room');
  watcherFrame(state, { now: 121000 - 16, player: { x: 0, z: 0 }, rotation });
  watcherFrame(state, { now: 121000, player: { x: 0, z: 0 }, rotation });
  assert.deepEqual(state.position, [-1.5, 0.1, 1.4], 'at 3:00 she is in her corner, behind and to the left');
});

test('readability: a warm sconce by the door, a cold spill on the floor, and only the candle casts a shadow', () => {
  const sconce = light('sconce');
  const door = object('study-door');
  assert.ok(Math.hypot(sconce.position[0] - door.position[0], sconce.position[2] - door.position[2]) < 1.2, 'the sconce is near the door');
  const rgb = (c) => [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
  assert.ok(rgb(sconce.color)[0] > rgb(sconce.color)[2], 'the sconce is warm');
  const spill = light('moon-spill');
  assert.ok(rgb(spill.color)[2] > rgb(spill.color)[0], 'the spill is cold');
  assert.ok(spill.position[1] > 2, 'it falls from high up, across the floor');
  assert.deepEqual(study.lights.filter((l) => l.castShadow).map((l) => l.id), ['candle']);
  assert.ok(study.atmosphere.ambient.intensity >= 0.3, 'ambient keeps the floor readable');
  assert.ok(sconce.intensity <= 0.4 && spill.intensity <= 0.4, 'and the room stays dark');
  // They reach the whole floor, so no corner depends on shadows or particles (the performance fallback turns those down).
  const far = Math.hypot(2, 2);
  for (const l of [spill]) assert.ok(l.distance === undefined || l.distance === 0 || l.distance >= far + 1.5, 'the spill reaches the floor corners');
  assert.ok(sconce.distance >= 3, 'the sconce reaches the floor in front of the door');
  assert.ok(sconce.castShadow !== true && spill.castShadow !== true, 'they need no shadows');
});
