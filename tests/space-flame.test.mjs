// Tests for the flame effect (particles of kind 'flame'): how each tongue
// rises, sways, stretches and fades (core/flame.js), the picture a tongue is
// drawn with, and what validateScene accepts and reports.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FLAME_SIZE, DEFAULT_FLAME_TONGUES, FLAME_TEXTURE_HEIGHT, FLAME_TEXTURE_WIDTH, MAX_FLAME_SIZE, MAX_FLAME_TONGUES, STEADY_TONGUES,
  flameLevel, flamePixels, tongueState, unit, visibleTongues,
} from '../sdk/space/core/flame.js';
import { validateScene } from '../sdk/space/core/scene-format.js';
import { scene as demo } from './fixtures/space-demo/scene.js';

/** A valid scene with a fire to stand a flame on, and the given particles. */
function sceneWith(particles, objects = [{ id: 'fire', shape: 'cylinder', size: [0.3, 0.06, 0.3], position: [1, 0.5, -1] }]) {
  return { scenes: [{ id: 'hall', title: 'The hall', room: { size: [4, 2.6, 4] }, objects, particles }] };
}
const messageAt = (problems, where) => problems.find((problem) => problem.where === where)?.message;

test('unit gives the same number for the same inputs, from 0 up to 1, and different numbers for different inputs', () => {
  assert.equal(unit(1, 2, 3), unit(1, 2, 3));
  const values = [];
  for (let i = 0; i < 500; i++) {
    const value = unit(7, i);
    assert.ok(value >= 0 && value < 1, `${value}`);
    values.push(value);
  }
  assert.ok(new Set(values).size > 490, 'the numbers repeat');
  assert.ok(values.reduce((a, b) => a + b, 0) / values.length > 0.4 && values.reduce((a, b) => a + b, 0) / values.length < 0.6, 'the numbers lean');
  assert.notEqual(unit(1, 2, 3), unit(1, 2, 4));
});

test('a tongue is the same at the same time, and differs from its neighbors', () => {
  assert.deepEqual(tongueState(500, 2, 3.7), tongueState(500, 2, 3.7));
  assert.notDeepEqual(tongueState(500, 2, 3.7), tongueState(500, 3, 3.7));
  assert.notDeepEqual(tongueState(500, 2, 3.7), tongueState(501, 2, 3.7), 'two fires don\'t flicker together');
});

test('a tongue stays inside its limits at every moment', () => {
  for (let index = 0; index < 8; index++) {
    for (let time = 0; time < 30; time += 0.037) {
      const t = tongueState(500, index, time);
      assert.ok(t.alpha >= 0 && t.alpha <= 1, `alpha ${t.alpha}`);
      assert.ok(t.height > 0 && t.height <= 1.6, `height ${t.height}`);
      assert.ok(t.width > 0 && t.width <= t.height, `width ${t.width}`);
      assert.ok(t.y >= 0 && t.y <= 0.55 + 1e-9, `y ${t.y}`);
      assert.ok(Math.abs(t.lean) < 0.4, `lean ${t.lean}`);
      assert.ok(t.spread >= 0.04 && t.spread <= 0.14);
    }
  }
});

test('each tongue rises through its cycle, and fades in and out at the ends of it', () => {
  // Find a cycle's start: where alpha falls to nearly 0, then follow the tongue to the next one.
  const samples = [];
  for (let time = 0; time < 4; time += 0.005) samples.push({ time, ...tongueState(500, 0, time) });
  const starts = samples.filter((s, k) => k > 0 && s.y < samples[k - 1].y).map((s) => s.time);
  assert.ok(starts.length >= 3, 'the tongue restarts several times in 4 seconds');
  const [from, to] = starts;
  const cycle = samples.filter((s) => s.time >= from && s.time < to);
  assert.ok(cycle.length > 100 && to - from >= 0.5 && to - from <= 1.2, `a cycle is ${(to - from).toFixed(2)} s`);
  assert.ok(cycle[0].alpha < 0.1 && cycle.at(-1).alpha < 0.1, 'it fades in and out');
  assert.ok(Math.max(...cycle.map((s) => s.alpha)) > 0.95, 'and is bright in the middle');
  const ys = cycle.map((s) => s.y);
  assert.ok(ys.every((y, k) => k === 0 || y >= ys[k - 1]), 'it only rises within a cycle');
  assert.ok(ys.at(-1) > ys[0] + 0.2, 'and climbs');
});

test('every cycle leans, climbs and stretches differently, so the flame never repeats itself', () => {
  const peaks = [];
  for (let cycle = 0; cycle < 12; cycle++) {
    // The tallest the tongue gets, in the cycle that starts at multiples of its period.
    let tallest = 0;
    for (let time = cycle * 0.5; time < cycle * 0.5 + 0.5; time += 0.01) tallest = Math.max(tallest, tongueState(500, 1, time + 10).height);
    peaks.push(Math.round(tallest * 100));
  }
  assert.ok(new Set(peaks).size >= 5, `the heights are ${peaks.join(', ')}`);
  const leans = new Set();
  for (let time = 0; time < 12; time += 0.2) leans.add(Math.round(tongueState(500, 1, time).lean * 50));
  assert.ok(leans.size >= 6, 'the tongue sways to different places');
});

test('with reduce motion a tongue is steady: the same at every time, and gentle', () => {
  const first = tongueState(500, 2, 0, true);
  for (let time = 0; time < 20; time += 0.31) assert.deepEqual(tongueState(500, 2, time, true), first);
  assert.ok(first.alpha > 0.3 && first.alpha < 0.7, 'a gentle glow');
  assert.equal(first.y, 0);
  assert.equal(first.lean, 0);
  assert.ok(first.height >= 0.7 && first.height <= 1);
});

test('reduce motion shows a few tongues, and a slow device half of them', () => {
  assert.equal(STEADY_TONGUES, 3);
  assert.equal(visibleTongues(8), 8);
  assert.equal(visibleTongues(8, { reduceMotion: true }), 3);
  assert.equal(visibleTongues(2, { reduceMotion: true }), 2);
  assert.equal(visibleTongues(8, { halved: true }), 4);
  assert.equal(visibleTongues(7, { halved: true }), 4);
  assert.equal(visibleTongues(1, { halved: true }), 1);
});

test('a flame shrinks and dies with the object\'s use progress, never below 0, like a light that follows it', () => {
  assert.equal(flameLevel(0), 1);
  assert.equal(flameLevel(0.25), 0.75);
  assert.equal(flameLevel(1), 0);
  assert.equal(flameLevel(3), 0);
  assert.equal(flameLevel(undefined), 1);
});

test('the flame picture is a teardrop: round at the bottom, pointed at the top, empty at the corners', () => {
  const pixels = flamePixels();
  assert.equal(pixels.length, FLAME_TEXTURE_WIDTH * FLAME_TEXTURE_HEIGHT * 4);
  const at = (col, row) => {
    const k = (row * FLAME_TEXTURE_WIDTH + col) * 4;
    return { r: pixels[k], g: pixels[k + 1], b: pixels[k + 2], a: pixels[k + 3] };
  };
  const width = (row) => {
    let count = 0;
    for (let col = 0; col < FLAME_TEXTURE_WIDTH; col++) if (at(col, row).a > 40) count += 1;
    return count;
  };
  for (const [col, row] of [[0, 0], [FLAME_TEXTURE_WIDTH - 1, 0], [0, FLAME_TEXTURE_HEIGHT - 1], [FLAME_TEXTURE_WIDTH - 1, FLAME_TEXTURE_HEIGHT - 1], [0, 64], [FLAME_TEXTURE_WIDTH - 1, 64]]) {
    assert.equal(at(col, row).a, 0, `${col}, ${row} isn't transparent`);
  }
  const rows = FLAME_TEXTURE_HEIGHT;
  const belly = Math.max(...Array.from({ length: rows }, (_, row) => width(row)));
  assert.ok(belly > FLAME_TEXTURE_WIDTH * 0.5, `the belly is ${belly} px wide`);
  assert.ok(width(Math.round(rows * 0.08)) < belly * 0.4, 'the tip is narrow');
  assert.ok(width(Math.round(rows * 0.9)) > belly * 0.4, 'the bottom is round, not a point');
  assert.ok(width(rows - 1) < belly * 0.6, 'and narrower than the belly');
  const widest = Array.from({ length: rows }, (_, row) => width(row)).indexOf(belly);
  assert.ok(widest > rows * 0.4, 'the belly is in the lower half');
});

test('the flame picture is white-yellow in the core, orange around it, and a transparent red at the edge', () => {
  const pixels = flamePixels();
  const at = (col, row) => {
    const k = (row * FLAME_TEXTURE_WIDTH + col) * 4;
    return { r: pixels[k], g: pixels[k + 1], b: pixels[k + 2], a: pixels[k + 3] };
  };
  const middle = FLAME_TEXTURE_WIDTH / 2;
  const core = at(middle, Math.round(FLAME_TEXTURE_HEIGHT * 0.78));
  assert.ok(core.r > 240 && core.g > 220 && core.b > 120 && core.a > 200, `core ${JSON.stringify(core)}`);
  // Walk out from the core along the belly: it goes through orange to a faint red.
  const row = Math.round(FLAME_TEXTURE_HEIGHT * 0.7);
  let orange = null;
  let edge = null;
  for (let col = middle; col < FLAME_TEXTURE_WIDTH; col++) {
    const pixel = at(col, row);
    if (pixel.a === 0) break;
    if (orange === null && pixel.g < 190 && pixel.g > 90) orange = pixel;
    edge = pixel;
  }
  assert.ok(orange && orange.r > 240 && orange.b < 60, `no orange: ${JSON.stringify(orange)}`);
  assert.ok(edge.a < 90 && edge.g < 70 && edge.r > 200, `the edge is ${JSON.stringify(edge)}`);
  assert.ok(core.g > orange.g && orange.g > edge.g, 'it cools outward');
});

test('the flame picture is the same on both sides, and the same on every run', () => {
  const a = flamePixels();
  const b = flamePixels();
  assert.deepEqual(a, b);
  for (const row of [20, 60, 100]) {
    for (let col = 0; col < FLAME_TEXTURE_WIDTH / 2; col++) {
      const left = (row * FLAME_TEXTURE_WIDTH + col) * 4;
      const right = (row * FLAME_TEXTURE_WIDTH + (FLAME_TEXTURE_WIDTH - 1 - col)) * 4;
      assert.deepEqual([a[left], a[left + 1], a[left + 2], a[left + 3]], [a[right], a[right + 1], a[right + 2], a[right + 3]], `row ${row}, column ${col}`);
    }
  }
});

test('a flame emitter stands on an object, and may have a size, a count, a color and an offset', () => {
  const flame = { kind: 'flame', at: 'fire', size: 0.7, count: 8, color: '#ffffff', offset: [0.1, 0, 0] };
  assert.deepEqual(validateScene(sceneWith([flame])), []);
  assert.deepEqual(validateScene(sceneWith([{ kind: 'flame', at: 'fire' }])), []);
  assert.deepEqual(validateScene(sceneWith([{ kind: 'flame', at: 'fire', size: MAX_FLAME_SIZE, count: MAX_FLAME_TONGUES }])), []);
  assert.equal(DEFAULT_FLAME_SIZE, 0.5);
  assert.equal(DEFAULT_FLAME_TONGUES, 6);
});

test('a flame must name an object in the scene, and is not born in an area', () => {
  const problems = validateScene(sceneWith([{ kind: 'flame', at: 'fir' }, { kind: 'flame', area: { min: [0, 0, 0], max: [1, 1, 1] } }, { kind: 'flame' }]));
  assert.match(messageAt(problems, 'scene "hall", particles[0], at'), /Did you mean "fire"\?/);
  assert.match(messageAt(problems, 'scene "hall", particles[1], area'), /not for a flame.*Use at: an object id/);
  assert.match(messageAt(problems, 'scene "hall", particles[2]'), /needs either area.*or at/);
});

test('a flame\'s size is up to 3 m, and its tongues up to 24', () => {
  const where = (field) => `scene "hall", particles[0], ${field}`;
  for (const size of [0, 0.04, 3.1, 'tall', NaN]) {
    assert.match(messageAt(validateScene(sceneWith([{ kind: 'flame', at: 'fire', size }])), where('size')), /how tall the flame is in metres, from 0\.05 to 3/, String(size));
  }
  for (const count of [0, 25, 2.5, 300]) {
    assert.match(messageAt(validateScene(sceneWith([{ kind: 'flame', at: 'fire', count }])), where('count')), /flame tongues from 1 to 24/, String(count));
  }
  assert.match(messageAt(validateScene(sceneWith([{ kind: 'flame', at: 'fire', offset: [0, 1] }])), where('offset')), /must be \[x, y, z\]/);
  assert.match(messageAt(validateScene(sceneWith([{ kind: 'flame', at: 'fire', color: 'orange' }])), where('color')), /must be a color/);
});

test('a flame has no rate and no whileUsed, because it lives with its object', () => {
  const problems = validateScene(sceneWith([{ kind: 'flame', at: 'fire', rate: 5, whileUsed: true }]));
  assert.match(messageAt(problems, 'scene "hall", particles[0], rate'), /not for a flame/);
  assert.match(messageAt(problems, 'scene "hall", particles[0], whileUsed'), /dies as the object's use progress grows/);
});

test('size and offset are only for flames', () => {
  const problems = validateScene(sceneWith([{ kind: 'embers', at: 'fire', size: 1, offset: [0, 0, 0] }]));
  assert.match(messageAt(problems, 'scene "hall", particles[0], size'), /only for kind 'flame'/);
  assert.match(messageAt(problems, 'scene "hall", particles[0], offset'), /only for kind 'flame'/);
});

test('a kind that is not a particle kind lists the flame among them', () => {
  const message = messageAt(validateScene(sceneWith([{ kind: 'flam', at: 'fire' }])), 'scene "hall", particles[0], kind');
  assert.match(message, /'dust', 'embers', 'smoke', 'spray', 'flame'/);
  assert.match(message, /Did you mean "flame"\?/);
});

test('the space demo has a flame on its fire, and the demo scene is valid', () => {
  assert.deepEqual(validateScene(demo), []);
  const candlelit = demo.scenes.find(({ id }) => id === 'candlelit');
  const flame = candlelit.particles.find(({ kind }) => kind === 'flame');
  assert.ok(flame, 'no flame in the candlelit scene');
  assert.ok(candlelit.objects.some(({ id }) => id === flame.at));
});
