// Tests for where the held object is drawn: smoothing toward the hand point.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HELD_CORNER, HELD_FOLLOW_MS, HELD_MARGIN, followPoint, heldOffset } from '../sdk/space/core/held.js';

test('the default place is the lower right', () => {
  assert.deepEqual({ ...HELD_CORNER }, { x: 0.75, y: 0.75 });
  const { x, y } = heldOffset(HELD_CORNER, 0.4, 0.3);
  assert.ok(Math.abs(x - 0.2) < 1e-9 && Math.abs(y + 0.15) < 1e-9, 'half way from the center to the right edge, and down');
});

test('followPoint doesn\'t move without time, and arrives with a lot of it', () => {
  const start = { x: 0.2, y: 0.3 };
  const goal = { x: 0.8, y: 0.6 };
  assert.deepEqual(followPoint(start, goal, 0), start);
  const late = followPoint(start, goal, 10 * HELD_FOLLOW_MS);
  assert.ok(Math.abs(late.x - 0.8) < 0.001 && Math.abs(late.y - 0.6) < 0.001);
});

test('followPoint covers 63 percent of the way in one time constant', () => {
  const next = followPoint({ x: 0, y: 0 }, { x: 1, y: 1 }, HELD_FOLLOW_MS);
  assert.ok(Math.abs(next.x - (1 - Math.exp(-1))) < 1e-9);
});

test('followPoint takes the same time at any frame rate', () => {
  const goal = { x: 1, y: 0 };
  for (const dt of [1000 / 60, 1000 / 30, 1000 / 15]) {
    let point = { x: 0, y: 0 };
    for (let time = 0; time < 300 - 1e-6; time += dt) point = followPoint(point, goal, dt);
    const elapsed = Math.ceil((300 - 1e-6) / dt) * dt;
    assert.ok(Math.abs(point.x - (1 - Math.exp(-elapsed / HELD_FOLLOW_MS))) < 1e-9, `dt ${dt}`);
  }
});

test('followPoint ignores a negative time and doesn\'t change its input', () => {
  const start = Object.freeze({ x: 0.5, y: 0.5 });
  assert.deepEqual(followPoint(start, { x: 1, y: 1 }, -50), { x: 0.5, y: 0.5 });
});

test('heldOffset puts the center of the screen at the center, the top left up and left, and up as positive', () => {
  assert.deepEqual(heldOffset({ x: 0.5, y: 0.5 }, 0.4, 0.3), { x: 0, y: 0 });
  const topLeft = heldOffset({ x: 0.2, y: 0.2 }, 0.4, 0.3);
  assert.ok(topLeft.x < 0 && topLeft.y > 0);
});

test('heldOffset keeps the object inside the margin, so it never leaves the screen', () => {
  const corner = heldOffset({ x: 1, y: 0 }, 1, 1);
  assert.ok(Math.abs(corner.x - (1 - 2 * HELD_MARGIN)) < 1e-9);
  assert.ok(Math.abs(corner.y - (1 - 2 * HELD_MARGIN)) < 1e-9);
  const far = heldOffset({ x: -3, y: 9 }, 1, 1);
  assert.ok(Math.abs(far.x + (1 - 2 * HELD_MARGIN)) < 1e-9 && Math.abs(far.y + (1 - 2 * HELD_MARGIN)) < 1e-9);
});
