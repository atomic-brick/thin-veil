// Tests for the compass headings in sdk/orientation/core/compass.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { iosCompassHeading, absoluteCompassHeading, compassSample } from '../sdk/orientation/core/compass.js';
import { deviceRotation } from '../sdk/orientation/core/device.js';

const DEG = Math.PI / 180;

function assertClose(actual, expected, label = 'value', epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label}: expected ${expected}, got ${actual}`);
}

test('iOS compass headings turn into counter-clockwise radians', () => {
  // webkitCompassHeading is clockwise from north: east is 90, west is 270.
  assertClose(iosCompassHeading(0, 10), 0, 'north');
  assertClose(iosCompassHeading(90, 10), -90 * DEG, 'east');
  assertClose(iosCompassHeading(270, 10), 90 * DEG, 'west');
});

test('iOS compass headings count only when accurate to 25° or better', () => {
  assert.equal(iosCompassHeading(90, -1), null);
  assert.equal(iosCompassHeading(90, 30), null);
  assert.equal(iosCompassHeading(90, undefined), null);
  assert.equal(iosCompassHeading(undefined, 5), null);
  assert.equal(iosCompassHeading(Number.NaN, 5), null);
  assert.notEqual(iosCompassHeading(90, 25), null);
});

test('Android absolute readings give the same heading as iOS for the same pose', () => {
  // Upright, facing west: absolute alpha is 90 (counter-clockwise from north), and iOS would say 270.
  assertClose(absoluteCompassHeading({ alpha: 90, beta: 90, gamma: 0 }), iosCompassHeading(270, 5), 'west');
  assertClose(absoluteCompassHeading({ alpha: 0, beta: 80, gamma: 0 }), 0, 'north, tipped forward');
});

test('compass readings pair with the phone\'s heading only while the view is near level', () => {
  const upright = deviceRotation({ alpha: 40, beta: 90, gamma: 0 });
  assert.deepEqual(Object.keys(compassSample(0.5, upright)), ['compass', 'sensor']);
  assertClose(compassSample(0.5, upright).sensor, 40 * DEG, 'sensor heading');
  assert.notEqual(compassSample(0.5, deviceRotation({ alpha: 40, beta: 65, gamma: 0 })), null);
  // Looking 45° down, or straight down at the floor, the heading is unsteady.
  assert.equal(compassSample(0.5, deviceRotation({ alpha: 40, beta: 45, gamma: 0 })), null);
  assert.equal(compassSample(0.5, deviceRotation({ alpha: 40, beta: 0, gamma: 0 })), null);
});
