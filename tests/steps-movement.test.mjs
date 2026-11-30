// Tests for moving the player (sdk/steps/core/walk.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forwardOf, rightOf, checkBounds, moveWithin } from '../sdk/steps/core/walk.js';

/** Asserts that two points are the same to within a micrometre. */
function near(actual, expected, message = '') {
  const close = Math.abs(actual.x - expected.x) < 1e-6 && Math.abs(actual.z - expected.z) < 1e-6;
  assert.ok(close, `${message} expected (${expected.x}, ${expected.z}), got (${actual.x}, ${actual.z})`);
}

const R = 0.3;

/** A 10 × 10 m room with one wall from x 2 to 3 and z -1 to 1. */
const room = checkBounds({
  area: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 },
  walls: [{ minX: 2, maxX: 3, minZ: -1, maxZ: 1 }],
});

test('heading 0 faces -Z with +X on the right, and a positive heading turns left', () => {
  near(forwardOf(0), { x: 0, z: -1 });
  near(rightOf(0), { x: 1, z: 0 });
  near(forwardOf(Math.PI / 2), { x: -1, z: 0 });
  near(rightOf(Math.PI / 2), { x: 0, z: -1 });
  near(forwardOf(Math.PI), { x: 0, z: 1 });
});

test('the player stays inside the area, radius from its edges', () => {
  near(moveWithin({ x: 0, z: 3 }, 20, 20, room, R), { x: 4.7, z: 4.7 });
  near(moveWithin({ x: 0, z: 3 }, -20, -20, room, R), { x: -4.7, z: -4.7 });
});

test('a start position outside the area is brought inside', () => {
  near(moveWithin({ x: 9, z: -9 }, 0, 0, room, R), { x: 4.7, z: -4.7 });
});

test('an area smaller than the player keeps them at its centre', () => {
  const closet = checkBounds({ area: { minX: 0, maxX: 0.4, minZ: 0, maxZ: 0.4 } });
  near(moveWithin({ x: 0, z: 0 }, 1, 1, closet, R), { x: 0.2, z: 0.2 });
});

test('a wall stops the player radius away from it, from every side', () => {
  near(moveWithin({ x: 0, z: 0 }, 5, 0, room, R), { x: 1.7, z: 0 });
  near(moveWithin({ x: 4.5, z: 0 }, -5, 0, room, R), { x: 3.3, z: 0 });
  near(moveWithin({ x: 2.5, z: -3 }, 0, 5, room, R), { x: 2.5, z: -1.3 });
  near(moveWithin({ x: 2.5, z: 3 }, 0, -5, room, R), { x: 2.5, z: 1.3 });
});

test('no move passes through a wall, however long it is', () => {
  near(moveWithin({ x: 0, z: 0 }, 1000, 0, room, R), { x: 1.7, z: 0 });
  const thin = checkBounds({ walls: [{ minX: 1, maxX: 1, minZ: -10, maxZ: 10 }] });
  const stopped = moveWithin({ x: 0, z: 0 }, 50, 0, thin, R);
  near(stopped, { x: 0.7, z: 0 });
  near(moveWithin(stopped, 50, 0, thin, R), { x: 0.7, z: 0 }, 'pushing against it again:');
});

test('a move at an angle slides along a wall', () => {
  const stopped = moveWithin({ x: 0, z: 0 }, 5, 0.5, room, R);
  near(stopped, { x: 1.7, z: 0.5 });
  near(moveWithin(stopped, 0.2, 0.4, room, R), { x: 1.7, z: 0.9 });
});

test('a move at an angle past a wall\'s corner stops beside the wall, not inside it', () => {
  near(moveWithin({ x: 1, z: -2 }, 2, 2, room, R), { x: 3, z: -1.3 });
});

test('a player who starts inside a wall can walk out of it', () => {
  near(moveWithin({ x: 2.5, z: 0 }, 1, 0, room, R), { x: 3.5, z: 0 });
  near(moveWithin({ x: 2.5, z: 0 }, -1, 0, room, R), { x: 1.5, z: 0 });
});

test('a move that isn\'t a number leaves the player where they are', () => {
  near(moveWithin({ x: 1, z: 1 }, Number.NaN, Infinity, room, R), { x: 1, z: 1 });
});

test('without bounds, nothing limits the player', () => {
  near(moveWithin({ x: 0, z: 0 }, 100, -100, checkBounds(), R), { x: 100, z: -100 });
});

test('checkBounds copies good bounds', () => {
  const input = { area: { minX: -1, maxX: 1, minZ: -2, maxZ: 2, color: 'red' } };
  const checked = checkBounds(input);
  assert.deepEqual(checked, { area: { minX: -1, maxX: 1, minZ: -2, maxZ: 2 }, walls: [] });
  assert.notEqual(checked.area, input.area);
  assert.deepEqual(checkBounds(), { area: null, walls: [] });
});

test('bad bounds fail with the field\'s name and a fix', () => {
  const wall = { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
  assert.throws(() => checkBounds({ walls: [wall, wall, { ...wall, maxX: 'abc' }] }),
    /bounds\.walls\[2\]\.maxX must be a number of metres, but it's "abc"\./);
  assert.throws(() => checkBounds({ area: { minX: -1, maxX: 1, minZ: -1 } }),
    /bounds\.area\.maxZ is missing\. Give each rectangle minX, maxX, minZ and maxZ/);
  assert.throws(() => checkBounds({ walls: [{ ...wall, minX: 3 }] }),
    /bounds\.walls\[0\]\.maxX \(1\) is smaller than bounds\.walls\[0\]\.minX \(3\)\. Swap the two values\./);
  assert.throws(() => checkBounds({ walls: wall }), /bounds\.walls must be a list of rectangles/);
  assert.throws(() => checkBounds({ walls: [null] }), /bounds\.walls\[0\] must be a rectangle in metres/);
  assert.throws(() => checkBounds([wall]), /bounds must be an object such as/);
});
