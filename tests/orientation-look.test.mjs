// Tests for the seated look in sdk/orientation/core/look.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  lookMode, createLook, recenterLook, startDrag, moveDrag, endDrag, isLookKey, usesArrowKeys,
  holdKeys, viewRotation, RADIANS_PER_PX, MAX_PITCH,
} from '../sdk/orientation/core/look.js';
import { multiply, rotationX, rotationY, angleBetween } from '../sdk/orientation/core/math.js';

const DEG = Math.PI / 180;

function assertClose(actual, expected, label = 'value', epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label}: expected ${expected}, got ${actual}`);
}

/** Drags from (x0, y0) through each point in turn. */
function drag(look, mode, [x0, y0], ...points) {
  let state = startDrag(look, x0, y0, mode);
  for (const [x, y] of points) state = moveDrag(state, x, y, mode);
  return endDrag(state);
}

const press = (key, extra = {}) => ({ key, altKey: false, ctrlKey: false, metaKey: false, target: null, ...extra });

test('seated controls drive the view until the sensors are known to work', () => {
  assert.equal(lookMode('waiting', false), 'seated');
  assert.equal(lookMode('missing', false), 'seated');
  assert.equal(lookMode('missing', true), 'seated');
  assert.equal(lookMode('available', true), 'sensors+seated');
  assert.equal(lookMode('available', false), 'sensors');
});

test('dragging moves the view as if grabbing the space', () => {
  // Past the 8 px threshold at x = 110, then 100 px further right: the view turns left.
  const right = drag(createLook(), 'seated', [100, 300], [110, 300], [210, 300]);
  assertClose(right.yaw, 100 * RADIANS_PER_PX, 'yaw');
  assertClose(right.pitch, 0, 'pitch');
  // Dragging down tilts the view up.
  const down = drag(createLook(), 'seated', [100, 300], [100, 310], [100, 410]);
  assertClose(down.pitch, 100 * RADIANS_PER_PX, 'pitch');
  // Dragging left turns right.
  assert.ok(drag(createLook(), 'seated', [300, 300], [290, 300], [200, 300]).yaw < 0);
});

test('a drag starts only after the pointer moves 8 px, so taps stay taps', () => {
  let look = startDrag(createLook(), 100, 100, 'seated');
  look = moveDrag(look, 104, 105, 'seated');
  assert.equal(look.drag.active, false);
  assert.equal(look.yaw, 0);
  look = moveDrag(look, 106, 106, 'seated');
  assert.equal(look.drag.active, true);
  // The view turns from where the drag started, so it doesn't jump.
  assert.equal(look.yaw, 0);
  look = moveDrag(look, 116, 106, 'seated');
  assertClose(look.yaw, 10 * RADIANS_PER_PX, 'yaw');
  assert.equal(endDrag(look).drag, null);
});

test('the seated view tilts at most 85° up or down', () => {
  const up = drag(createLook(), 'seated', [0, 0], [0, 10], [0, 2000]);
  assertClose(up.pitch, MAX_PITCH, 'up');
  const down = drag(createLook(), 'seated', [0, 2000], [0, 1990], [0, 0]);
  assertClose(down.pitch, -MAX_PITCH, 'down');
  assertClose(MAX_PITCH, 85 * DEG, 'limit');
});

test('seated play with sensors adds a turn, and leaves the tilt to the phone', () => {
  const look = drag(createLook(), 'sensors+seated', [0, 0], [10, 10], [110, 110]);
  assertClose(look.yaw, 100 * RADIANS_PER_PX, 'yaw');
  assert.equal(look.pitch, 0);
  assert.equal(isLookKey(press('ArrowLeft'), 'sensors+seated'), true);
  assert.equal(isLookKey(press('ArrowRight'), 'sensors+seated'), true);
  assert.equal(isLookKey(press('ArrowUp'), 'sensors+seated'), false);
  assert.equal(isLookKey(press('ArrowDown'), 'sensors+seated'), false);
  const held = holdKeys(createLook(), ['ArrowLeft', 'ArrowUp'], 50, 'sensors+seated');
  assert.equal(held.pitch, 0);
});

test('without seated play, dragging and the arrow keys change nothing while the sensors work', () => {
  const look = createLook();
  assert.equal(startDrag(look, 0, 0, 'sensors'), look);
  assert.equal(drag(look, 'sensors', [0, 0], [50, 0], [150, 0]).yaw, 0);
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) assert.equal(isLookKey(press(key), 'sensors'), false);
  assert.equal(holdKeys(look, ['ArrowLeft'], 50, 'sensors'), look);
});

test('a held arrow key turns or tilts the view at 90° per second', () => {
  let look = createLook();
  for (let k = 0; k < 10; k++) look = holdKeys(look, ['ArrowLeft'], 50, 'seated');
  assertClose(look.yaw, 45 * DEG, 'Left for 500 ms');
  look = holdKeys(look, ['ArrowRight'], 100, 'seated');
  assertClose(look.yaw, 36 * DEG, 'then Right for 100 ms');
  look = holdKeys(createLook(), ['ArrowUp'], 100, 'seated');
  assertClose(look.pitch, 9 * DEG, 'Up for 100 ms');
  look = holdKeys(createLook(), ['ArrowDown'], 100, 'seated');
  assertClose(look.pitch, -9 * DEG, 'Down for 100 ms');
  // Left and Right together cancel out.
  assert.equal(holdKeys(createLook(), ['ArrowLeft', 'ArrowRight'], 100, 'seated').yaw, 0);
});

test('a stalled frame turns by at most 100 ms worth', () => {
  assertClose(holdKeys(createLook(), ['ArrowLeft'], 2000, 'seated').yaw, 9 * DEG, 'yaw');
  assert.equal(holdKeys(createLook(), ['ArrowLeft'], -5, 'seated').yaw, 0);
});

test('arrow keys are ignored with Alt, Ctrl or Meta, and in controls that use them', () => {
  assert.equal(isLookKey(press('ArrowLeft'), 'seated'), true);
  assert.equal(isLookKey(press('ArrowUp'), 'seated'), true);
  assert.equal(isLookKey(press('a'), 'seated'), false);
  assert.equal(isLookKey(press('w'), 'seated'), false);
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
    assert.equal(isLookKey(press('ArrowLeft', { [modifier]: true }), 'seated'), false, modifier);
  }
  const ignored = [
    { tagName: 'INPUT', type: 'text' },
    { tagName: 'INPUT', type: 'range' },
    { tagName: 'INPUT' },
    { tagName: 'TEXTAREA' },
    { tagName: 'SELECT' },
    { tagName: 'DIV', isContentEditable: true },
    { tagName: 'DIV', role: 'slider' },
    { tagName: 'UL', role: 'listbox' },
  ];
  for (const target of ignored) {
    assert.equal(usesArrowKeys(target), true, JSON.stringify(target));
    assert.equal(isLookKey(press('ArrowLeft', { target }), 'seated'), false, JSON.stringify(target));
  }
  // A focused button, such as Play seated, keeps the arrow keys for looking.
  for (const target of [{ tagName: 'BUTTON' }, { tagName: 'INPUT', type: 'checkbox' }, { tagName: 'CANVAS' }, { tagName: 'BODY', role: null }]) {
    assert.equal(isLookKey(press('ArrowLeft', { target }), 'seated'), true, JSON.stringify(target));
  }
});

test('recentering makes the seated view forward and level', () => {
  const turned = holdKeys(holdKeys(createLook(), ['ArrowLeft'], 100, 'seated'), ['ArrowUp'], 100, 'seated');
  const centered = recenterLook(turned);
  assert.equal(centered.yaw, 0);
  assert.equal(centered.pitch, 0);
});

test('the view rotation combines the phone and the seated turn without smoothing', () => {
  const look = { yaw: 0.4, pitch: -0.2, drag: null };
  const phone = multiply(rotationY(1), rotationX(0.3));
  assert.ok(angleBetween(viewRotation('seated', look, phone), multiply(rotationY(0.4), rotationX(-0.2))) < 1e-6);
  assert.ok(angleBetween(viewRotation('seated', look, null), multiply(rotationY(0.4), rotationX(-0.2))) < 1e-6);
  assert.ok(angleBetween(viewRotation('sensors+seated', look, phone), multiply(rotationY(0.4), phone)) < 1e-6);
  assert.equal(viewRotation('sensors', look, phone), phone);
});
