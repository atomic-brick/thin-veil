// Tests for the synthetic hand fixtures: they are the files the seeded script
// writes, they are well formed, and each one shows what its description says.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pinchPoint, pinchRatio, wristAngle } from '../sdk/hand/core.js';
import {
  FIXTURES, FRAME_MS, SCREEN, buildFixture, fixtureUrl, formatFixture, readFixture,
} from './fixtures/hand-make-fixtures.mjs';

const names = FIXTURES.map((def) => def.name);

/** The pinch ratio of each frame, or null when there is no hand. */
function ratios(fixture) {
  return fixture.frames.map((f) => (f.landmarks ? pinchRatio(f.landmarks, fixture.aspect) : null));
}

/** The lengths in frames of each run of frames where the test is true. */
function runs(values, test) {
  const found = [];
  let length = 0;
  for (const value of values) {
    if (test(value)) length++;
    else if (length) { found.push(length); length = 0; }
  }
  if (length) found.push(length);
  return found;
}

test('the committed fixture files are exactly the ones the seeded script writes', () => {
  const onDisk = readdirSync(fileURLToPath(new URL('./fixtures/', import.meta.url)))
    .filter((file) => /^hand-.*\.synthetic\.json$/.test(file))
    .sort();
  assert.deepEqual(onDisk, names.map((name) => `${name}.synthetic.json`).sort());
  for (const def of FIXTURES) {
    const committed = readFileSync(fixtureUrl(def.name), 'utf8');
    assert.equal(committed, formatFixture(buildFixture(def)), `${def.name}.synthetic.json differs from a fresh run. Run node tests/fixtures/hand-make-fixtures.mjs and commit the result.`);
  }
});

test('the seeded script gives identical fixtures every time', () => {
  for (const def of FIXTURES) {
    assert.deepEqual(buildFixture(def), buildFixture(def), def.name);
  }
});

test('each fixture says it is synthetic and has well-formed frames at 30 a second', () => {
  for (const name of names) {
    const fixture = JSON.parse(readFileSync(fixtureUrl(name), 'utf8'));
    assert.equal(fixture.source, 'synthetic', name);
    assert.equal(fixture.name, name);
    assert.ok(fixture.description.length > 10, name);
    assert.deepEqual(fixture.screen, SCREEN);
    assert.equal(fixture.mirrored, false);
    assert.ok(fixture.frames.length >= 20, name);
    fixture.frames.forEach((frame, i) => {
      if (i > 0) {
        const gap = frame.time - fixture.frames[i - 1].time;
        assert.ok(Math.abs(gap - FRAME_MS) <= 1, `${name} frame ${i} is ${gap} ms after the one before`);
      }
      if (frame.landmarks === null) return;
      assert.equal(frame.landmarks.length, 21, `${name} frame ${i}`);
      for (const [x, y] of frame.landmarks) {
        assert.ok(Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1 && y >= 0 && y <= 1, `${name} frame ${i} has a landmark off the video`);
      }
    });
  }
});

test('different fixtures use different seeds', () => {
  assert.equal(new Set(FIXTURES.map((def) => def.seed)).size, FIXTURES.length);
});

test('hand-open-hand: the fingers stay open the whole time', () => {
  const values = ratios(readFixture('hand-open-hand'));
  assert.ok(values.every((r) => r !== null && r > 0.5), 'every frame should be an open hand');
});

test('hand-quick-pinch: closed for 4 frames, about 130 ms', () => {
  const closed = runs(ratios(readFixture('hand-quick-pinch')), (r) => r !== null && r < 0.25);
  assert.deepEqual(closed, [4]);
});

test('hand-held-pinch: closed for about 1 second', () => {
  const closed = runs(ratios(readFixture('hand-held-pinch')), (r) => r !== null && r < 0.25);
  assert.equal(closed.length, 1);
  assert.ok(closed[0] * FRAME_MS >= 900 && closed[0] * FRAME_MS <= 1100, `closed for ${closed[0]} frames`);
});

test('hand-wrist-turn: closed, and the wrist turns about 40 degrees while closed', () => {
  const fixture = readFixture('hand-wrist-turn');
  const values = ratios(fixture);
  const closed = values.map((r) => r !== null && r < 0.25);
  const angles = fixture.frames.filter((f, i) => closed[i]).map((f) => wristAngle(f.landmarks, fixture.aspect));
  const turn = angles[angles.length - 1] - angles[0];
  assert.ok(Math.abs(turn - 0.7) < 0.1, `the wrist turned ${turn} rad`);
  assert.ok(closed.filter(Boolean).length * FRAME_MS > 900);
});

test('hand-drag-pinch: closed under 300 ms while the point moves about 78 px', () => {
  const fixture = readFixture('hand-drag-pinch');
  const values = ratios(fixture);
  const closed = values.map((r) => r !== null && r < 0.25);
  assert.ok(closed.filter(Boolean).length * FRAME_MS < 300);
  const xs = fixture.frames.filter((f, i) => closed[i]).map((f) => pinchPoint(f.landmarks).x * fixture.screen.width);
  const moved = Math.max(...xs) - Math.min(...xs);
  assert.ok(moved > 60 && moved < 90, `the point moved ${moved} px`);
});

test('hand-hover-pinch: the ratio stays between 0.25 and 0.40 for over a second', () => {
  const values = ratios(readFixture('hand-hover-pinch'));
  const between = runs(values, (r) => r !== null && r > 0.25 && r < 0.4);
  assert.ok(Math.max(...between) >= 40, `longest run between the thresholds is ${Math.max(...between)} frames`);
  assert.ok(values.every((r) => r > 0.25), 'the ratio must never close the pinch');
});

test('hand-lost: the hand is gone for 30 frames, about 1 second', () => {
  const values = ratios(readFixture('hand-lost'));
  assert.deepEqual(runs(values, (r) => r === null), [30]);
  assert.ok(values[0] !== null && values[values.length - 1] !== null);
});

test('hand-no-hand: there is never a hand, for 4 seconds', () => {
  const fixture = readFixture('hand-no-hand');
  assert.ok(fixture.frames.every((f) => f.landmarks === null));
  assert.ok(fixture.frames.length * FRAME_MS >= 3900);
});

test('hand-dropout-hold: a closed pinch with 5 missed frames in the middle', () => {
  const values = ratios(readFixture('hand-dropout-hold'));
  assert.deepEqual(runs(values, (r) => r === null), [5]);
  const closed = runs(values, (r) => r !== null && r < 0.25);
  assert.equal(closed.length, 2, 'the pinch is split in two by the missed frames');
});
