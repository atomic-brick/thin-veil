// Tests for the quaternion helpers in sdk/orientation/core/math.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  identity, multiply, conjugate, rotationX, rotationY, rotationZ, rotateVector,
  eulerYXZ, slerp, angleBetween, wrapAngle, normalize, toRadians,
} from '../sdk/orientation/core/math.js';

const DEG = Math.PI / 180;
const FORWARD = { x: 0, y: 0, z: -1 };

function assertClose(actual, expected, label = 'value', epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${label}: expected ${expected}, got ${actual}`);
}

function assertVector(actual, expected, epsilon = 1e-9) {
  for (const axis of ['x', 'y', 'z']) assertClose(actual[axis], expected[axis], axis, epsilon);
}

function assertSameRotation(actual, expected, epsilon = 1e-6) {
  const angle = angleBetween(normalize(actual), normalize(expected));
  assert.ok(angle <= epsilon, `rotations differ by ${angle / DEG}°: ${JSON.stringify(actual)} vs ${JSON.stringify(expected)}`);
}

test('positive yaw turns left and positive pitch looks up', () => {
  assertVector(rotateVector(rotationY(90 * DEG), FORWARD), { x: -1, y: 0, z: 0 });
  assertVector(rotateVector(rotationX(90 * DEG), FORWARD), { x: 0, y: 1, z: 0 });
  assertVector(rotateVector(rotationZ(90 * DEG), { x: 0, y: 1, z: 0 }), { x: -1, y: 0, z: 0 });
});

test('a × b turns by b first, then by a', () => {
  const tiltThenTurn = multiply(rotationY(90 * DEG), rotationX(90 * DEG));
  const turnThenTilt = multiply(rotationX(90 * DEG), rotationY(90 * DEG));
  assertVector(rotateVector(tiltThenTurn, FORWARD), { x: 0, y: 1, z: 0 });
  assertVector(rotateVector(turnThenTilt, FORWARD), { x: -1, y: 0, z: 0 });
  assertSameRotation(multiply(identity(), rotationY(0.3)), rotationY(0.3));
});

test('the conjugate undoes a rotation', () => {
  const q = multiply(rotationY(0.7), rotationX(-0.4));
  assertSameRotation(multiply(q, conjugate(q)), identity());
});

test('eulerYXZ splits a rotation into yaw, pitch and roll', () => {
  const cases = [
    [0, 0, 0],
    [30, 0, 0],
    [-120, 20, 0],
    [170, -45, 10],
    [45, 80, -30],
  ];
  for (const [yaw, pitch, roll] of cases) {
    const q = multiply(multiply(rotationY(yaw * DEG), rotationX(pitch * DEG)), rotationZ(roll * DEG));
    const angles = eulerYXZ(q);
    const label = `[${yaw}, ${pitch}, ${roll}]`;
    assertClose(angles.yaw, yaw * DEG, `yaw of ${label}`);
    assertClose(angles.pitch, pitch * DEG, `pitch of ${label}`);
    assertClose(angles.roll, roll * DEG, `roll of ${label}`);
  }
});

test('looking straight down, yaw is the heading of the view\'s up direction', () => {
  const q = multiply(rotationY(40 * DEG), rotationX(-90 * DEG));
  const angles = eulerYXZ(q);
  assertClose(angles.yaw, 40 * DEG, 'yaw', 1e-6);
  assertClose(angles.pitch, -90 * DEG, 'pitch', 1e-3);
  assert.equal(angles.roll, 0);
});

test('slerp moves along the shortest path', () => {
  const quarter = rotationY(90 * DEG);
  assertSameRotation(slerp(identity(), quarter, 0), identity());
  assertSameRotation(slerp(identity(), quarter, 1), quarter);
  assertSameRotation(slerp(identity(), quarter, 0.5), rotationY(45 * DEG));
  // -q is the same rotation as q, and the path must not go the long way round.
  const flipped = { x: -quarter.x, y: -quarter.y, z: -quarter.z, w: -quarter.w };
  assertSameRotation(slerp(identity(), flipped, 0.5), rotationY(45 * DEG));
  // Nearly equal rotations take the straight-line branch.
  assertSameRotation(slerp(identity(), rotationY(0.01), 0.5), rotationY(0.005));
});

test('angles wrap into (-π, π]', () => {
  assertClose(wrapAngle(0), 0);
  assertClose(wrapAngle(Math.PI), Math.PI);
  assertClose(wrapAngle(-Math.PI), Math.PI);
  assertClose(wrapAngle(1.5 * Math.PI), -0.5 * Math.PI);
  assertClose(wrapAngle(-1.5 * Math.PI), 0.5 * Math.PI);
  assertClose(wrapAngle(7 * Math.PI), Math.PI);
  assertClose(toRadians(180), Math.PI);
});

test('angleBetween measures the turn from one rotation to another', () => {
  assertClose(angleBetween(identity(), rotationY(30 * DEG)), 30 * DEG);
  assertClose(angleBetween(rotationX(0.2), rotationX(0.2)), 0, 'same', 1e-7);
});
