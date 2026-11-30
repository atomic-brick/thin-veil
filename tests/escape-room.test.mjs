// Tests for the escape room's scene.js (spec escape-room, 1, 2, 3, 5 and 6.2).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene } from '../apps/escape-room/scene.js';
import { validateScene, formatProblems, DEFAULTS } from '../sdk/space/core/scene-format.js';
import { checkTimerSettings } from '../sdk/addons/timer/core.js';
import { watcherProblems, checkWatcherSettings } from '../sdk/addons/watcher/core.js';

const study = scene.scenes[0];
const object = (id) => study.objects.find((item) => item.id === id);
const distance = ([x, y, z]) => Math.hypot(x, y, z);

test('the scene has no problems, apart from endings, which the SDK does not know yet', () => {
  // The integration pull request adds the `endings` option to the scene format.
  // Until then, validateScene reports it as an unknown field, so it is left out
  // here and checked on its own below.
  const { endings, ...withoutEndings } = scene;
  assert.ok(endings, 'scene.js should set endings');
  const problems = validateScene(withoutEndings, { addonNames: ['timer', 'watcher'] });
  assert.deepEqual(problems, [], formatProblems(problems));
});

test('there is one scene, the study, in a plain room with no files to load', () => {
  assert.equal(scene.scenes.length, 1);
  assert.equal(study.id, 'study');
  assert.equal(study.title, 'The study');
  assert.ok(study.room.size && !study.room.model, 'the room should be a plain room');
  assert.deepEqual(study.room.size, [4, 2.8, 4]);
  const json = JSON.stringify(scene);
  assert.doesNotMatch(json, /assets\//, 'there should be no model, image or sound files');
  assert.equal(study.sounds, undefined);
});

test('the study is dim and candlelit', () => {
  assert.equal(study.room.wallColor, '#2b2622');
  assert.equal(study.room.floorColor, '#3a2a1f');
  assert.equal(study.lighting.ambient, 0.35);
  assert.equal(study.lighting.lights.length, 1);
  const [light] = study.lighting.lights;
  assert.equal(light.type, 'point');
  assert.equal(light.color, '#ffb36b');
  assert.ok(light.position[0] < -1, 'the candle is near the desk, on the left');
});

test('the furniture is part of the room, and has no ids or abilities', () => {
  assert.ok(study.room.furniture.length >= 4);
  for (const piece of study.room.furniture) {
    assert.ok(piece.shape, 'each furniture piece is a built-in shape');
    assert.equal(piece.id, undefined);
    assert.equal(piece.abilities, undefined);
  }
});

test('the app is played standing still, with every object in reach', () => {
  assert.equal(scene.walking, undefined);
  const reach = study.reach ?? DEFAULTS.reach;
  for (const item of study.objects) {
    assert.ok(distance(item.position) <= reach, `${item.id} is ${distance(item.position).toFixed(2)} m away, beyond the reach of ${reach} m`);
  }
});

test('the five objects are coloured built-in shapes', () => {
  assert.deepEqual(study.objects.map((item) => item.id), ['portrait-plaque', 'music-box', 'desk-drawer', 'brass-key', 'study-door']);
  for (const item of study.objects) {
    assert.ok(item.shape, `${item.id} should be a built-in shape`);
    assert.match(item.color, /^#[0-9a-f]{6}$/i, `${item.id} should have a color`);
    assert.equal(item.model, undefined);
  }
});

test('the portrait plaque shows its clue', () => {
  assert.deepEqual(object('portrait-plaque').abilities, { clue: { text: 'She played her song every night' } });
});

test('the music box turns through 4 steps', () => {
  assert.deepEqual(object('music-box').abilities, { turn: { steps: 4, axis: 'y' } });
});

test('the desk drawer starts locked, and slides toward the player', () => {
  const { open } = object('desk-drawer').abilities;
  assert.equal(open.locked, true);
  assert.equal(open.hint, "It's locked.");
  assert.ok(open.slide[0] === 0.35 && open.slide[1] === 0 && open.slide[2] === 0, 'it slides 0.35 m along +x, toward the player');
  assert.ok(object('desk-drawer').position[0] > -2 && object('desk-drawer').position[0] < 0, 'the drawer is on the left, so +x is toward the player');
  assert.equal(object('desk-drawer').hidden, undefined);
});

test('the brass key starts hidden in the drawer, and can be picked up', () => {
  const key = object('brass-key');
  assert.equal(key.hidden, true);
  assert.deepEqual(key.abilities, { pickUp: true });
  const drawer = object('desk-drawer');
  const slid = drawer.position[0] + drawer.abilities.open.slide[0];
  assert.ok(Math.abs(key.position[0] - slid) <= drawer.size[0] / 2, 'the key is over the open drawer');
  assert.ok(key.position[1] > drawer.position[1], 'the key lies on top of the drawer');
});

test('the study door is locked, accepts the brass key, and slides open', () => {
  const { accept, open } = object('study-door').abilities;
  assert.deepEqual(accept.accepts, ['brass-key']);
  assert.equal(accept.hint, 'Locked. Maybe a key fits.');
  assert.equal(open.locked, true);
  assert.equal(open.hint, 'Locked. Maybe a key fits.');
  assert.deepEqual(open.slide, [0.9, 0, 0]);
});

test('the title, notice and calm mode are set', () => {
  assert.equal(scene.title, 'The Silent Study');
  assert.equal(scene.notice, 'Contains a ghost, darkness and a countdown. No gore and no jump scares.');
  assert.equal(scene.calmMode, true);
});

test('the timer addon is on, with 300 seconds', () => {
  assert.deepEqual(checkTimerSettings(scene.addons.timer), { seconds: 300 });
});

test('the watcher addon is on, with a ghost in the far corner opposite the door', () => {
  const settings = scene.addons.watcher;
  const problems = watcherProblems(settings);
  assert.deepEqual(problems, [], problems.map(({ where, message }) => `${where}: ${message}`).join('\n'));
  const checked = checkWatcherSettings(settings);
  assert.equal(checked.turnToPlayer, true, 'she turns slowly to face the player');
  assert.deepEqual(checked.approach, { seconds: 2 }, 'she glides to the player over 2 seconds');
  const [x, y, z] = checked.position;
  assert.ok(z > 1 && Math.abs(x) > 1 && y === 0, 'she stands in a back corner, behind the player, who faces the door at -z');
  assert.ok(Math.hypot(x, z) < 3, 'the corner is inside the 4 × 4 m room');
  assert.ok(Math.abs(x) < 2 && z < 2);
  assert.ok(checked.parts.length > 0 && checked.model === null, 'she is made of built-in shapes');
});

test('the ghost does not stand inside the furniture', () => {
  const [x, , z] = scene.addons.watcher.position;
  for (const piece of study.room.furniture) {
    if (piece.shape === 'plane') continue;
    const [px, , pz] = piece.position;
    const [sx, , sz] = piece.size;
    const inside = Math.abs(x - px) < sx / 2 + 0.3 && Math.abs(z - pz) < sz / 2 + 0.3;
    assert.equal(inside, false, `she overlaps the furniture at ${JSON.stringify(piece.position)}`);
  }
});

// Checked on their own, because validateScene does not know `endings` yet.
test('the endings have the win and timeout texts, and a 2.5 second delay', () => {
  assert.deepEqual(scene.endings, {
    win: { title: 'You escaped', text: "The door slides open. You're free." },
    timeout: { title: "Time's up", text: "The candle goes out. She's beside you now." },
    delaySeconds: 2.5,
  });
});
