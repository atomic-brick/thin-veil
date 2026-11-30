// Tests for the targeting math: rays through the screen center and the hand
// point, rays against boxes, and the nearest target within reach.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screenRay, rayBox, growBox, pickTarget, MIN_TARGET_SIZE } from '../sdk/space/core/targeting.js';
import { rotate, axisAngle, multiply, normalize, IDENTITY } from '../sdk/space/core/math.js';

const close = (actual, expected, message) => {
  assert.equal(actual.length, expected.length, message);
  actual.forEach((value, k) => assert.ok(Math.abs(value - expected[k]) < 1e-9, `${message ?? ''} [${actual}] is not [${expected}]`));
};

const UP = [0, 1, 0];
const RIGHT = [1, 0, 0];
const camera = (rotation = IDENTITY, extra = {}) => ({ position: [0, 1.5, 0], rotation, fov: 70, aspect: 0.5, ...extra });
const CENTER = { x: 0.5, y: 0.5 };
const box = (id, center, size = [0.4, 0.4, 0.4]) => ({
  id,
  min: center.map((c, k) => c - size[k] / 2),
  max: center.map((c, k) => c + size[k] / 2),
});

test('rotate and axisAngle follow the right-hand rule, and multiply applies the right one first', () => {
  close(rotate(axisAngle(UP, Math.PI / 2), [0, 0, -1]), [-1, 0, 0], 'turning left from forward faces −X');
  close(rotate(axisAngle(RIGHT, Math.PI / 6), [0, 0, -1]), [0, 0.5, -Math.sqrt(3) / 2], 'tilting up raises the view');
  const yawThenPitch = multiply(axisAngle(UP, Math.PI / 2), axisAngle(RIGHT, Math.PI / 6));
  close(rotate(yawThenPitch, [0, 0, -1]), [-Math.sqrt(3) / 2, 0.5, 0]);
  close(normalize([3, 0, 4]), [0.6, 0, 0.8]);
  close(normalize([0, 0, 0]), [0, 0, 0]);
});

test('the center ray looks where the camera looks, from the camera', () => {
  const ahead = screenRay(camera(), CENTER);
  close(ahead.origin, [0, 1.5, 0]);
  close(ahead.direction, [0, 0, -1]);
  close(screenRay(camera(axisAngle(UP, Math.PI / 2)), CENTER).direction, [-1, 0, 0], 'turned left');
  close(screenRay(camera(axisAngle(UP, -Math.PI)), CENTER).direction, [0, 0, 1], 'turned around');
});

test('a hand point off center tilts the ray by the field of view and aspect', () => {
  const square = camera(IDENTITY, { fov: 90, aspect: 1 });
  close(screenRay(square, { x: 0, y: 0 }).direction, normalize([-1, 1, -1]), 'top left corner');
  close(screenRay(square, { x: 1, y: 1 }).direction, normalize([1, -1, -1]), 'bottom right corner');
  const tall = camera(IDENTITY, { fov: 60, aspect: 0.5 });
  const half = Math.tan(Math.PI / 6);
  close(screenRay(tall, { x: 1, y: 0.5 }).direction, normalize([half * 0.5, 0, -1]), 'right edge of a portrait screen');
  const turned = camera(axisAngle(UP, Math.PI / 2), { fov: 90, aspect: 1 });
  close(screenRay(turned, { x: 1, y: 0.5 }).direction, normalize([-1, 0, -1]), 'right edge, turned left');
});

test('rayBox gives the entry distance, 0 from inside, and null for misses and boxes behind', () => {
  const ray = { origin: [0, 1.5, 0], direction: [0, 0, -1] };
  assert.ok(Math.abs(rayBox(ray, [-0.2, 1.3, -2.1], [0.2, 1.7, -1.9]) - 1.9) < 1e-9);
  assert.equal(rayBox(ray, [0.5, 1.3, -2.1], [0.9, 1.7, -1.9]), null, 'off to the side');
  assert.equal(rayBox(ray, [-0.2, 1.3, 1.9], [0.2, 1.7, 2.1]), null, 'behind the camera');
  assert.equal(rayBox(ray, [-1, 0, -1], [1, 2, 1]), 0, 'starting inside');
  assert.equal(rayBox(ray, [-0.2, 1.8, -3], [0.2, 2, -1]), null, 'parallel to a slab and outside it');
  const slanted = { origin: [0, 1.5, 0], direction: normalize([1, 0, -1]) };
  assert.ok(Math.abs(rayBox(slanted, [0.9, 1, -1.1], [1.1, 2, -0.9]) - Math.SQRT2 * 0.9) < 1e-9, 'at an angle');
});

test('growBox brings small sides up to the minimum and leaves large ones alone', () => {
  const { min, max } = growBox([0, 0, 0], [0.02, 1, 0.5]);
  close(min, [0.01 - MIN_TARGET_SIZE / 2, 0, 0]);
  close(max, [0.01 + MIN_TARGET_SIZE / 2, 1, 0.5]);
  assert.equal(MIN_TARGET_SIZE, 0.2);
});

test('pickTarget takes the nearest hit, ties to the first, and nothing past reach', () => {
  const ray = screenRay(camera(), CENTER);
  const near = box('near', [0, 1.5, -1]);
  const far = box('far', [0, 1.5, -2]);
  assert.deepEqual(pickTarget(ray, [far, near], 3), { id: 'near', distance: 0.8 });
  assert.equal(pickTarget(ray, [far, box('twin', [0, 1.5, -2])], 3).id, 'far');
  assert.equal(pickTarget(ray, [box('edge', [0, 1.5, -3.2])], 3).id, 'edge', 'entry at exactly 3 m is in reach');
  assert.equal(pickTarget(ray, [box('past', [0, 1.5, -3.21])], 3), null, 'entry just past reach');
  assert.equal(pickTarget(ray, [], 3), null);
  assert.equal(pickTarget(ray, [box('behind', [0, 1.5, 1])], 3), null);
});

test('a small object counts as 0.2 m wide, so it is easy to hit', () => {
  const ray = screenRay(camera(), CENTER);
  const coin = box('coin', [0.08, 1.5, -1], [0.02, 0.02, 0.005]);
  assert.equal(pickTarget(ray, [coin], 3).id, 'coin', '8 cm off center still hits');
  assert.equal(pickTarget(ray, [box('coin', [0.11, 1.5, -1], [0.02, 0.02, 0.005])], 3), null, '11 cm off center misses');
});

test('the hand point targets what is under it, not what is in the center', () => {
  const cam = camera(IDENTITY, { fov: 90, aspect: 1 });
  const left = box('left', [-1, 1.5, -1]);
  const middle = box('middle', [0, 1.5, -1]);
  assert.equal(pickTarget(screenRay(cam, { x: 0, y: 0.5 }), [left, middle], 3).id, 'left');
  assert.equal(pickTarget(screenRay(cam, CENTER), [left, middle], 3).id, 'middle');
});
