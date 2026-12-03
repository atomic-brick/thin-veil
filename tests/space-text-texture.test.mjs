// Tests for text textures in materials: { texture: { text, background, color } },
// such as a sign. What validateScene accepts and reports, how the texture is
// resolved, how big its canvas is, and how its text is laid out.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TEXT_ASPECT, MAX_TEXT_LENGTH, MIN_TEXT_ASPECT, TEXT_CANVAS_WIDTH, collectMaterials, isTextTexture, layoutText, materialImages, resolveMaterial,
  resolveTextTexture, textTextureKey, textTextureSize,
} from '../sdk/space/core/materials.js';
import { validateScene } from '../sdk/space/core/scene-format.js';
import { scene as demo } from './fixtures/space-demo/scene.js';

/** A valid scene whose one object is a sign with the given texture. */
function sceneWith(texture, more = {}) {
  return {
    scenes: [{
      id: 'hall',
      title: 'The hall',
      room: { size: [4, 2.6, 4], furniture: [{ shape: 'box', size: [0.03, 0.22, 0.44], position: [1.9, 1.3, 0], material: { texture } }] },
      objects: [{ id: 'sign', shape: 'box', size: [0.03, 0.22, 0.44], position: [1.9, 1.3, 1], material: { texture }, ...more }],
    }],
  };
}
const messageAt = (problems, where) => problems.find((problem) => problem.where === where)?.message;
const OBJECT = 'scene "hall", object "sign", material, texture';

test('a text texture is valid on a piece of furniture and on an object, with only text, or with every field', () => {
  assert.deepEqual(validateScene(sceneWith({ text: 'WATER' })), []);
  assert.deepEqual(validateScene(sceneWith({ text: 'WET CHEMICAL', background: '#f9a825', color: '#212121', aspect: 2 })), []);
  assert.deepEqual(validateScene(sceneWith({ text: 'FIRE SAFETY: P.A.S.S.', background: '#c62828', color: '#ffffff', aspect: 4.6 })), []);
});

test('the text is needed, and is at most 32 characters', () => {
  for (const text of [undefined, '', '   ', 5, null]) {
    const problems = validateScene(sceneWith({ text }));
    assert.match(messageAt(problems, `${OBJECT}, text`), /is needed: the words on the sign, such as 'WATER'/, String(text));
    assert.match(messageAt(problems, 'scene "hall", room.furniture[0], material, texture, text'), /is needed/, 'furniture too');
  }
  assert.deepEqual(validateScene(sceneWith({ text: 'x'.repeat(MAX_TEXT_LENGTH) })), []);
  assert.match(messageAt(validateScene(sceneWith({ text: 'x'.repeat(MAX_TEXT_LENGTH + 1) })), `${OBJECT}, text`), /is 33 characters, and the most is 32/);
});

test('the background and the color are colors', () => {
  const problems = validateScene(sceneWith({ text: 'CO2', background: 'black', color: '#fff0' }));
  assert.match(messageAt(problems, `${OBJECT}, background`), /must be a color/);
  assert.match(messageAt(problems, `${OBJECT}, color`), /must be a color/);
  assert.deepEqual(validateScene(sceneWith({ text: 'CO2', background: '#000', color: '#FFF' })), []);
});

test('the aspect is from 0.5 to 8', () => {
  for (const aspect of [0.4, 9, 'wide', NaN]) assert.match(messageAt(validateScene(sceneWith({ text: 'x', aspect })), `${OBJECT}, aspect`), /from 0\.5 to 8/, String(aspect));
  for (const aspect of [MIN_TEXT_ASPECT, 1, MAX_TEXT_ASPECT]) assert.deepEqual(validateScene(sceneWith({ text: 'x', aspect })), [], String(aspect));
});

test('an unknown field in a text texture is reported, with the closest one', () => {
  const problems = validateScene(sceneWith({ text: 'x', backgroud: '#ffffff', font: 'serif' }));
  assert.match(messageAt(problems, `${OBJECT}, backgroud`), /"backgroud" isn't a field here\. Did you mean "background"\?/);
  assert.match(messageAt(problems, `${OBJECT}, font`), /isn't a field here/);
});

test('a text texture is still not for a model or a hotspot, and a bad texture says what is allowed', () => {
  const hotspot = sceneWith({ text: 'x' });
  hotspot.scenes[0].objects[0] = { id: 'sign', position: [0, 1, 0], size: [0.3, 0.3, 0.1], material: { texture: { text: 'x' } } };
  assert.match(messageAt(validateScene(hotspot), 'scene "hall", object "sign", material'), /only for shapes/);
  assert.match(messageAt(validateScene(sceneWith(['WATER'])), OBJECT), /preset name, a path in the app's assets\/ folder .* or a text texture/);
  assert.match(messageAt(validateScene(sceneWith(7)), OBJECT), /or a text texture/);
});

test('a text texture works in room.materials too', () => {
  const file = sceneWith('plaster');
  file.scenes[0].room.materials = { walls: { texture: { text: 'EXIT', background: '#1fbf5b', color: '#ffffff' } } };
  assert.deepEqual(validateScene(file), []);
  file.scenes[0].room.materials.walls.texture.text = '';
  assert.match(messageAt(validateScene(file), 'scene "hall", room.materials, walls, texture, text'), /is needed/);
});

test('isTextTexture tells an object from a preset name and a path', () => {
  assert.equal(isTextTexture({ text: 'x' }), true);
  for (const value of ['wood', 'assets/a.jpg', undefined, null, 5, ['x']]) assert.equal(isTextTexture(value), false, String(value));
});

test('a text texture is filled in with a white background, dark text and an aspect of 2, and the same sign has the same key', () => {
  assert.deepEqual(resolveTextTexture({ text: 'CO2' }), { text: 'CO2', background: '#ffffff', color: '#111111', aspect: 2 });
  assert.equal(textTextureKey({ text: 'CO2' }), textTextureKey({ text: 'CO2', background: '#ffffff', color: '#111111', aspect: 2 }));
  assert.notEqual(textTextureKey({ text: 'CO2' }), textTextureKey({ text: 'CO2', background: '#000000' }));
  assert.notEqual(textTextureKey({ text: 'CO2' }), textTextureKey({ text: 'WATER' }));
});

test('resolveMaterial keeps a text texture, filled in, with a white tint and a repeat of 1', () => {
  const look = resolveMaterial({ texture: { text: 'WATER', background: '#c62828', color: '#ffffff' } });
  assert.deepEqual(look.texture, { text: 'WATER', background: '#c62828', color: '#ffffff', aspect: 2 });
  assert.equal(look.color, '#ffffff');
  assert.deepEqual(look.repeat, [1, 1]);
  assert.equal(look.roughness, 0.85);
  assert.deepEqual(resolveMaterial({ texture: { text: 'x' }, color: '#ffeeee' }).color, '#ffeeee');
});

test('a text texture is not an image to load: materialImages leaves it out, and collectMaterials lists it', () => {
  const entry = sceneWith({ text: 'WATER' }).scenes[0];
  entry.room.furniture.push({ shape: 'box', size: [1, 1, 1], position: [0, 0.5, 0], material: { texture: 'assets/stone.jpg' } });
  assert.deepEqual([...materialImages(entry).keys()], ['assets/stone.jpg']);
  assert.equal(collectMaterials(entry).filter(({ spec }) => isTextTexture(spec.texture)).length, 2);
});

test('the canvas is at most 512 pixels wide and tall, and its shape follows the aspect', () => {
  assert.equal(TEXT_CANVAS_WIDTH, 512);
  assert.deepEqual(textTextureSize(2), { width: 512, height: 256 });
  assert.deepEqual(textTextureSize(1), { width: 512, height: 512 });
  assert.deepEqual(textTextureSize(4.6), { width: 512, height: 111 });
  assert.deepEqual(textTextureSize(8), { width: 512, height: 64 });
  for (const aspect of [0.1, 0.5, 1, 2, 4.6, 8, 100]) {
    const { width, height } = textTextureSize(aspect);
    assert.ok(width <= 512 && height <= 512 && height >= 64, `aspect ${aspect}: ${width} x ${height}`);
  }
});

/** A stand-in for measureText: every character is 60 px wide at a font size of 100. */
const measure = (line) => line.length * 60;

test('short text goes on one line, as big as the picture allows', () => {
  const { lines, size } = layoutText('CO2', 512, 256, measure);
  assert.deepEqual(lines, ['CO2']);
  // 3 characters are 180 px wide at 100 px, so it is the height that limits the size: 62 percent of 256.
  assert.equal(size, 256 * 0.62);
});

test('long text gets smaller until it fits the width, with a margin', () => {
  const { lines, size } = layoutText('EXTINGUISHERS', 512, 256, measure);
  assert.deepEqual(lines, ['EXTINGUISHERS']);
  assert.ok(size * 0.6 * 13 <= 512 * 0.84 + 1e-9, `${size} px is too wide`);
  assert.ok(size > 40, 'and not smaller than it needs to be');
});

test('text with a space goes on two lines when that makes it bigger', () => {
  const { lines, size } = layoutText('WET CHEMICAL', 512, 256, measure);
  assert.deepEqual(lines, ['WET', 'CHEMICAL']);
  const one = layoutText('WETCHEMICAL', 512, 256, measure).size;
  assert.ok(size > one, `two lines at ${size} px, one at ${one} px`);
  assert.ok(size * 0.6 * 8 <= 512 * 0.84 + 1e-9, 'the longer line fits');
  assert.ok(size * 2 * 1.08 < 256, 'and both lines fit the height');
});

test('text with a space stays on one line when two would not be bigger, such as on a wide, short banner', () => {
  const banner = layoutText('FIRE SAFETY: P.A.S.S.', 512, 111, measure);
  assert.equal(banner.lines.length, 1);
  assert.ok(banner.size <= 111 * 0.62 + 1e-9);
  assert.deepEqual(layoutText('A B', 512, 256, measure).lines.length, 1, 'short text with a space');
});

test('the space demo has a sign with a text texture, and the demo scene is valid', () => {
  assert.deepEqual(validateScene(demo), []);
  const candlelit = demo.scenes.find(({ id }) => id === 'candlelit');
  const signs = [...candlelit.room.furniture, ...candlelit.objects].filter((item) => isTextTexture(item.material?.texture));
  assert.ok(signs.length >= 1, 'no sign in the candlelit scene');
});
