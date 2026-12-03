// Tests for atmosphere, lights, particles, materials and glow in scene.js:
// what validateScene accepts, and what it reports, and the material helpers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateScene } from '../sdk/space/core/scene-format.js';
import { TEXTURE_PRESETS, resolveMaterial, collectMaterials, materialImages, isPreset } from '../sdk/space/core/materials.js';

/** A valid scene with the given extras on its one entry. */
function sceneWith(extra = {}, room = {}, objects = [{ id: 'candle', shape: 'cylinder', size: [0.05, 0.2, 0.05], position: [0, 1, -1] }]) {
  return { scenes: [{ id: 'hall', title: 'The hall', room: { size: [4, 2.6, 4], ...room }, objects, ...extra }] };
}
const problemsOf = (scene, options) => validateScene(scene, options);
const messageAt = (problems, where) => problems.find((problem) => problem.where.includes(where))?.message;

test('a scene with every atmosphere feature is valid', () => {
  const scene = sceneWith({
    atmosphere: { fog: { color: '#101018', density: 0.1 }, ambient: { color: '#334466', intensity: 0.4 }, vignette: 0.5, grain: true },
    lights: [
      { type: 'point', position: [0, 1.2, -1], color: '#ffb347', intensity: 1.2, distance: 6, castShadow: true, flicker: { amount: 0.3, speed: 2 } },
      { type: 'spot', position: [1, 2.4, 0], target: [0, 0, 0] },
    ],
    particles: [
      { kind: 'dust', area: { min: [-2, 0, -2], max: [2, 2.5, 2] }, count: 80 },
      { kind: 'embers', at: 'candle', count: 30, color: '#ff9a3c', rate: 10 },
      { kind: 'spray', at: 'candle', whileUsed: true },
    ],
  }, {
    materials: { walls: { texture: 'wallpaper', repeat: [4, 2] }, floor: { texture: 'floorboards' }, ceiling: { color: '#cccccc' } },
    furniture: [{ shape: 'box', size: [1, 0.75, 0.6], position: [0, 0.375, -1.4], material: { texture: 'wood', roughness: 0.6, emissive: '#331100', emissiveIntensity: 2, opacity: 0.9 }, glow: { color: '#ffb347' } }],
  }, [{ id: 'candle', shape: 'cylinder', size: [0.05, 0.2, 0.05], position: [0, 1, -1], material: { texture: 'metal' }, glow: { color: '#ffb347', size: 0.5 } }]);
  assert.deepEqual(problemsOf(scene), []);
});

test('atmosphere fields are checked', () => {
  const problems = problemsOf(sceneWith({ atmosphere: { fog: { color: 'red', density: 2 }, vignette: 1.5, grain: 'yes', mist: 1, ambient: { intensity: -1 } } }));
  assert.match(messageAt(problems, 'atmosphere, fog, color'), /must be a color/);
  assert.match(messageAt(problems, 'atmosphere, fog, density'), /from 0 to 1/);
  assert.match(messageAt(problems, 'atmosphere, vignette'), /from 0 to 1/);
  assert.match(messageAt(problems, 'atmosphere, grain'), /true or false/);
  assert.match(messageAt(problems, 'atmosphere, mist'), /isn't a field here/);
  assert.match(messageAt(problems, 'atmosphere, ambient, intensity'), /0 or more/);
  assert.match(problems[0].where, /^scene "hall", atmosphere/);
});

test('fog needs a color and a density', () => {
  const problems = problemsOf(sceneWith({ atmosphere: { fog: {} } }));
  assert.match(messageAt(problems, 'fog, color'), /is needed/);
  assert.match(messageAt(problems, 'fog, density'), /is needed/);
});

test('lights are point or spot, with a position', () => {
  const problems = problemsOf(sceneWith({ lights: [{ type: 'sun' }, { type: 'point', position: [0, 1], intensity: -1, distance: -2 }, 'lamp'] }));
  assert.match(messageAt(problems, 'lights[0], type'), /must be 'point' or 'spot'/);
  assert.match(messageAt(problems, 'lights[0], position'), /is needed/);
  assert.match(messageAt(problems, 'lights[1], position'), /must be \[x, y, z\]/);
  assert.match(messageAt(problems, 'lights[1], intensity'), /0 or more/);
  assert.match(messageAt(problems, 'lights[1], distance'), /metres/);
  assert.match(messageAt(problems, 'lights[2]'), /must be an object/);
  assert.match(messageAt(problemsOf(sceneWith({ lights: {} })), 'lights'), /must be a list/);
});

test('a flicker amount is from 0 to 0.4, and its speed at most 3', () => {
  const light = (flicker) => sceneWith({ lights: [{ type: 'point', position: [0, 1, 0], flicker }] });
  assert.deepEqual(problemsOf(light({ amount: 0.4, speed: 3 })), []);
  assert.deepEqual(problemsOf(light({ amount: 0 })), []);
  assert.match(messageAt(problemsOf(light({ amount: 0.5 })), 'flicker, amount'), /from 0 to 0\.4/);
  assert.match(messageAt(problemsOf(light({ amount: 1 })), 'flicker, amount'), /never off/);
  assert.match(messageAt(problemsOf(light({ speed: 2 })), 'flicker, amount'), /is needed/);
  assert.match(messageAt(problemsOf(light({ amount: 0.2, speed: 8 })), 'flicker, speed'), /never flashes/);
  assert.match(messageAt(problemsOf(light({ amount: 0.2, speed: 0 })), 'flicker, speed'), /above 0/);
  assert.match(messageAt(problemsOf(light('lots')), 'flicker'), /must be an object/);
});

test('at most one light casts shadows', () => {
  const lights = (...flags) => sceneWith({ lights: flags.map((castShadow) => ({ type: 'point', position: [0, 1, 0], castShadow })) });
  assert.deepEqual(problemsOf(lights(true, false, false)), []);
  assert.deepEqual(problemsOf(lights(false, false)), []);
  const problems = problemsOf(lights(true, false, true));
  assert.equal(problems.length, 1);
  assert.equal(problems[0].where, 'scene "hall", lights[2], castShadow');
  assert.match(problems[0].message, /Only one light in a scene may cast shadows/);
});

test('a target is only for spot lights', () => {
  const problems = problemsOf(sceneWith({ lights: [{ type: 'point', position: [0, 1, 0], target: [0, 0, 0] }, { type: 'spot', position: [0, 1, 0], target: [0, 0] }] }));
  assert.match(messageAt(problems, 'lights[0], target'), /only for spot lights/);
  assert.match(messageAt(problems, 'lights[1], target'), /must be \[x, y, z\]/);
});

test('a particle emitter has a kind, a count of at most 300, and an area or an object', () => {
  const area = { min: [0, 0, 0], max: [1, 1, 1] };
  assert.deepEqual(problemsOf(sceneWith({ particles: [{ kind: 'smoke', area, count: 300 }] })), []);
  const problems = problemsOf(sceneWith({
    particles: [
      { kind: 'dusk', area },
      { kind: 'dust', area, count: 301 },
      { kind: 'dust', area, count: 2.5 },
      { kind: 'dust' },
      { kind: 'dust', area, at: 'candle' },
      { kind: 'dust', at: 'candel' },
      { kind: 'dust', area, rate: 0, color: 'blue' },
      { kind: 'dust', area: { min: [2, 0, 0], max: [1, 1, 1] } },
      { kind: 'dust', area: { min: [0, 0, 0] } },
    ],
  }));
  assert.match(messageAt(problems, 'particles[0], kind'), /Did you mean "dust"\?/);
  assert.match(messageAt(problems, 'particles[1], count'), /from 1 to 300/);
  assert.match(messageAt(problems, 'particles[2], count'), /whole number/);
  assert.match(messageAt(problems, 'particles[3]'), /It has neither/);
  assert.match(messageAt(problems, 'particles[4]'), /It has both/);
  assert.match(messageAt(problems, 'particles[5], at'), /Did you mean "candle"\?/);
  assert.match(messageAt(problems, 'particles[6], rate'), /above 0/);
  assert.match(messageAt(problems, 'particles[6], color'), /must be a color/);
  assert.match(messageAt(problems, 'particles[7], area'), /min that is above its max/);
  assert.match(messageAt(problems, 'particles[8], area, max'), /must be \[x, y, z\]/);
});

test('whileUsed needs an object to emit from', () => {
  const area = { min: [0, 0, 0], max: [1, 1, 1] };
  assert.deepEqual(problemsOf(sceneWith({ particles: [{ kind: 'spray', at: 'candle', whileUsed: true }] })), []);
  assert.match(messageAt(problemsOf(sceneWith({ particles: [{ kind: 'spray', area, whileUsed: true }] })), 'whileUsed'), /needs at/);
  assert.match(messageAt(problemsOf(sceneWith({ particles: [{ kind: 'spray', at: 'candle', whileUsed: 1 }] })), 'whileUsed'), /true or false/);
});

test('every texture preset is valid on a shape', () => {
  for (const texture of TEXTURE_PRESETS) {
    const scene = sceneWith({}, {}, [{ id: 'box', shape: 'box', size: [1, 1, 1], position: [0, 1, -1], material: { texture } }]);
    assert.deepEqual(problemsOf(scene), [], texture);
  }
  assert.equal(TEXTURE_PRESETS.length, 8);
});

test('a texture is a preset or a .jpg or .webp in assets/', () => {
  const material = (texture, options) => problemsOf(sceneWith({}, {}, [{ id: 'box', shape: 'box', size: [1, 1, 1], position: [0, 1, -1], material: { texture } }]), options);
  assert.deepEqual(material('assets/stone.jpg'), []);
  assert.deepEqual(material('assets/stone.webp'), []);
  assert.match(messageAt(material('woood'), 'material, texture'), /isn't a texture preset\. Did you mean "wood"\?/);
  assert.match(messageAt(material('assets/stone.png'), 'material, texture'), /must be \.jpg, \.jpeg or \.webp/);
  assert.match(messageAt(material('stone.jpg'), 'material, texture'), /assets\//);
  assert.match(messageAt(material(5), 'material, texture'), /preset name, a path in the app's assets\/ folder .* or a text texture/);
  assert.match(messageAt(material('assets/stone.jpg', { fileExists: () => false }), 'material, texture'), /doesn't exist/);
  assert.deepEqual(material('assets/stone.jpg', { fileExists: () => true }), []);
});

test('material values are checked, and name where they are', () => {
  const material = { texture: 'wood', color: 'brown', roughness: 2, metalness: -1, opacity: 1.5, emissive: 'x', emissiveIntensity: 50, repeat: [0, 2], gloss: 1 };
  const problems = problemsOf(sceneWith({}, {}, [{ id: 'box', shape: 'box', size: [1, 1, 1], position: [0, 1, -1], material }]));
  for (const field of ['color', 'roughness', 'metalness', 'opacity', 'emissive', 'emissiveIntensity', 'repeat']) {
    assert.ok(problems.some((problem) => problem.where === `scene "hall", object "box", material, ${field}`), field);
  }
  assert.match(messageAt(problems, 'material, gloss'), /isn't a field here/);
  assert.match(messageAt(problemsOf(sceneWith({}, {}, [{ id: 'box', shape: 'box', size: [1, 1, 1], position: [0, 1, -1], material: { emissiveIntensity: 2 } }])), 'emissiveIntensity'), /does nothing without emissive/);
  assert.match(messageAt(problemsOf(sceneWith({}, {}, [{ id: 'box', shape: 'box', size: [1, 1, 1], position: [0, 1, -1], material: 'wood' }])), 'material'), /must be an object/);
});

test('room materials are walls, floor and ceiling', () => {
  const problems = problemsOf(sceneWith({}, { materials: { walls: { texture: 'nope' }, roof: {}, floor: { opacity: 3 } } }));
  assert.match(messageAt(problems, 'room.materials, walls, texture'), /isn't a texture preset/);
  assert.match(messageAt(problems, 'room.materials, roof'), /isn't a field here/);
  assert.match(messageAt(problems, 'room.materials, floor, opacity'), /from 0 to 1/);
  assert.match(messageAt(problemsOf(sceneWith({}, { materials: [] })), 'room.materials'), /must be an object/);
});

test('a material is for shapes, not models or hotspots, and replaces color', () => {
  const scene = sceneWith({}, { furniture: [{ model: 'assets/sofa.glb', position: [0, 0, 0], material: { texture: 'fabric' } }] }, [
    { id: 'chest', model: 'assets/chest.glb', position: [0, 0, -1], material: { texture: 'wood' } },
    { id: 'spot', size: [0.3, 0.3, 0.3], position: [0, 1, -1], material: { texture: 'wood' } },
    { id: 'ball', shape: 'sphere', size: [0.1, 0.1, 0.1], position: [0, 1, -1], color: '#ff0000', material: { texture: 'wood' } },
  ]);
  const problems = problemsOf(scene);
  assert.match(messageAt(problems, 'furniture[0], material'), /A model has its own materials/);
  assert.match(messageAt(problems, 'object "chest", material'), /only for shapes/);
  assert.match(messageAt(problems, 'object "spot", material'), /A hotspot is invisible/);
  assert.match(messageAt(problems, 'object "ball", color'), /Use material\.color instead/);
});

test('glow needs a color, and has a size of at most 5 metres', () => {
  const glow = (value) => problemsOf(sceneWith({}, {}, [{ id: 'model', model: 'assets/lamp.glb', position: [0, 1, -1], glow: value }]));
  assert.deepEqual(glow({ color: '#ffffff' }), []);
  assert.deepEqual(glow({ color: '#ffffff', size: 5 }), []);
  assert.match(messageAt(glow({ size: 1 }), 'glow, color'), /is needed/);
  assert.match(messageAt(glow({ color: 'gold' }), 'glow, color'), /must be a color/);
  assert.match(messageAt(glow({ color: '#fff', size: 6 }), 'glow, size'), /up to 5/);
  assert.match(messageAt(glow({ color: '#fff', size: 0 }), 'glow, size'), /above 0/);
  assert.match(messageAt(glow({ color: '#fff', blur: 1 }), 'glow, blur'), /isn't a field here/);
  assert.match(messageAt(glow('big'), 'glow'), /must be an object/);
  const hotspot = problemsOf(sceneWith({}, {}, [{ id: 'spot', size: [0.3, 0.3, 0.3], position: [0, 1, -1], glow: { color: '#fff' } }]));
  assert.deepEqual(hotspot, []);
});

test('resolveMaterial fills in what a material leaves out', () => {
  assert.deepEqual(resolveMaterial(undefined), { texture: null, color: '#9a958c', roughness: 0.85, metalness: 0, emissive: null, emissiveIntensity: 1, opacity: 1, repeat: [1, 1] });
  assert.equal(resolveMaterial({ texture: 'metal' }).metalness, 0.8);
  assert.equal(resolveMaterial({ texture: 'metal', metalness: 0.1 }).metalness, 0.1);
  assert.equal(resolveMaterial({ texture: 'wood' }).color, '#ffffff');
  assert.equal(resolveMaterial({}, { fallbackColor: '#123456' }).color, '#123456');
  assert.deepEqual(resolveMaterial({ repeat: 3 }).repeat, [3, 3]);
  assert.deepEqual(resolveMaterial({ repeat: [4, 2] }, { size: [9, 9] }).repeat, [4, 2]);
  assert.deepEqual(resolveMaterial({}, { size: [4, 2.6] }).repeat, [4, 3]);
  assert.deepEqual(resolveMaterial({}, { size: [0.2, 0.2] }).repeat, [1, 1]);
});

test('collectMaterials and materialImages list every material and the images they need', () => {
  const entry = sceneWith({}, {
    materials: { walls: { texture: 'assets/wall.jpg' }, floor: { texture: 'wood' } },
    furniture: [{ shape: 'box', size: [1, 1, 1], position: [0, 0, 0], material: { texture: 'assets/wall.jpg' } }],
  }, [{ id: 'box', shape: 'box', size: [1, 1, 1], position: [0, 1, -1], material: { texture: 'assets/crate.webp' } }]).scenes[0];
  assert.deepEqual(collectMaterials(entry).map((found) => found.what), ["the room's walls", "the room's floor", 'room.furniture[0]', 'object "box"']);
  assert.deepEqual([...materialImages(entry)], [
    ['assets/wall.jpg', ["the material of the room's walls", 'the material of room.furniture[0]']],
    ['assets/crate.webp', ['the material of object "box"']],
  ]);
  assert.ok(isPreset('brick'));
  assert.ok(!isPreset('assets/a.jpg'));
});
