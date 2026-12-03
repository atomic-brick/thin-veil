// Tests for Fire Drill's scene.js against .kiro/specs/fire-drill/ and
// .kiro/specs/drill-restyle/: the app settings, the bright kitchen, the fires
// with their follow lights, glow and particles, the extinguisher stations,
// the gestures and their labels, the sounds, and each scenario played through
// on the scene's own data.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scene } from '../apps/fire-drill/scene.js';
import { validateScene, formatProblems } from '../sdk/space/core/scene-format.js';
import { walkingArea } from '../sdk/space/core/room.js';
import { applyAction, createAbilityState, handleGesture, targetableIds, updateUse } from '../sdk/space/core/abilities.js';
import { gestureLabel } from '../sdk/space/core/label.js';
import { MIN_TARGET_SIZE } from '../sdk/space/core/targeting.js';
import { MAX_FLICKER } from '../sdk/space/core/flicker.js';
import { checkTimerSettings } from '../sdk/addons/timer/core.js';

const IDS = ['small-fire', 'grease-fire', 'electrical-fire'];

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

const hasObject = (sceneId, id) => sceneById(sceneId).objects.some((object) => object.id === id);

/** The events a gesture emits, as [name, detail] pairs. */
const eventsOf = (result) => result.events.map(({ name, detail }) => [name, detail]);

const labelOf = (state, id, mode = 'hand') => gestureLabel(state, id, mode);

/** Everything that has a position: the room's furniture, and the scene's objects. */
const itemsOf = (entry) => [...entry.room.furniture, ...entry.objects];

// These two helpers do what main.js's rules do with show and hide, so the
// scenarios can be played through on the scene's own data.

/** The pin is pulled, which opens it. main.js swaps the mounted extinguisher for the one the player can pick up, and the player picks it up. */
function pullPinAndPickUp(state, mount, held) {
  assert.deepEqual(eventsOf(applyAction(state, 'open', 'extinguisher-pin')), [['object:opened', { id: 'extinguisher-pin' }]]);
  for (const id of ['extinguisher-pin', mount]) applyAction(state, 'hide', id);
  applyAction(state, 'show', held);
  return handleGesture(state, 'held', held);
}

/** The cover is pulled open, main.js shows the switch, the player turns it off, and main.js swaps the live fire for the one the extinguisher works on. */
function switchPowerOff(state) {
  applyAction(state, 'open', 'breaker-cover');
  applyAction(state, 'show', 'breaker-switch');
  handleGesture(state, 'tapped', 'breaker-switch');
  applyAction(state, 'hide', 'socket-fire-live');
  applyAction(state, 'show', 'socket-fire-base');
}

/** Holds the extinguisher on a fire for up to `limit` ms of 100 ms frames, and says when the fire completed, and the use events on the way. */
function squeeze(state, targetId, limit = 5000) {
  const events = [];
  let completedAt = null;
  for (let now = 0; now <= limit && completedAt === null; now += 100) {
    const result = eventsOf(updateUse(state, { now, targetId }));
    events.push(...result);
    if (result.some(([name]) => name === 'object:completed')) completedAt = now;
  }
  return { events, completedAt };
}

test('the scene passes validateScene, and every sound file it names exists', () => {
  const fileExists = (path) => existsSync(fileURLToPath(new URL(`../apps/fire-drill/${path}`, import.meta.url)));
  const problems = validateScene(scene, { fileExists, addonNames: ['timer', 'watcher'] });
  assert.deepEqual(problems, [], formatProblems(problems));
});

test('every item is a built-in shape: no model or image files, only .wav sounds', () => {
  for (const entry of scene.scenes) {
    for (const item of itemsOf(entry)) assert.ok(item.shape, `${item.id ?? 'a piece of furniture'} in scene "${entry.id}" isn't a built-in shape`);
    for (const sound of entry.sounds) assert.match(sound.file, /^assets\/[a-z-]+\.wav$/, `${sound.id} in scene "${entry.id}"`);
  }
});

test('the app is Fire Drill, a walking app with a content notice about fire', () => {
  assert.equal(scene.title, 'Fire Drill');
  assert.equal(scene.notice, 'Contains small simulated fires. No injuries are shown.');
  assert.equal(scene.walking, true);
  assert.equal(scene.endings, undefined, 'each scene sets its own endings, so the app sets none');
});

test('every scenario is the same 5 x 2.8 x 5 m kitchen, and the player walks inside its walls', () => {
  assert.deepEqual(scene.scenes.map(({ id }) => id), IDS);
  assert.deepEqual(scene.scenes.map(({ title }) => title), ['Small fire', 'Kitchen grease fire', 'Electrical fire']);
  for (const entry of scene.scenes) {
    assert.deepEqual(entry.room.size, [5, 2.8, 5]);
    assert.deepEqual(entry.room.materials, scene.scenes[0].room.materials, `scene "${entry.id}" has its own room materials`);
    assert.deepEqual(walkingArea(entry.room), { minX: -2.5, maxX: 2.5, minZ: -2.5, maxZ: 2.5 });
    for (const item of itemsOf(entry)) {
      const [x, y, z] = item.position;
      const name = `${item.id ?? 'a piece of furniture'} in scene "${entry.id}"`;
      assert.ok(Math.abs(x) <= 2.5 && Math.abs(z) <= 2.5, `${name} is outside the walls`);
      assert.ok(y > 0 && y < 2.8, `${name} is below the floor or above the ceiling`);
    }
  }
});

test('the kitchen: a tiled floor, plaster walls and ceiling, wood cabinets and metal fittings', () => {
  const { materials, furniture } = scene.scenes[0].room;
  assert.equal(materials.floor.texture, 'tiles');
  assert.equal(materials.walls.texture, 'plaster');
  assert.equal(materials.ceiling.texture, 'plaster');
  assert.match(materials.walls.color, /^#f[0-9a-f]{5}$/i, 'the walls are light');
  const textures = new Set(furniture.map((item) => item.material?.texture).filter(Boolean));
  for (const texture of ['wood', 'metal', 'tiles']) assert.ok(textures.has(texture), `no ${texture} furniture`);
  assert.ok(furniture.length > 50, `${furniture.length} pieces: it's a sparse kitchen`);
});

test('the kitchen has a fridge, a microwave, a sink, a stove with four knobs, a clock, a poster and a smoke detector', () => {
  const { furniture } = scene.scenes[0].room;
  const find = (predicate) => furniture.filter(predicate);
  const sized = (size) => (item) => item.size.every((n, k) => Math.abs(n - size[k]) < 1e-9);
  assert.equal(find(sized([0.7, 1.8, 0.65])).length, 1, 'the fridge');
  assert.equal(find(sized([0.46, 0.28, 0.34])).length, 1, 'the microwave');
  assert.equal(find(sized([0.4, 0.02, 0.4])).length, 1, 'the sink');
  assert.equal(find((item) => item.shape === 'cylinder' && item.rotation?.[0] === 90 && item.position[1] === 0.75).length, 4, 'four knob bases on the stove');
  assert.equal(find((item) => item.shape === 'cylinder' && item.rotation?.[0] === 90 && item.size[0] > 0.3 && item.position[1] > 2).length, 2, 'the clock and its rim');
  const [header] = find((item) => item.size[0] === 0.46 && item.size[1] === 0.1);
  assert.deepEqual(header.material.texture, { text: 'FIRE SAFETY: P.A.S.S.', background: '#c62828', color: '#ffffff', aspect: 4.6 }, 'the poster has a red header with its title');
  assert.equal(header.size[0] / header.size[1], header.material.texture.aspect, 'the title is not stretched');
  assert.ok(find((item) => item.position[2] <= -2.48 && item.size[1] === 0.64).length === 1, 'the poster');
  assert.ok(find((item) => item.material?.color === '#2e7d32').length === 1, 'the green square on the poster');
  assert.equal(objectIn('small-fire', 'smoke-detector').position[1], 2.78, 'the smoke detector is on the ceiling');
  assert.equal(objectIn('small-fire', 'smoke-detector').abilities, undefined, 'the smoke detector is scenery');
});

test('the exit sign over the door is green, and it glows', () => {
  const { furniture } = scene.scenes[0].room;
  const door = furniture.find((item) => item.size[1] === 2.05);
  const sign = furniture.find((item) => item.glow?.color === '#35e07a');
  assert.ok(sign, 'no glowing green exit sign');
  assert.equal(sign.material.color, '#1fbf5b');
  assert.ok(sign.material.emissive && sign.material.emissiveIntensity >= 1, 'the sign is emissive');
  assert.ok(sign.position[1] > door.position[1] + door.size[1] / 2, 'the sign is above the door');
  assert.ok(Math.abs(sign.position[2] - door.position[2]) < 0.1, 'the sign is over the door');
});

test('the light: daylight ambient, a ceiling light, and only a light fog', () => {
  for (const entry of scene.scenes) {
    assert.equal(entry.atmosphere.ambient.intensity, 1);
    assert.match(entry.atmosphere.ambient.color, /^#f[0-9a-f]{5}$/i, 'warm daylight');
    assert.ok(entry.atmosphere.fog.density > 0 && entry.atmosphere.fog.density <= 0.06, `fog density ${entry.atmosphere.fog.density} isn't light`);
    assert.equal(entry.lighting, undefined, 'the default light would add to the scene\'s own');
    const [ceiling] = entry.lights;
    assert.equal(ceiling.follow, undefined);
    assert.equal(ceiling.flicker, undefined, 'the ceiling light is steady');
    assert.ok(ceiling.position[1] > 2.2 && ceiling.position[1] < 2.8, 'the ceiling light is under the ceiling');
    assert.ok(ceiling.distance >= 8, 'the ceiling light reaches the whole room');
  }
});

test('each fire has an orange light, flickering by 0.35, that follows it', () => {
  const followed = { 'small-fire': ['bin-fire-base'], 'grease-fire': ['pan-flame-outer'], 'electrical-fire': ['socket-fire-live', 'socket-fire-base'] };
  for (const id of IDS) {
    const lights = sceneById(id).lights.filter((light) => light.follow !== undefined);
    assert.deepEqual(lights.map((light) => light.follow), followed[id], `scene "${id}"`);
    for (const light of lights) {
      assert.ok(hasObject(id, light.follow), `${light.follow} isn't in scene "${id}"`);
      assert.equal(light.type, 'point');
      assert.equal(light.flicker.amount, 0.35);
      assert.ok(light.flicker.amount <= MAX_FLICKER && light.flicker.speed <= 3);
      assert.match(light.color, /^#ff[6-9][0-9a-f]{3}$/i, 'orange');
      assert.ok(light.offset[1] > 0, 'the light is above the fire, so it lights the walls and not the inside of the object');
    }
  }
});

test('a light dims as its fire is put out: it follows what the extinguisher uses, or what is hidden when the fire goes out', () => {
  // Small fire: the base is used, so its progress dims the light. Electrical: the same, and the live fire's light goes off when it is hidden.
  assert.ok(objectIn('small-fire', 'bin-fire-base').abilities.use);
  assert.ok(objectIn('electrical-fire', 'socket-fire-base').abilities.use);
  assert.equal(objectIn('electrical-fire', 'socket-fire-live').hidden, undefined, 'the live fire shows at the start, so its light is on');
  assert.equal(objectIn('electrical-fire', 'socket-fire-base').hidden, true, 'the other fire is hidden, so its light is off');
  // Grease fire: the pan is covered, not used, so the light follows the outer flame, which main.js hides.
  assert.equal(objectIn('grease-fire', 'pan-flame-outer').abilities, undefined);
  assert.notEqual(objectIn('grease-fire', 'pan-flame-outer').hidden, true);
});

test('the fire is not a solid shape: its layers are tiny invisible anchors, with halos that shrink layer by layer', () => {
  const fires = { 'small-fire': 'bin', 'grease-fire': 'pan', 'electrical-fire': 'socket' };
  for (const [sceneId, name] of Object.entries(fires)) {
    const layers = ['outer', 'middle', 'inner'].map((part) => objectIn(sceneId, `${name}-flame-${part}`));
    for (const layer of layers) {
      assert.equal(layer.shape, 'sphere', layer.id);
      assert.ok(Math.max(...layer.size) <= 0.02, `${layer.id} is a solid shape: ${layer.size}`);
      assert.equal(layer.material.opacity, 0, `${layer.id} shows`);
      assert.equal(layer.abilities, undefined, `${layer.id} can be targeted`);
      assert.notEqual(layer.hidden, true, `${layer.id} starts hidden, so it has no halo`);
    }
    const [outer, middle, inner] = layers;
    assert.ok(outer.glow.size > middle.glow.size && middle.glow.size > inner.glow.size, 'the halos shrink inward');
    assert.ok(outer.position[1] > middle.position[1] && middle.position[1] > inner.position[1], 'the layers are stacked');
    // The solid flame shapes and the pulsing tips are gone: the flame effect flickers on its own.
    const solid = sceneById(sceneId).objects.filter(({ id, size }) => id.includes('-flame-') && Math.max(...size) > 0.02);
    assert.deepEqual(solid.map(({ id }) => id), []);
    assert.equal(hasObject(sceneId, `${name}-flame-tip-a`) || hasObject(sceneId, `${name}-flame-tip-b`), false);
    const smoke = objectIn(sceneId, `${name}-smoke`);
    assert.equal(smoke.material.opacity, 0, 'the smoke anchor is invisible');
    assert.ok(Math.max(...smoke.size) <= 0.02);
  }
});

test('each fire is the SDK\'s flame effect: three emitters, tall and warm, shorter and paler, and a small white-yellow core', () => {
  const stands = { 'small-fire': ['bin-fire-base'], 'grease-fire': ['pan-flame-inner'], 'electrical-fire': ['socket-fire-live', 'socket-fire-base'] };
  const scales = { 'small-fire': 1, 'grease-fire': 0.75, 'electrical-fire': 0.6 };
  for (const id of IDS) {
    const flameEmitters = sceneById(id).particles.filter((particle) => particle.kind === 'flame');
    assert.deepEqual([...new Set(flameEmitters.map((emitter) => emitter.at))], stands[id], `scene "${id}"`);
    for (const at of stands[id]) {
      assert.ok(hasObject(id, at), `${at} isn't in scene "${id}"`);
      const [outer, middle, core] = flameEmitters.filter((emitter) => emitter.at === at);
      assert.ok(outer.size > middle.size && middle.size > core.size, 'tall, shorter, small');
      assert.ok(Math.abs(outer.size - 0.7 * scales[id]) < 0.002, `the outer flame is ${outer.size} m`);
      assert.deepEqual([outer.count, middle.count, core.count], [7, 5, 4]);
      assert.equal(outer.color, undefined, 'the outer flame has the flame\'s own colours');
      assert.ok(core.color > middle.color, 'the core is the palest');
    }
  }
});

test('the flame dies with the fire: on the object the extinguisher uses, or on what main.js hides when the pan is covered', () => {
  // Small and electrical fires: the base is used, so the flame shrinks with progress, and goes out when it is hidden.
  assert.ok(objectIn('small-fire', 'bin-fire-base').abilities.use);
  assert.ok(objectIn('electrical-fire', 'socket-fire-base').abilities.use);
  assert.equal(objectIn('electrical-fire', 'socket-fire-live').hidden, undefined, 'the live fire\'s flame shows at the start');
  assert.equal(objectIn('electrical-fire', 'socket-fire-base').hidden, true, 'the other flame is out until the power is off');
  // The grease fire has no use: its flame is on a layer that main.js hides when the pan is covered.
  assert.equal(objectIn('grease-fire', 'pan-flame-inner').abilities, undefined);
  assert.notEqual(objectIn('grease-fire', 'pan-flame-inner').hidden, true);
});

test('particles: embers and smoke rise from the flames, smoke lingers at its own anchor, and spray comes only while squeezing', () => {
  for (const [sceneId, name] of [['small-fire', 'bin'], ['grease-fire', 'pan'], ['electrical-fire', 'socket']]) {
    const particles = sceneById(sceneId).particles;
    assert.deepEqual(particles.filter((p) => p.kind === 'embers').map((p) => p.at), [`${name}-flame-middle`]);
    assert.deepEqual(particles.filter((p) => p.kind === 'smoke').map((p) => p.at), [`${name}-flame-outer`, `${name}-smoke`]);
    for (const particle of particles) assert.ok(hasObject(sceneId, particle.at), `${particle.at} isn't in scene "${sceneId}"`);
  }
  assert.deepEqual(sceneById('small-fire').particles.filter((p) => p.kind === 'spray'), [{ kind: 'spray', at: 'bin-fire-base', whileUsed: true, count: 90, rate: 70, color: '#f4f8ff' }]);
  assert.equal(sceneById('electrical-fire').particles.find((p) => p.kind === 'spray').at, 'socket-fire-base');
  assert.equal(sceneById('electrical-fire').particles.find((p) => p.kind === 'spray').whileUsed, true);
  assert.equal(sceneById('grease-fire').particles.some((p) => p.kind === 'spray'), false, 'the grease fire is smothered, not sprayed');
  for (const entry of scene.scenes) assert.ok(entry.particles.every((p) => p.count <= 300));
});

/** An extinguisher object: not its pin, and not its label band. */
const isExtinguisher = ({ id }) => id.includes('extinguisher') && id !== 'extinguisher-pin' && !id.endsWith('-band');

/** How bright a #rrggbb colour is, from 0 to 1. */
const brightness = (hex) => [1, 3, 5].reduce((sum, k) => sum + parseInt(hex.slice(k, k + 2), 16), 0) / (3 * 255);

test('every extinguisher is one cylinder: red for water, near-black for carbon dioxide', () => {
  const found = [];
  for (const entry of scene.scenes) {
    for (const object of entry.objects.filter(isExtinguisher)) {
      found.push(`${entry.id}/${object.id}`);
      assert.equal(object.shape, 'cylinder', object.id);
      assert.deepEqual(object.size, [0.16, 0.5, 0.16]);
      if (object.id.startsWith('carbon-dioxide')) assert.ok(brightness(object.material.color) < 0.2, `${object.material.color} isn't near-black`);
      else assert.equal(object.material.color, '#d32f2f', 'red');
    }
  }
  assert.deepEqual(found, [
    'small-fire/water-extinguisher-mount',
    'small-fire/water-extinguisher',
    'grease-fire/water-extinguisher',
    'grease-fire/wet-chemical-extinguisher',
    'electrical-fire/carbon-dioxide-extinguisher-mount',
    'electrical-fire/carbon-dioxide-extinguisher',
    'electrical-fire/water-extinguisher',
  ]);
});

test('extinguisher signs have their words drawn on them: WATER on red, CO2 on black, WET CHEMICAL on yellow', () => {
  const textures = (id) => sceneById(id).room.furniture.filter((item) => item.size[0] === 0.03 && item.size[1] === 0.22 && item.size[2] === 0.44).map((sign) => sign.material.texture);
  const water = { text: 'WATER', background: '#c62828', color: '#ffffff', aspect: 2 };
  const co2 = { text: 'CO2', background: '#1b1b1b', color: '#ffffff', aspect: 2 };
  const wetChemical = { text: 'WET CHEMICAL', background: '#f9a825', color: '#212121', aspect: 2 };
  assert.deepEqual(textures('small-fire'), [water]);
  assert.deepEqual(textures('grease-fire'), [water, wetChemical]);
  assert.deepEqual(textures('electrical-fire'), [co2, water]);
  // The plate is 0.44 m wide and 0.22 m tall, so a picture with an aspect of 2 isn't stretched.
  for (const id of IDS) for (const sign of sceneById(id).room.furniture.filter((item) => item.material?.texture?.text)) {
    if (sign.size[2] === 0.44) assert.equal(sign.size[2] / sign.size[1], sign.material.texture.aspect, sign.material.texture.text);
  }
});

test('every extinguisher has a label band round its body: cream for water, black for carbon dioxide, yellow for wet chemical', () => {
  const colours = { water: '#f3ead2', 'carbon-dioxide': '#050505', 'wet-chemical': '#f9d71c' };
  const bands = [];
  for (const entry of scene.scenes) {
    for (const extinguisher of entry.objects.filter(isExtinguisher)) {
      // The picked-up extinguisher appears where the mounted one was, so only the one on the wall has a band.
      if (extinguisher.hidden === true) {
        assert.equal(hasObject(entry.id, `${extinguisher.id}-band`), false, `${extinguisher.id} starts hidden, so it has no band to show`);
        continue;
      }
      const type = extinguisher.id.replace(/-extinguisher.*$/, '');
      const ring = objectIn(entry.id, `${extinguisher.id}-band`);
      bands.push(`${entry.id}/${ring.id}`);
      assert.equal(ring.shape, 'cylinder', ring.id);
      assert.equal(ring.material.color, colours[type], ring.id);
      assert.ok(ring.size[1] <= 0.08, `${ring.id} isn't thin`);
      assert.ok(ring.size[0] > extinguisher.size[0] && ring.size[0] < extinguisher.size[0] * 1.2, `${ring.id} isn't a ring a little wider than the body`);
      assert.deepEqual([ring.position[0], ring.position[2]], [extinguisher.position[0], extinguisher.position[2]], `${ring.id} isn't round the body`);
      assert.ok(ring.position[1] > extinguisher.position[1] - extinguisher.size[1] / 2 && ring.position[1] < extinguisher.position[1] + extinguisher.size[1] / 2, `${ring.id} isn't on the body`);
      assert.equal(ring.abilities, undefined, `${ring.id} can be targeted`);
      assert.notEqual(ring.hidden, true);
    }
  }
  assert.deepEqual(bands, [
    'small-fire/water-extinguisher-mount-band',
    'grease-fire/water-extinguisher-band',
    'grease-fire/wet-chemical-extinguisher-band',
    'electrical-fire/carbon-dioxide-extinguisher-mount-band',
    'electrical-fire/water-extinguisher-band',
  ]);
  const body = objectIn('electrical-fire', 'carbon-dioxide-extinguisher').material.color;
  assert.ok(brightness(body) - brightness(colours['carbon-dioxide']) > 0.1, 'the black band shows on the body');
});

test('extinguisher stations: a bracket, a type sign above and a hose beside, and they stay on the wall', () => {
  const words = { 'small-fire': ['WATER'], 'grease-fire': ['WATER', 'WET CHEMICAL'], 'electrical-fire': ['CO2', 'WATER'] };
  for (const id of IDS) {
    const { furniture } = sceneById(id).room;
    const signs = furniture.filter((item) => item.size[0] === 0.03 && item.size[1] === 0.22 && item.size[2] === 0.44);
    assert.deepEqual(signs.map((sign) => sign.material.texture.text), words[id], `scene "${id}"`);
    for (const sign of signs) {
      const z = sign.position[2];
      const near = (item) => Math.abs(item.position[2] - z) < 0.2;
      assert.ok(sign.position[1] > 1 + 0.15, 'the sign is above the extinguisher, which ends at 1 m');
      assert.equal(furniture.filter((item) => near(item) && item.size[0] === 0.03 && item.size[1] === 0.56).length, 1, 'a back plate');
      assert.equal(furniture.filter((item) => near(item) && item.size[0] === 0.12 && item.size[1] === 0.03).length, 2, 'two straps');
      const hose = furniture.filter((item) => item.shape === 'cylinder' && item.size[1] === 0.55 && Math.abs(item.position[2] - (z - 0.13)) < 1e-9);
      assert.equal(hose.length, 1, 'a hose beside the extinguisher');
      assert.ok(Math.abs(hose[0].position[2] - z) > 0.1, 'the hose is beside it, not behind it');
    }
  }
  // The carbon dioxide station has a horn at the end of its hose: a wide cylinder, where the others have a nozzle.
  const horns = sceneById('electrical-fire').room.furniture.filter((item) => item.shape === 'cylinder' && item.size[0] === 0.09 && item.size[1] === 0.16);
  assert.equal(horns.length, 1);
  assert.equal(sceneById('small-fire').room.furniture.filter((item) => item.shape === 'cylinder' && item.size[0] === 0.09).length, 0, 'a water extinguisher has no horn');
  // Stations hold the wall: nothing on them blocks the door, which starts at z = 0.45.
  for (const id of IDS) for (const item of sceneById(id).room.furniture.filter((f) => f.position[0] > 2.4 && f.position[2] < 0.5 && f.position[1] < 1.5 && f.size[1] < 1)) assert.ok(item.position[2] + item.size[2] / 2 < 0.45 + 1e-9, 'a station reaches the door');
});

test('the aiming label names the type of each extinguisher', () => {
  const small = createAbilityState(sceneById('small-fire'));
  const grease = createAbilityState(sceneById('grease-fire'));
  const electrical = createAbilityState(sceneById('electrical-fire'));
  assert.equal(labelOf(grease, 'water-extinguisher'), 'Water extinguisher: pinch and hold to pick up');
  assert.equal(labelOf(electrical, 'water-extinguisher'), 'Water extinguisher: pinch and hold to pick up');
  assert.equal(labelOf(electrical, 'carbon-dioxide-extinguisher'), 'Carbon dioxide extinguisher: pinch and hold to pick up');
  assert.equal(labelOf(grease, 'wet-chemical-extinguisher'), 'Wet chemical extinguisher: pinch to read');
  assert.equal(labelOf(electrical, 'carbon-dioxide-extinguisher-mount'), 'Carbon dioxide extinguisher mount: pinch to read');
  assert.equal(labelOf(small, 'water-extinguisher'), 'Water extinguisher: pinch and hold to pick up');
});

test('the pin: a gold ring that is pulled toward the player, which opens it', () => {
  for (const id of ['small-fire', 'electrical-fire']) {
    const pinObject = objectIn(id, 'extinguisher-pin');
    assert.deepEqual(pinObject.abilities, { pull: { hint: 'Pinch the pin and pull it toward you.' }, open: { slide: [-0.15, 0, 0] } });
    assert.equal(pinObject.material.color, '#ffc107', 'gold');
    assert.ok(pinObject.size[1] < pinObject.size[0] / 4, 'a flat ring');
    const mount = sceneById(id).objects.find((object) => object.id.endsWith('-extinguisher-mount'));
    assert.ok(Math.abs(pinObject.position[2] - mount.position[2]) < 1e-9);
    assert.ok(pinObject.position[1] > mount.position[1] + mount.size[1] / 2, 'the pin is on the extinguisher\'s top');
    const state = createAbilityState(sceneById(id));
    assert.equal(labelOf(state, 'extinguisher-pin'), 'Extinguisher pin: pinch and pull toward you');
    assert.equal(labelOf(state, 'extinguisher-pin', 'touch'), 'Extinguisher pin: press and drag down to pull');
    assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'extinguisher-pin')), [
      ['hint:shown', { id: 'extinguisher-pin', text: 'Pinch the pin and pull it toward you.', kind: 'pull' }],
    ], 'a tap only says how to pull');
  }
});

test('the fire\'s target is its base, and the label says so', () => {
  const state = createAbilityState(sceneById('small-fire'));
  assert.equal(labelOf(state, 'bin-fire-base'), 'Bin fire base: pinch to read');
  pullPinAndPickUp(state, 'water-extinguisher-mount', 'water-extinguisher');
  assert.equal(labelOf(state, 'bin-fire-base'), 'Bin fire base: keep pinching to use the water extinguisher');
  assert.equal(labelOf(state, 'bin-fire-base', 'touch'), 'Bin fire base: press and hold to use the water extinguisher');
  // A tap, rather than a hold, shows the tip.
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'bin-fire-base')), [
    ['hint:shown', { id: 'bin-fire-base', text: 'Aim at the base of the fire, then squeeze and sweep.', kind: 'clue' }],
  ]);
});

test('the stove knob and the breaker switch are twisted, and the breaker cover is pulled', () => {
  const grease = createAbilityState(sceneById('grease-fire'));
  const electrical = createAbilityState(sceneById('electrical-fire'));
  assert.equal(labelOf(grease, 'stove-knob'), 'Stove knob: pinch and twist');
  assert.equal(labelOf(electrical, 'breaker-switch'), 'Breaker switch: pinch and twist');
  assert.equal(labelOf(electrical, 'breaker-cover'), 'Breaker cover: pinch and pull toward you');
  assert.deepEqual(objectIn('electrical-fire', 'breaker-cover').abilities, { pull: { hint: 'Pinch the cover and pull it toward you.' }, open: { slide: [0, 0, 0.35] } });
  assert.deepEqual(objectIn('electrical-fire', 'breaker-switch').abilities, { turn: { steps: 4, axis: 'x' } });
  assert.deepEqual(objectIn('grease-fire', 'stove-knob').abilities, { turn: { steps: 4 } });
  assert.equal(labelOf(grease, 'pan'), 'Pan: takes the fire blanket or pan lid');
  handleGesture(grease, 'held', 'pan-lid');
  assert.equal(labelOf(grease, 'pan'), 'Pan: pinch to give the pan lid');
});

test('small fire: only the pin, the fire\'s base and the jug can be targeted at the start, and the extinguisher can be picked up once the pin is pulled', () => {
  const state = createAbilityState(sceneById('small-fire'));
  assert.deepEqual(targetableIds(state), ['extinguisher-pin', 'bin-fire-base', 'water-jug']);
  const mount = objectIn('small-fire', 'water-extinguisher-mount');
  assert.equal(mount.abilities, undefined);
  const held = objectIn('small-fire', 'water-extinguisher');
  assert.equal(held.hidden, true);
  assert.deepEqual(held.abilities, { pickUp: true });
  assert.deepEqual(held.position, mount.position, 'the extinguisher appears where the mounted one was');
  assert.deepEqual(eventsOf(pullPinAndPickUp(state, 'water-extinguisher-mount', 'water-extinguisher')), [['object:picked', { id: 'water-extinguisher' }]]);
});

test('small fire: the base takes 4 seconds of the extinguisher, with a sweep, and the progress is there to shrink the flames by', () => {
  assert.deepEqual(objectIn('small-fire', 'bin-fire-base').abilities, {
    use: { items: ['water-extinguisher'], seconds: 4, sweep: true, wrongHint: 'A jug of water is not enough. Use the extinguisher by the door.' },
    clue: { text: 'Aim at the base of the fire, then squeeze and sweep.' },
  });
  const state = createAbilityState(sceneById('small-fire'));
  pullPinAndPickUp(state, 'water-extinguisher-mount', 'water-extinguisher');
  assert.deepEqual(eventsOf(handleGesture(state, 'held', 'bin-fire-base')), []);
  const { events, completedAt } = squeeze(state, 'bin-fire-base');
  assert.ok(completedAt >= 3900 && completedAt <= 4100, `the fire went out after ${completedAt} ms, not 4 seconds`);
  assert.deepEqual(events.at(-1), ['object:completed', { id: 'bin-fire-base', item: 'water-extinguisher' }]);
  const progress = events.filter(([name]) => name === 'object:used').map(([, detail]) => detail.progress);
  assert.ok(progress.some((p) => p > 0 && p < 1 / 3) && progress.some((p) => p > 1 / 3 && p < 2 / 3) && progress.some((p) => p > 2 / 3 && p < 1));
});

test('small fire: the water jug is rejected with a calm hint, which the report counts as a mistake', () => {
  const state = createAbilityState(sceneById('small-fire'));
  assert.deepEqual(eventsOf(handleGesture(state, 'held', 'water-jug')), [['object:picked', { id: 'water-jug' }]]);
  const hint = 'A jug of water is not enough. Use the extinguisher by the door.';
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'bin-fire-base')), [
    ['object:rejected', { id: 'bin-fire-base', item: 'water-jug', hint }],
    ['hint:shown', { id: 'bin-fire-base', text: hint, kind: 'rejected' }],
  ]);
});

test('grease fire: the pan, the lid, the blanket, the jug, the knob and the two extinguishers can be targeted', () => {
  const state = createAbilityState(sceneById('grease-fire'));
  assert.deepEqual(targetableIds(state), ['pan', 'fire-blanket', 'pan-lid', 'water-jug', 'stove-knob', 'water-extinguisher', 'wet-chemical-extinguisher']);
  assert.equal(hasObject('grease-fire', 'extinguisher-pin'), false, 'there is no pin to pull: this extinguisher is the wrong choice');
});

test('grease fire: the pan takes the lid or the blanket, and rejects the water jug and the water extinguisher with a calm hint', () => {
  const hint = 'Water makes grease fires spread. Smother it with the lid or the fire blanket.';
  assert.deepEqual(objectIn('grease-fire', 'pan').abilities, { accept: { accepts: ['fire-blanket', 'pan-lid'], hint } });
  for (const wrong of ['water-jug', 'water-extinguisher']) {
    const state = createAbilityState(sceneById('grease-fire'));
    handleGesture(state, 'held', wrong);
    assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'pan')), [
      ['object:rejected', { id: 'pan', item: wrong, hint }],
      ['hint:shown', { id: 'pan', text: hint, kind: 'rejected' }],
    ], wrong);
  }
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
  assert.ok(knob.size[1] > knob.size[0], 'the knob is upright, so a quarter turn shows it off');
  const state = createAbilityState(sceneById('grease-fire'));
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'stove-knob')), [['object:turned', { id: 'stove-knob', value: 1 }]]);
});

test('the wrong choice in each scenario: the jug, and in the other two the water extinguisher', () => {
  for (const id of IDS) assert.deepEqual(objectIn(id, 'water-jug').abilities, { pickUp: true }, `scene "${id}"`);
  for (const id of ['grease-fire', 'electrical-fire']) assert.deepEqual(objectIn(id, 'water-extinguisher').abilities, { pickUp: true }, `scene "${id}"`);
});

test('electrical fire: at the start, only the carbon dioxide mount, its pin, the water extinguisher, the breaker cover, the live fire and the jug can be targeted', () => {
  const state = createAbilityState(sceneById('electrical-fire'));
  assert.deepEqual(targetableIds(state), ['carbon-dioxide-extinguisher-mount', 'extinguisher-pin', 'water-extinguisher', 'breaker-cover', 'socket-fire-live', 'water-jug']);
  for (const id of ['fire-blanket', 'pan', 'pan-lid', 'stove-knob']) assert.equal(objectIn('electrical-fire', id).abilities, undefined, `${id} is scenery here`);
});

test('electrical fire: the carbon dioxide extinguisher has its own pin and a black sign, and tapping it on the wall says what it is', () => {
  const clue = 'Carbon dioxide extinguisher: safe on electrical fires.';
  const mount = objectIn('electrical-fire', 'carbon-dioxide-extinguisher-mount');
  const held = objectIn('electrical-fire', 'carbon-dioxide-extinguisher');
  assert.deepEqual(mount.abilities, { clue: { text: clue } });
  assert.equal(held.hidden, true);
  assert.deepEqual(held.abilities, { pickUp: true, clue: { text: clue } });
  assert.deepEqual(held.position, mount.position, 'the extinguisher appears where the mounted one was');

  const state = createAbilityState(sceneById('electrical-fire'));
  assert.deepEqual(eventsOf(handleGesture(state, 'tapped', 'carbon-dioxide-extinguisher-mount')), [
    ['hint:shown', { id: 'carbon-dioxide-extinguisher-mount', text: clue, kind: 'clue' }],
  ]);
  pullPinAndPickUp(state, 'carbon-dioxide-extinguisher-mount', 'carbon-dioxide-extinguisher');
  assert.equal(state.held, 'carbon-dioxide-extinguisher');
  assert.ok(!targetableIds(state).includes('carbon-dioxide-extinguisher'));
});

test('electrical fire: the breaker cover slides clear of a switch that lies flat when it is off', () => {
  const cover = objectIn('electrical-fire', 'breaker-cover');
  const lever = objectIn('electrical-fire', 'breaker-switch');
  assert.equal(lever.hidden, true, 'the switch starts behind the cover');
  assert.ok(lever.size[1] > lever.size[0] && lever.size[1] > lever.size[2], 'the switch is upright, so a quarter turn lays it flat');

  // Closed, the cover is over the switch. Open, it has slid off the switch's target, and still inside the room.
  const half = cover.size[2] / 2;
  assert.ok(Math.abs(lever.position[2] - cover.position[2]) + 0.1 <= half, 'the closed cover is over the switch');
  assert.ok(Math.abs(lever.position[1] - cover.position[1]) + 0.1 <= cover.size[1] / 2, 'the closed cover is over the switch');
  assert.ok(cover.position[2] + 0.35 - half >= lever.position[2] + MIN_TARGET_SIZE / 2, 'the open cover still blocks the switch');
  assert.ok(cover.position[2] + 0.35 + half <= 2.5, 'the open cover goes through the wall');

  const state = createAbilityState(sceneById('electrical-fire'));
  assert.ok(!targetableIds(state).includes('breaker-switch'), 'the switch can\'t be targeted before the cover opens');
  assert.deepEqual(eventsOf(applyAction(state, 'open', 'breaker-cover')), [['object:opened', { id: 'breaker-cover' }]]);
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
  pullPinAndPickUp(state, 'carbon-dioxide-extinguisher-mount', 'carbon-dioxide-extinguisher');
  assert.deepEqual(eventsOf(handleGesture(state, 'held', 'socket-fire-live')), [['hint:shown', { id: 'socket-fire-live', text: hint, kind: 'clue' }]]);
  const { events } = squeeze(state, 'socket-fire-live', 6000);
  assert.deepEqual(events, []);
  assert.equal(state.objects.get('socket-fire-live').progress, 0);
});

test('electrical fire: with the power off, the fire takes 4 seconds of carbon dioxide, and both kinds of water are rejected with a calm hint', () => {
  const live = objectIn('electrical-fire', 'socket-fire-live');
  const fire = objectIn('electrical-fire', 'socket-fire-base');
  const wrongHint = 'Never use water on an electrical fire.';
  assert.equal(fire.hidden, true, 'the fire to put out starts hidden, until main.js swaps it in');
  assert.deepEqual(fire.abilities, {
    use: { items: ['carbon-dioxide-extinguisher'], seconds: 4, sweep: true, wrongHint },
    clue: { text: 'Aim at the base of the fire, then squeeze and sweep.' },
  });
  const lookOf = ({ shape, size, position, material }) => ({ shape, size, position, material });
  assert.deepEqual(lookOf(fire), lookOf(live), 'the two fires look the same, in the same place');
  const socket = sceneById('electrical-fire').room.furniture.find((item) => item.material?.color === '#f5f5f5');
  const [dx, dy, dz] = fire.position.map((value, axis) => value - socket.position[axis]);
  assert.ok(Math.hypot(dx, dy, dz) < 0.25, 'the fire is at the wall socket');

  const state = createAbilityState(sceneById('electrical-fire'));
  pullPinAndPickUp(state, 'carbon-dioxide-extinguisher-mount', 'carbon-dioxide-extinguisher');
  switchPowerOff(state);
  assert.ok(targetableIds(state).includes('socket-fire-base'));
  assert.ok(!targetableIds(state).includes('socket-fire-live'));
  assert.deepEqual(eventsOf(handleGesture(state, 'held', 'socket-fire-base')), [], 'holding the extinguisher on the fire starts the use');
  const { events, completedAt } = squeeze(state, 'socket-fire-base');
  assert.ok(completedAt >= 3900 && completedAt <= 4100, `the fire went out after ${completedAt} ms, not 4 seconds`);
  assert.deepEqual(events.at(-1), ['object:completed', { id: 'socket-fire-base', item: 'carbon-dioxide-extinguisher' }]);
  assert.ok(events.some(([name, detail]) => name === 'object:used' && detail.progress > 2 / 3 && detail.progress < 1), 'there is progress to shrink the flames by');

  for (const wrong of ['water-jug', 'water-extinguisher']) {
    const water = createAbilityState(sceneById('electrical-fire'));
    handleGesture(water, 'held', wrong);
    switchPowerOff(water);
    assert.deepEqual(eventsOf(handleGesture(water, 'tapped', 'socket-fire-base')), [
      ['object:rejected', { id: 'socket-fire-base', item: wrong, hint: wrongHint }],
      ['hint:shown', { id: 'socket-fire-base', text: wrongHint, kind: 'rejected' }],
    ], wrong);
  }
});

test('sounds: the alarm loops from the smoke detector, and every sound has a caption', () => {
  const expected = {
    'small-fire': ['smoke-alarm', 'fire-crackle', 'extinguisher-hiss', 'pin-click', 'success-chime'],
    'grease-fire': ['smoke-alarm', 'fire-crackle', 'knob-click', 'success-chime'],
    'electrical-fire': ['smoke-alarm', 'fire-crackle', 'extinguisher-hiss', 'pin-click', 'breaker-clunk', 'success-chime'],
  };
  const captions = {
    'smoke-alarm': 'Smoke alarm beeping',
    'fire-crackle': 'Fire crackles',
    'extinguisher-hiss': 'Extinguisher sprays',
    'pin-click': 'The pin clicks out',
    'knob-click': 'The stove knob clicks',
    'breaker-clunk': 'The breaker clunks off',
    'success-chime': 'A chime rings: well done',
  };
  for (const id of IDS) {
    const sounds = sceneById(id).sounds;
    assert.deepEqual(sounds.map((sound) => sound.id), expected[id], `scene "${id}"`);
    for (const sound of sounds) assert.equal(sound.caption, captions[sound.id], `${sound.id} in scene "${id}"`);
    const alarm = sounds[0];
    assert.deepEqual([alarm.at, alarm.loop, alarm.autoplay], ['smoke-detector', true, true]);
    const crackle = sounds[1];
    assert.equal(crackle.loop, true);
    assert.equal(crackle.autoplay, undefined, 'main.js starts the crackle a moment after the alarm, so both captions show');
    assert.deepEqual(sounds.filter((sound) => sound.id === 'extinguisher-hiss').map((sound) => sound.loop), id === 'grease-fire' ? [] : [true], 'the hiss loops while squeezing');
  }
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
      win: 'You cut the power first, then used the carbon dioxide extinguisher, not water.',
      timeout: 'Switch off the power at the breaker box first, then use the carbon dioxide extinguisher.',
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
  assert.deepEqual(scene.addons.timer, { seconds: 90, optional: { label: 'Pressure mode', default: false } });
  assert.deepEqual(checkTimerSettings(scene.addons.timer), { seconds: 90, optional: { label: 'Pressure mode', default: false } });
});
