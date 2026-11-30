// Tests for the rotation from the phone in sdk/orientation/core/device.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deviceRotation } from '../sdk/orientation/core/device.js';
import { identity, rotateVector, eulerYXZ, angleBetween, wrapAngle } from '../sdk/orientation/core/math.js';

const DEG = Math.PI / 180;
const FORWARD = { x: 0, y: 0, z: -1 };
const UP = { x: 0, y: 1, z: 0 };

function assertClose(actual, expected, label = 'value', epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label}: expected ${expected}, got ${actual}`);
}

function assertVector(actual, expected, epsilon = 1e-9) {
  for (const axis of ['x', 'y', 'z']) assertClose(actual[axis], expected[axis], axis, epsilon);
}

function assertSameRotation(actual, expected, epsilon = 1e-6) {
  const angle = angleBetween(actual, expected);
  assert.ok(angle <= epsilon, `rotations differ by ${angle / DEG}°`);
}

test('an upright phone in portrait looks straight ahead, with its top edge up', () => {
  const q = deviceRotation({ alpha: 0, beta: 90, gamma: 0 });
  assertSameRotation(q, identity());
  assertVector(rotateVector(q, FORWARD), FORWARD);
  assertVector(rotateVector(q, UP), UP);
});

test('a phone lying flat with the screen up looks straight down', () => {
  const q = deviceRotation({ alpha: 0, beta: 0, gamma: 0 });
  assertVector(rotateVector(q, FORWARD), { x: 0, y: -1, z: 0 });
  // The top edge points the way an upright phone would face.
  assertVector(rotateVector(q, UP), FORWARD);
});

test('a phone lying flat with the screen down looks straight up', () => {
  for (const beta of [180, -180]) {
    assertVector(rotateVector(deviceRotation({ alpha: 0, beta, gamma: 0 }), FORWARD), UP);
  }
});

test('alpha turns the view left, so the heading follows alpha', () => {
  for (const alpha of [30, 90, 135, 180, 270]) {
    const angles = eulerYXZ(deviceRotation({ alpha, beta: 90, gamma: 0 }));
    assertClose(wrapAngle(angles.yaw - alpha * DEG), 0, `yaw for alpha ${alpha}`);
    assertClose(angles.pitch, 0, `pitch for alpha ${alpha}`);
  }
  assertVector(rotateVector(deviceRotation({ alpha: 90, beta: 90, gamma: 0 }), FORWARD), { x: -1, y: 0, z: 0 });
});

test('beta below 90 tilts the view down, and above 90 tilts it up', () => {
  assertClose(eulerYXZ(deviceRotation({ alpha: 0, beta: 60, gamma: 0 })).pitch, -30 * DEG);
  assertClose(eulerYXZ(deviceRotation({ alpha: 0, beta: 120, gamma: 0 })).pitch, 30 * DEG);
});

test('positive gamma tips the phone\'s right edge down', () => {
  // Lying flat with the right edge 30° down, the back of the phone points down and to the left.
  const q = deviceRotation({ alpha: 0, beta: 0, gamma: 30 });
  assertVector(rotateVector(q, FORWARD), { x: -0.5, y: -Math.sqrt(3) / 2, z: 0 });
});

test('angle sets that describe the same pose give the same rotation', () => {
  // Upright, alpha and gamma turn about the same axis, so only their sum matters.
  assertSameRotation(deviceRotation({ alpha: 30, beta: 90, gamma: 20 }), deviceRotation({ alpha: 50, beta: 90, gamma: 0 }));
  assertSameRotation(deviceRotation({ alpha: 10, beta: 90, gamma: -40 }), deviceRotation({ alpha: 330, beta: 90, gamma: 0 }));
  // Wrapping alpha at 360 and beta at 180 changes nothing.
  assertSameRotation(deviceRotation({ alpha: 359, beta: 45, gamma: 10 }), deviceRotation({ alpha: -1, beta: 45, gamma: 10 }));
  assertSameRotation(deviceRotation({ alpha: 10, beta: 180, gamma: 5 }), deviceRotation({ alpha: 10, beta: -180, gamma: 5 }));
  // (alpha + 180, 180 - beta, gamma + 180) is the same pose as (alpha, beta, gamma).
  assertSameRotation(deviceRotation({ alpha: 40, beta: 100, gamma: 30 }), deviceRotation({ alpha: 220, beta: 80, gamma: 210 }));
});

test('when the reported angles jump, the rotation moves only as far as the phone did', () => {
  // Gamma must stay in [-90, 90), so a phone rolled past 90° is reported with
  // alpha and beta jumping by 180°. Here the phone rolls from 89.5° to 90.5°.
  const before = deviceRotation({ alpha: 0, beta: 0, gamma: 89.5 });
  const after = deviceRotation({ alpha: 180, beta: 180, gamma: -89.5 });
  assertClose(angleBetween(before, after), 1 * DEG, 'turn', 1e-9);
});

test('the screen angle turns the view about its own axis, so landscape stays level', () => {
  // Upright, turned to landscape with the top edge to the left: alpha 90, beta 0, gamma -90.
  const reading = { alpha: 90, beta: 0, gamma: -90 };
  const sideways = deviceRotation(reading, 0);
  assertVector(rotateVector(sideways, FORWARD), FORWARD);
  assertVector(rotateVector(sideways, UP), { x: -1, y: 0, z: 0 });
  // The page turns with the phone, and the screen angle turns the view back upright.
  assertSameRotation(deviceRotation(reading, 90), identity());
});
