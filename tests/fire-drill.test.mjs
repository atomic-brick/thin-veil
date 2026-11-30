// Tests for Fire Drill's scene.js against .kiro/specs/fire-drill/: the app
// settings, the shared room, each scenario's objects, abilities and texts,
// and the endings. The integration pull request adds per-scene endings to the
// scene format, so validateScene runs on a copy without them, and the
// endings are checked on their own.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scene } from '../apps/fire-drill/scene.js';
import { validateScene, formatProblems } from '../sdk/space/core/scene-format.js';
import { walkingArea } from '../sdk/space/core/room.js';
import { createAbilityState, handleGesture, targetableIds } from '../sdk/space/core/abilities.js';

/** The scene without the fields validateScene doesn't know yet. */
function withoutEndings(file) {
  return { ...file, scenes: file.scenes.map(({ endings, ...entry }) => entry) };
}

const sceneById = (id) => {
  const entry = scene.scenes.find((candidate) => candidate.id === id);
  assert.ok(entry, `scene.js has no scene "${id}"`);
  return entry;
};

const objectIn = (sceneId, id) => {
  const object = sceneById(sceneId).objects.find((candidate) => candidate.id === id);
  assert.ok(object, `scene "${sceneId}" has no object "${id}"`);
  return object;
};

/** The events a gesture emits, as [name, detail] pairs. */
const eventsOf = (result) => result.events.map(({ name, detail }) => [name, detail]);

test('the scene passes validateScene, with no model, image or sound files', () => {
  // fileExists says no file exists, so any file the scene used would be reported.
  const problems = validateScene(withoutEndings(scene), { fileExists: () => false, addonNames: ['timer', 'watcher'] });
  assert.deepEqual(problems, [], formatProblems(problems));
  for (const entry of scene.scenes) {
    assert.equal(entry.sounds, undefined, `scene "${entry.id}" has sounds`);
    assert.equal(entry.background, undefined, `scene "${entry.id}" has a background`);
    for (const item of [...entry.room.furniture, ...entry.objects]) {
      assert.ok(item.shape, `${item.id ?? 'a piece of furniture'} in scene "${entry.id}" isn't a built-in shape`);
    }
  }
});

test('the app is Fire Drill, a walking app with a content notice about fire', () => {
  assert.equal(scene.title, 'Fire Drill');
  assert.equal(scene.notice, 'Contains small simulated fires. No injuries are shown.');
  assert.equal(scene.walking, true);
  assert.equal(scene.endings, undefined, 'each scene sets its own endings, so the app sets none');
});

test('every scenario uses the same 5 x 2.8 x 5 m room, and the player walks inside its walls', () => {
  const [first, ...others] = scene.scenes;
  for (const entry of others) assert.equal(entry.room, first.room, `scene "${entry.id}" has its own room`);
  assert.deepEqual(first.room.size, [5, 2.8, 5]);
  assert.deepEqual(walkingArea(first.room), { minX: -2.5, maxX: 2.5, minZ: -2.5, maxZ: 2.5 });
  for (const entry of scene.scenes) {
    for (const item of [...entry.room.furniture, ...entry.objects]) {
      const [x, y, z] = item.position;
      const name = `${item.id ?? 'a piece of furniture'} in scene "${entry.id}"`;
      assert.ok(Math.abs(x) <= 2.5 && Math.abs(z) <= 2.5, `${name} is outside the walls`);
      assert.ok(y > 0 && y < 2.8, `${name} is below the floor or above the ceiling`);
    }
  }
});

test('the scenario menu starts with "Small fire"', () => {
  assert.deepEqual(scene.scenes[0], sceneById('small-fire'));
  assert.equal(sceneById('small-fire').title, 'Small fire');
});

test('small fire: the extinguisher can only be picked up once the pin is pulled', () => {
  assert.equal(objectIn('small-fire', 'extinguisher-mount').abilities, undefined);
  assert.deepEqual(objectIn('small-fire', 'pin').abilities, { open: { slide: [-0.15, 0, 0] } });
  const extinguisher = objectIn('small-fire', 'extinguisher');
  assert.equal(extinguisher.hidden, true);
  assert.deepEqual(extinguisher.abilities, { pickUp: true });
  assert.deepEqual(extinguisher.position, objectIn('small-fire', 'extinguisher-mount').position, 'the extinguisher appears where the mounted one was');

  const state = createAbilityState(sceneById('small-fire'));
  assert.deepEqual(targetableIds(state), ['pin', 'bin-fire', 'water-jug'], 'only the pin, the fire and the jug can be targeted at the start');
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'pin')), [['object:opened', { id: 'pin' }]]);
});

test('small fire: the base of the fire takes 4 seconds of the extinguisher, with a sweep', () => {
  assert.deepEqual(objectIn('small-fire', 'bin-fire').abilities, {
    use: { items: ['extinguisher'], seconds: 4, sweep: true, wrongHint: 'Try the fire extinguisher by the door.' },
    clue: { text: 'Aim at the base of the fire, then squeeze and sweep.' },
  });
  const state = createAbilityState(sceneById('small-fire'));
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'bin-fire')), [
    ['hint:shown', { id: 'bin-fire', text: 'Aim at the base of the fire, then squeeze and sweep.', kind: 'clue' }],
  ]);
});

test('small fire: the water jug is rejected with a calm hint, which the report counts as a mistake', () => {
  const state = createAbilityState(sceneById('small-fire'));
  assert.deepEqual(eventsOf(handleGesture(state, 'held', 'water-jug')), [['object:picked', { id: 'water-jug' }]]);
  const hint = 'Try the fire extinguisher by the door.';
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'bin-fire')), [
    ['object:rejected', { id: 'bin-fire', item: 'water-jug', hint }],
    ['hint:shown', { id: 'bin-fire', text: hint, kind: 'rejected' }],
  ]);
});

test('small fire: three flames to shrink, and two tips to pulse, all orange or yellow and taller than wide', () => {
  const flames = sceneById('small-fire').objects.filter(({ id }) => id.startsWith('bin-flame-'));
  assert.deepEqual(flames.map(({ id }) => id), ['bin-flame-outer', 'bin-flame-middle', 'bin-flame-inner', 'bin-flame-tip-a', 'bin-flame-tip-b']);
  for (const flame of flames) {
    assert.equal(flame.shape, 'sphere', `${flame.id} isn't a sphere`);
    assert.ok(flame.size[1] > flame.size[0], `${flame.id} isn't stretched upward`);
    assert.equal(flame.abilities, undefined, `${flame.id} can be targeted`);
    assert.match(flame.color, /^#ff[89a-f][0-9a-f]{3}$/i, `${flame.id} isn't orange or yellow`);
  }
  assert.deepEqual(flames.filter(({ hidden }) => hidden).map(({ id }) => id), ['bin-flame-tip-b'], 'one tip starts hidden, so main.js can swap them');
});

test('each scenario has its own endings: "Fire out" for a win, "Time\'s up" for a timeout, with no delay', () => {
  const expected = {
    'small-fire': {
      win: 'You pulled the pin, aimed at the base, squeezed and swept. The bin fire is out.',
      timeout: 'Take your time: pull the pin, aim at the base of the fire, then squeeze and sweep.',
    },
  };
  assert.deepEqual(scene.scenes.map(({ id }) => id), Object.keys(expected));
  for (const [id, texts] of Object.entries(expected)) {
    assert.deepEqual(sceneById(id).endings, {
      win: { title: 'Fire out', text: texts.win },
      timeout: { title: "Time's up", text: texts.timeout },
      delaySeconds: 0,
    }, `scene "${id}"`);
  }
});
