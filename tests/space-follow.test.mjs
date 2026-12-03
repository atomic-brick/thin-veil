// Tests for lights that follow an object: followScale and followPosition,
// and what validateScene accepts and reports for `follow` and `offset`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { followScale, followPosition } from '../sdk/space/core/follow.js';
import { validateScene } from '../sdk/space/core/scene-format.js';
import { flickerFactor } from '../sdk/space/core/flicker.js';
import { scene as demo } from './fixtures/space-demo/scene.js';

/** A valid scene with a fire to follow, and the given lights. */
function sceneWith(lights, objects = [{ id: 'fire', shape: 'sphere', size: [0.2, 0.3, 0.2], position: [1, 0.2, -1] }]) {
  return { scenes: [{ id: 'hall', title: 'The hall', room: { size: [4, 2.6, 4] }, objects, lights }] };
}
const messageAt = (problems, where) => problems.find((problem) => problem.where === where)?.message;

test('followScale is 1 - progress, between 0 and 1', () => {
  assert.equal(followScale(0), 1);
  assert.equal(followScale(0.25), 0.75);
  assert.equal(followScale(0.5), 0.5);
  assert.equal(followScale(1), 0);
});

test('followScale is never below 0 or above 1, and a bad value counts as no progress', () => {
  assert.equal(followScale(1.5), 0);
  assert.equal(followScale(100), 0);
  assert.equal(followScale(-0.5), 1);
  for (const bad of [undefined, null, NaN, Infinity, '0.5']) assert.equal(followScale(/** @type {any} */ (bad)), 1, String(bad));
});

test('followScale only goes down as progress goes up', () => {
  let last = Infinity;
  for (let progress = 0; progress <= 1.0001; progress += 0.05) {
    const scale = followScale(progress);
    assert.ok(scale <= last, `at ${progress}`);
    last = scale;
  }
});

test('the flicker still applies on top of followScale, and never turns a lit light off', () => {
  for (let seconds = 0; seconds < 20; seconds += 0.37) {
    const flicker = flickerFactor(seconds, { amount: 0.35, speed: 2.5, seed: 1 }, false);
    assert.ok(flicker >= 0.65 - 1e-9 && flicker <= 1 + 1e-9, `flicker ${flicker}`);
    const intensity = 12 * flicker * followScale(0.5);
    assert.ok(intensity > 0 && intensity <= 6 + 1e-9, `intensity ${intensity}`);
  }
});

test('followPosition adds the offset to the object position, and the offset is optional', () => {
  const moved = followPosition([1, 0.2, -1], [0, 0.4, 0.5]);
  assert.deepEqual(moved.map((n) => Math.round(n * 1000) / 1000), [1, 0.6, -0.5]);
  assert.deepEqual(followPosition([1, 0.2, -1]), [1, 0.2, -1]);
});

test('a light that follows an object needs no position, and may have an offset and a flicker', () => {
  const light = { type: 'point', follow: 'fire', offset: [0, 0.3, 0], color: '#ff7a2a', distance: 4, flicker: { amount: 0.35 } };
  assert.deepEqual(validateScene(sceneWith([light])), []);
  assert.deepEqual(validateScene(sceneWith([{ type: 'point', follow: 'fire' }])), []);
  assert.deepEqual(validateScene(sceneWith([{ type: 'spot', follow: 'fire', position: [0, 2, 0] }])), []);
});

test('a light still needs a position when it follows nothing', () => {
  const problems = validateScene(sceneWith([{ type: 'point' }]));
  assert.match(messageAt(problems, 'scene "hall", lights[0], position'), /is needed.*follows an object needs follow instead/);
});

test('follow must be the id of an object in the same scene, and the problem lists the objects', () => {
  const problems = validateScene(sceneWith([{ type: 'point', follow: 'fir' }]));
  const message = messageAt(problems, 'scene "hall", lights[0], follow');
  assert.match(message, /must be the id of an object in this scene/);
  assert.match(message, /Did you mean "fire"\?/);
  assert.match(message, /Objects here: fire\./);
  assert.match(messageAt(validateScene(sceneWith([{ type: 'point', follow: 7 }])), 'scene "hall", lights[0], follow'), /Got 7/);
  assert.match(messageAt(validateScene(sceneWith([{ type: 'point', follow: 'fire' }], [])), 'scene "hall", lights[0], follow'), /This scene has no objects/);
});

test('follow is checked against the scene the light is in, not another scene', () => {
  const file = sceneWith([{ type: 'point', follow: 'fire' }]);
  file.scenes.push({ id: 'cellar', title: 'The cellar', room: { size: [4, 2.6, 4] }, objects: [{ id: 'torch', shape: 'box', size: [0.1, 0.4, 0.1], position: [0, 1, -1] }], lights: [{ type: 'point', follow: 'fire' }] });
  const problems = validateScene(file);
  assert.equal(problems.length, 1);
  assert.equal(problems[0].where, 'scene "cellar", lights[0], follow');
  assert.match(problems[0].message, /Objects here: torch\./);
});

test('offset is only for a light that follows, and must be [x, y, z]', () => {
  assert.match(messageAt(validateScene(sceneWith([{ type: 'point', position: [0, 1, 0], offset: [0, 1, 0] }])), 'scene "hall", lights[0], offset'), /only for a light that follows an object/);
  assert.match(messageAt(validateScene(sceneWith([{ type: 'point', follow: 'fire', offset: [0, 1] }])), 'scene "hall", lights[0], offset'), /must be \[x, y, z\]/);
});

test('a hidden object is allowed, because the light is off while it is hidden', () => {
  const objects = [{ id: 'fire', shape: 'sphere', size: [0.2, 0.3, 0.2], position: [1, 0.2, -1], hidden: true }];
  assert.deepEqual(validateScene(sceneWith([{ type: 'point', follow: 'fire' }], objects)), []);
});

test('the space demo has a light that follows the flame, and the demo scene is valid', () => {
  assert.deepEqual(validateScene(demo), []);
  const candlelit = demo.scenes.find(({ id }) => id === 'candlelit');
  const light = candlelit.lights.find(({ follow }) => follow !== undefined);
  assert.equal(light.follow, 'flame');
  assert.ok(candlelit.objects.some(({ id }) => id === light.follow));
  assert.deepEqual(light.flicker, { amount: 0.35, speed: 2.5 });
});
