// Tests for light ids and setLight (spec study-restyle, 11.5): the checks on the options, the
// ids in scene.js, and the lights themselves, built with the real Three.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { lightControlProblem, lightOverride, lightFlicker, lightScale, MAX_LIGHT_SCALE } from '../sdk/space/core/light-control.js';
import { validateScene, formatProblems } from '../sdk/space/core/scene-format.js';

const vendor = new URL('../vendor/three/', import.meta.url).href;
nodeModule.registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { url: `${vendor}build/three.module.js`, shortCircuit: true };
    return next(specifier, context);
  },
});
const { createPlacedLights } = await import('../sdk/space/web/lights.js');

const near = (actual, expected, message, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} is not ${expected}`);

test('lightControlProblem accepts intensity and flicker, and says what is wrong with anything else', () => {
  assert.equal(lightControlProblem({}), null);
  assert.equal(lightControlProblem({ intensity: 0.4 }), null);
  assert.equal(lightControlProblem({ intensity: 0 }), null, 'a light can be put out');
  assert.equal(lightControlProblem({ intensity: MAX_LIGHT_SCALE }), null);
  assert.equal(lightControlProblem({ flicker: { amount: 0.35, speed: 3 } }), null);
  assert.equal(lightControlProblem({ flicker: { amount: 0.4 } }), null);
  assert.equal(lightControlProblem({ flicker: false }), null, 'steady');
  assert.match(lightControlProblem(null), /options must be an object, such as \{ intensity: 0\.4/);
  assert.match(lightControlProblem(0.4), /options must be an object/);
  assert.match(lightControlProblem({ brightness: 1 }), /"brightness" isn't a field here\. Fields here: intensity, flicker/);
  assert.match(lightControlProblem({ intensity: -1 }), /intensity must be from 0 \(out\) to 2/);
  assert.match(lightControlProblem({ intensity: 3 }), /to 2/);
  assert.match(lightControlProblem({ intensity: '0.4' }), /Got "0\.4"/);
  assert.match(lightControlProblem({ flicker: 0.3 }), /flicker must be an object/);
  assert.match(lightControlProblem({ flicker: {} }), /flicker\.amount is needed, from 0 to 0\.4/);
  assert.match(lightControlProblem({ flicker: { amount: 0.9 } }), /from 0 to 0\.4/);
  assert.match(lightControlProblem({ flicker: { amount: 0.2, speed: 9 } }), /at most 3 new levels a second, so the light never flashes/);
  assert.match(lightControlProblem({ flicker: { amount: 0.2, speed: 0 } }), /above 0/);
  assert.match(lightControlProblem({ flicker: { amount: 0.2, rate: 2 } }), /flicker\.rate isn't a field here/);
});

test('an override is what the options change, and nothing when they change nothing', () => {
  assert.equal(lightOverride({}), null);
  assert.deepEqual(lightOverride({ intensity: 0.4 }), { intensity: 0.4 });
  assert.deepEqual(lightOverride({ flicker: { amount: 0.3 } }), { flicker: { amount: 0.3 } });
  assert.deepEqual(lightOverride({ flicker: false }), { flicker: null });
  const own = { flicker: { amount: 0.25, speed: 2 } };
  assert.deepEqual(lightFlicker(own, null), own.flicker, 'the light\'s own flicker without an override');
  assert.deepEqual(lightFlicker(own, { intensity: 0.4 }), own.flicker, 'an intensity leaves the flicker alone');
  assert.deepEqual(lightFlicker(own, { flicker: { amount: 0.4, speed: 3 } }), { amount: 0.4, speed: 3 });
  assert.equal(lightFlicker(own, { flicker: null }), null, 'steady');
  assert.equal(lightFlicker({}, null), null);
  assert.equal(lightScale(null), 1);
  assert.equal(lightScale({ intensity: 0.4 }), 0.4);
  assert.equal(lightScale({ flicker: null }), 1);
});

const room = { size: [4, 2.8, 4] };
const scene = (lights) => ({ scenes: [{ id: 'study', title: 'The study', room, lights }] });
const sceneProblems = (lights) => validateScene(scene(lights)).map(({ where, message }) => `${where}: ${message}`);

test('a light can have an id, a kebab-case one, and each id once', () => {
  assert.deepEqual(sceneProblems([{ id: 'candle', type: 'point', position: [0, 1, 0] }, { id: 'moon-spot', type: 'spot', position: [0, 2, 0] }, { type: 'point', position: [1, 1, 1] }]), []);
  assert.match(sceneProblems([{ id: 'Candle', type: 'point', position: [0, 1, 0] }])[0], /lights\[0\], id: must be a kebab-case id.*such as 'candle', which setLight\(\) uses\. Got "Candle"/);
  assert.match(sceneProblems([{ id: 7, type: 'point', position: [0, 1, 0] }])[0], /must be a kebab-case id/);
  assert.match(sceneProblems([{ id: 'candle', type: 'point', position: [0, 1, 0] }, { id: 'candle', type: 'point', position: [1, 1, 0] }])[0], /lights\[1\], id: Two lights have the id "candle"\. Each light needs its own id/);
  assert.deepEqual(validateScene(scene([{ id: 'candle', type: 'point', position: [0, 1, 0] }])), [], formatProblems([]));
});

test('setOverride dims a light and changes its flicker, and an empty one puts it back', () => {
  const defs = [
    { id: 'candle', type: 'point', position: [0, 1, 0], intensity: 1.3, flicker: { amount: 0.25, speed: 2 } },
    { type: 'point', position: [1, 1, 0], intensity: 1 },
  ];
  const lights = createPlacedLights(defs, { shadows: false });
  const [candle, plain] = lights.group.children;
  assert.deepEqual(lights.ids(), ['candle']);
  const levels = (seconds, count = 400) => Array.from({ length: count }, (_, k) => {
    lights.update(seconds + k * 0.05, false);
    return candle.intensity;
  });
  const normal = levels(0);
  const base = 1.3 * 12;
  assert.ok(Math.max(...normal) <= base + 1e-9 && Math.min(...normal) >= base * 0.75 - 1e-9, 'it flickers by 0.25 at most, from its own brightness');
  assert.equal(lights.setOverride('candle', { intensity: 0.4 }), true);
  const dim = levels(0);
  near(Math.max(...dim), Math.max(...normal) * 0.4, 'at 40 percent', 1e-9);
  near(Math.min(...dim), Math.min(...normal) * 0.4, 'the same flicker, at 40 percent', 1e-9);
  assert.equal(lights.setOverride('candle', { intensity: 0.4, flicker: { amount: 0.4, speed: 3 } }), true);
  const harder = levels(0);
  assert.ok(Math.min(...harder) < Math.min(...dim) - 0.1, 'it flickers harder');
  assert.ok(Math.max(...harder) <= base * 0.4 + 1e-9, 'and never brighter than 40 percent');
  assert.ok(Math.min(...harder) >= base * 0.4 * 0.6 - 1e-9, 'it is never off, since the flicker is at most 0.4');
  assert.equal(lights.setOverride('candle', { flicker: false }), true);
  const steady = levels(0, 50);
  assert.ok(steady.every((level) => level === base), 'steady, at its own brightness');
  assert.equal(lights.setOverride('candle', { intensity: 0 }), true);
  assert.equal(levels(0, 10).every((level) => level === 0), true, 'out');
  assert.equal(lights.setOverride('candle', {}), true);
  const restored = levels(0);
  near(Math.max(...restored), Math.max(...normal), 'put back as scene.js has it', 1e-9);
  near(Math.min(...restored), Math.min(...normal), 'with its own flicker', 1e-9);
  assert.equal(plain.intensity, 12, 'the other light was never touched');
  assert.equal(lights.setOverride('nothing', { intensity: 1 }), false, 'no light with that id');
  assert.equal(lights.setOverride(undefined, { intensity: 1 }), false, 'a light with no id is not found by undefined');
});

test('a light without a flicker can be set, and put back without a pop', () => {
  const lights = createPlacedLights([{ id: 'moon', type: 'point', position: [0, 1, 0], intensity: 0.5 }], { shadows: false });
  const [moon] = lights.group.children;
  lights.update(0, false);
  assert.equal(moon.intensity, 6, 'untouched: its own brightness');
  lights.setOverride('moon', { intensity: 2 });
  lights.update(0.1, false);
  assert.equal(moon.intensity, 12);
  lights.setOverride('moon', {});
  lights.update(0.2, false);
  assert.equal(moon.intensity, 6, 'back to what it was, once');
});

test('with reduce motion a flickering light stays steady, at the set brightness', () => {
  const lights = createPlacedLights([{ id: 'candle', type: 'point', position: [0, 1, 0], intensity: 1, flicker: { amount: 0.3 } }], { shadows: false });
  lights.setOverride('candle', { intensity: 0.5, flicker: { amount: 0.4, speed: 3 } });
  const [candle] = lights.group.children;
  for (let k = 0; k < 100; k++) {
    lights.update(k * 0.05, true);
    assert.equal(candle.intensity, 6, 'steady with reduce motion');
  }
});
