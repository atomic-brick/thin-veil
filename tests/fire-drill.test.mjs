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
import { applyAction, createAbilityState, handleGesture, targetableIds, updateUse } from '../sdk/space/core/abilities.js';
import { MIN_TARGET_SIZE } from '../sdk/space/core/targeting.js';
import { checkTimerSettings } from '../sdk/addons/timer/core.js';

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

// main.js isn't written yet. These two helpers do what its rules will do with
// show and hide, so the electrical fire can be played through on the scene's
// own data.

/** The pin is pulled, main.js swaps the mounted extinguisher for the one the player can pick up, and the player picks it up. */
function pullPinAndPickUp(state) {
  handleGesture(state, 'tapped', 'pin');
  for (const id of ['pin', 'extinguisher-mount']) applyAction(state, 'hide', id);
  applyAction(state, 'show', 'extinguisher');
  return handleGesture(state, 'held', 'extinguisher');
}

/** The cover is opened, main.js shows the switch, the player turns it off, and main.js swaps the live fire for the one the extinguisher works on. */
function switchPowerOff(state) {
  handleGesture(state, 'tapped', 'breaker-cover');
  applyAction(state, 'show', 'breaker-switch');
  handleGesture(state, 'tapped', 'breaker-switch');
  applyAction(state, 'hide', 'socket-fire-live');
  applyAction(state, 'show', 'socket-fire');
}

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

test('flames: stretched orange and yellow spheres that can\'t be targeted, with two tips to pulse and one tip hidden', () => {
  const fires = {
    'small-fire': ['bin-flame-outer', 'bin-flame-middle', 'bin-flame-inner', 'bin-flame-tip-a', 'bin-flame-tip-b'],
    'grease-fire': ['pan-flame-outer', 'pan-flame-inner', 'pan-flame-tip-a', 'pan-flame-tip-b'],
    'electrical-fire': ['socket-flame-outer', 'socket-flame-middle', 'socket-flame-inner', 'socket-flame-tip-a', 'socket-flame-tip-b'],
  };
  for (const [sceneId, ids] of Object.entries(fires)) {
    const flames = sceneById(sceneId).objects.filter(({ id }) => id.includes('-flame-'));
    assert.deepEqual(flames.map(({ id }) => id), ids, `scene "${sceneId}"`);
    for (const flame of flames) {
      assert.equal(flame.shape, 'sphere', `${flame.id} isn't a sphere`);
      assert.ok(flame.size[1] > flame.size[0], `${flame.id} isn't stretched upward`);
      assert.equal(flame.abilities, undefined, `${flame.id} can be targeted`);
      assert.match(flame.color, /^#ff[89a-f][0-9a-f]{3}$/i, `${flame.id} isn't orange or yellow`);
    }
    assert.deepEqual(flames.filter(({ hidden }) => hidden).map(({ id }) => id), [ids[ids.length - 1]], `in scene "${sceneId}", only the second tip starts hidden, so main.js can swap them`);
  }
});

test('grease fire: the second scenario, with the pan, the lid, the blanket, the jug and the knob to target', () => {
  assert.equal(scene.scenes[1], sceneById('grease-fire'));
  assert.equal(sceneById('grease-fire').title, 'Kitchen grease fire');
  const state = createAbilityState(sceneById('grease-fire'));
  assert.deepEqual(targetableIds(state), ['pan', 'fire-blanket', 'pan-lid', 'water-jug', 'stove-knob']);
  assert.equal(objectIn('grease-fire', 'extinguisher-mount').abilities, undefined, 'the extinguisher is scenery here');
  assert.equal(objectIn('grease-fire', 'pin').abilities, undefined, 'the pin is scenery here');
});

test('grease fire: the pan takes the lid or the fire blanket, and rejects the water jug with a calm hint', () => {
  const hint = 'Water makes grease fires spread. Try smothering it.';
  assert.deepEqual(objectIn('grease-fire', 'pan').abilities, { accept: { accepts: ['fire-blanket', 'pan-lid'], hint } });

  const state = createAbilityState(sceneById('grease-fire'));
  handleGesture(state, 'held', 'water-jug');
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'pan')), [
    ['object:rejected', { id: 'pan', item: 'water-jug', hint }],
    ['hint:shown', { id: 'pan', text: hint, kind: 'rejected' }],
  ]);
  for (const item of ['pan-lid', 'fire-blanket']) {
    const fresh = createAbilityState(sceneById('grease-fire'));
    handleGesture(fresh, 'held', item);
    assert.deepEqual(eventsOf(handleGesture(fresh, 'tapped', 'pan')), [['object:accepted', { id: 'pan', item }]]);
  }
});

test('grease fire: a hidden cover for each item, so main.js can show what covers the pan', () => {
  for (const id of ['pan-cover-blanket', 'pan-cover-lid']) {
    const cover = objectIn('grease-fire', id);
    assert.equal(cover.hidden, true, `${id} starts visible`);
    assert.equal(cover.abilities, undefined, `${id} can be targeted`);
    assert.deepEqual([cover.position[0], cover.position[2]], [objectIn('grease-fire', 'pan').position[0], objectIn('grease-fire', 'pan').position[2]], `${id} isn't over the pan`);
  }
});

test('grease fire: the stove knob is an upright lever that a tap turns a quarter, to off', () => {
  const knob = objectIn('grease-fire', 'stove-knob');
  assert.deepEqual(knob.abilities, { turn: { steps: 4 } });
  assert.ok(knob.size[1] > knob.size[0], 'the knob is upright, so a quarter turn shows it off');
  const state = createAbilityState(sceneById('grease-fire'));
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'stove-knob')), [['object:turned', { id: 'stove-knob', value: 1 }]]);
});

test('the scenario menu lists the three scenarios in order, and the water jug is the wrong choice in each', () => {
  assert.deepEqual(scene.scenes.map(({ title }) => title), ['Small fire', 'Kitchen grease fire', 'Electrical fire']);
  for (const entry of scene.scenes) {
    assert.deepEqual(objectIn(entry.id, 'water-jug').abilities, { pickUp: true }, `scene "${entry.id}"`);
  }
});

test('electrical fire: at the start, only the CO2 extinguisher, its pin, the breaker cover, the live fire and the jug can be targeted', () => {
  assert.equal(scene.scenes[2], sceneById('electrical-fire'));
  const state = createAbilityState(sceneById('electrical-fire'));
  assert.deepEqual(targetableIds(state), ['extinguisher-mount', 'pin', 'breaker-cover', 'socket-fire-live', 'water-jug']);
  for (const id of ['fire-blanket', 'pan', 'pan-lid', 'stove-knob', 'co2-sign']) {
    assert.equal(objectIn('electrical-fire', id).abilities, undefined, `${id} is scenery here`);
  }
});

test('electrical fire: the CO2 extinguisher has its own pin and a black sign, and tapping it on the wall says what it is', () => {
  const clue = 'CO2 extinguisher: safe on electrical fires.';
  const mount = objectIn('electrical-fire', 'extinguisher-mount');
  const extinguisher = objectIn('electrical-fire', 'extinguisher');
  assert.deepEqual(mount.abilities, { clue: { text: clue } });
  assert.deepEqual(objectIn('electrical-fire', 'pin').abilities, { open: { slide: [-0.15, 0, 0] } });
  assert.equal(extinguisher.hidden, true);
  assert.deepEqual(extinguisher.abilities, { pickUp: true, clue: { text: clue } });
  assert.deepEqual(extinguisher.position, mount.position, 'the extinguisher appears where the mounted one was');

  const sign = objectIn('electrical-fire', 'co2-sign');
  assert.equal(sign.color, '#212121', 'the sign is black');
  assert.ok(sign.position[1] > mount.position[1] + mount.size[1] / 2, 'the sign is above the extinguisher');
  assert.ok(Math.abs(sign.position[2] - mount.position[2]) < 0.1, 'the sign is on the wall behind the extinguisher');

  const state = createAbilityState(sceneById('electrical-fire'));
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'extinguisher-mount')), [
    ['hint:shown', { id: 'extinguisher-mount', text: clue, kind: 'clue' }],
  ]);
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'pin')), [['object:opened', { id: 'pin' }]]);
  // The SDK can't target what the player holds, so the clue shows on the wall, and again if it's put back.
  pullPinAndPickUp(state);
  assert.equal(state.held, 'extinguisher');
  assert.ok(!targetableIds(state).includes('extinguisher'));
});

test('electrical fire: the breaker cover slides clear of a switch that lies flat when it is off', () => {
  const cover = objectIn('electrical-fire', 'breaker-cover');
  const lever = objectIn('electrical-fire', 'breaker-switch');
  assert.deepEqual(cover.abilities, { open: { slide: [0, 0, 0.35] } });
  assert.equal(lever.hidden, true, 'the switch starts behind the cover');
  assert.deepEqual(lever.abilities, { turn: { steps: 4, axis: 'x' } }, 'a quarter turn about the wall axis');
  assert.ok(lever.size[1] > lever.size[0] && lever.size[1] > lever.size[2], 'the switch is upright, so a quarter turn lays it flat');

  // Closed, the cover is over the switch. Open, it has slid off the switch's target, and still inside the room.
  const half = cover.size[2] / 2;
  assert.ok(Math.abs(lever.position[2] - cover.position[2]) + 0.1 <= half, 'the closed cover is over the switch');
  assert.ok(Math.abs(lever.position[1] - cover.position[1]) + 0.1 <= cover.size[1] / 2, 'the closed cover is over the switch');
  assert.ok(cover.position[2] + 0.35 - half >= lever.position[2] + MIN_TARGET_SIZE / 2, 'the open cover still blocks the switch');
  assert.ok(cover.position[2] + 0.35 + half <= 2.5, 'the open cover goes through the wall');

  const state = createAbilityState(sceneById('electrical-fire'));
  assert.ok(!targetableIds(state).includes('breaker-switch'), 'the switch can\'t be targeted before the cover opens');
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'breaker-cover')), [['object:opened', { id: 'breaker-cover' }]]);
  assert.ok(!targetableIds(state).includes('breaker-cover'), 'an open cover is done');
  applyAction(state, 'show', 'breaker-switch');
  assert.ok(targetableIds(state).includes('breaker-switch'));
  // Off is flat: value 1 or 3. Back to upright is on: 2, and 0 after the fourth tap.
  const values = [1, 2, 3, 0].map(() => eventsOf(handleGesture(state, 'tapped', 'breaker-switch'))[0][1].value);
  assert.deepEqual(values, [1, 2, 3, 0]);
});

test('electrical fire: while the power is on, only a clue shows, and neither the extinguisher nor water puts the fire out', () => {
  const hint = 'Switch off the power at the breaker box first.';
  const live = objectIn('electrical-fire', 'socket-fire-live');
  assert.deepEqual(live.abilities, { clue: { text: hint } });
  assert.notEqual(live.hidden, true, 'the live fire is there from the start');

  const state = createAbilityState(sceneById('electrical-fire'));
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'socket-fire-live')), [
    ['hint:shown', { id: 'socket-fire-live', text: hint, kind: 'clue' }],
  ]);

  // Holding the extinguisher on it for far longer than 4 seconds makes no progress.
  pullPinAndPickUp(state);
  const shown = eventsOf(handleGesture(state, 'held', 'socket-fire-live'));
  assert.deepEqual(shown, [['hint:shown', { id: 'socket-fire-live', text: hint, kind: 'clue' }]]);
  const events = [];
  for (let now = 0; now <= 6000; now += 100) events.push(...eventsOf(updateUse(state, { now, targetId: 'socket-fire-live' })));
  assert.deepEqual(events, []);
  assert.equal(state.objects.get('socket-fire-live').progress, 0);

  // Water shows the same clue. It isn't a mistake, because the fire has nothing to reject it with.
  const water = createAbilityState(sceneById('electrical-fire'));
  handleGesture(water, 'held', 'water-jug');
  assert.deepEqual(eventsOf(handleGesture(water, 'tapped', 'socket-fire-live')), [
    ['hint:shown', { id: 'socket-fire-live', text: hint, kind: 'clue' }],
  ]);
});

test('electrical fire: with the power off, the fire takes 4 seconds of the extinguisher, and water is rejected with a calm hint', () => {
  const live = objectIn('electrical-fire', 'socket-fire-live');
  const fire = objectIn('electrical-fire', 'socket-fire');
  const wrongHint = 'Never use water on an electrical fire.';
  assert.equal(fire.hidden, true, 'the fire to put out starts hidden, until main.js swaps it in');
  assert.deepEqual(fire.abilities, {
    use: { items: ['extinguisher'], seconds: 4, sweep: true, wrongHint },
    clue: { text: 'Aim at the base of the fire, then squeeze and sweep.' },
  });
  const lookOf = ({ shape, size, position, color }) => ({ shape, size, position, color });
  assert.deepEqual(lookOf(fire), lookOf(live), 'the two fires look the same, in the same place');
  const socket = sceneById('electrical-fire').room.furniture.find(({ color }) => color === '#f5f5f5');
  const [dx, dy, dz] = fire.position.map((value, axis) => value - socket.position[axis]);
  assert.ok(Math.hypot(dx, dy, dz) < 0.25, 'the fire is at the wall socket');

  const state = createAbilityState(sceneById('electrical-fire'));
  pullPinAndPickUp(state);
  switchPowerOff(state);
  assert.ok(targetableIds(state).includes('socket-fire'));
  assert.ok(!targetableIds(state).includes('socket-fire-live'));
  assert.deepEqual(eventsOf(handleGesture(state, 'held', 'socket-fire')), [], 'holding the extinguisher on the fire starts the use');
  const events = [];
  let completedAt = null;
  for (let now = 0; now <= 5000 && completedAt === null; now += 100) {
    const result = eventsOf(updateUse(state, { now, targetId: 'socket-fire' }));
    events.push(...result);
    if (result.some(([name]) => name === 'object:completed')) completedAt = now;
  }
  assert.ok(completedAt >= 3900 && completedAt <= 4100, `the fire went out after ${completedAt} ms, not 4 seconds`);
  assert.deepEqual(events.at(-1), ['object:completed', { id: 'socket-fire', item: 'extinguisher' }]);
  assert.ok(events.some(([name, detail]) => name === 'object:used' && detail.progress > 2 / 3 && detail.progress < 1), 'there is progress to shrink the flames by');

  const water = createAbilityState(sceneById('electrical-fire'));
  handleGesture(water, 'held', 'water-jug');
  switchPowerOff(water);
  assert.deepEqual(eventsOf(handleGesture(water, 'tapped', 'socket-fire')), [
    ['object:rejected', { id: 'socket-fire', item: 'water-jug', hint: wrongHint }],
    ['hint:shown', { id: 'socket-fire', text: wrongHint, kind: 'rejected' }],
  ]);
});

test('each scenario has its own endings: "Fire out" for a win, "Time\'s up" for a timeout, with no delay', () => {
  const expected = {
    'small-fire': {
      win: 'You pulled the pin, aimed at the base, squeezed and swept. The bin fire is out.',
      timeout: 'Take your time: pull the pin, aim at the base of the fire, then squeeze and sweep.',
    },
    'grease-fire': {
      win: 'You smothered the pan instead of using water, and turned off the heat.',
      timeout: 'Cover the pan with the lid or the fire blanket, then turn off the heat. Never use water.',
    },
    'electrical-fire': {
      win: 'You cut the power first, then used the CO2 extinguisher, not water.',
      timeout: 'Switch off the power at the breaker box first, then use the CO2 extinguisher.',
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

test('pressure mode: the timer is an optional switch, off by default, with 90 seconds, and there is no calm mode', () => {
  assert.equal(scene.calmMode, undefined, 'Fire Drill doesn\'t offer calm mode');
  assert.deepEqual(Object.keys(scene.addons), ['timer'], 'the timer is the only addon');
  // The integration pull request adds `optional` to the timer, so it's checked here on its own.
  assert.deepEqual(scene.addons.timer, { seconds: 90, optional: { label: 'Pressure mode', default: false } });
  assert.deepEqual(checkTimerSettings(scene.addons.timer), { seconds: 90 });
});
