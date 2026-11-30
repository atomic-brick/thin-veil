// Tests for the calibration math in sdk/orientation/core/reference.js.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordReference, applyReference, NO_REFERENCE } from '../sdk/orientation/core/reference.js';
import { deviceRotation } from '../sdk/orientation/core/device.js';
import {
  identity, multiply, rotationX, rotationY, rotationZ, rotateVector, eulerYXZ, angleBetween, wrapAngle,
} from '../sdk/orientation/core/math.js';

const DEG = Math.PI / 180;
const FORWARD = { x: 0, y: 0, z: -1 };
const RIGHT = { x: 1, y: 0, z: 0 };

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

/** A phone pose from yaw, pitch and roll in degrees. */
const pose = (yaw, pitch, roll = 0) => multiply(multiply(rotationY(yaw * DEG), rotationX(pitch * DEG)), rotationZ(roll * DEG));

const POSES = [
  [0, 0],
  [37, 0],
  [-150, -20],
  [90, -45],
  [200, 15],
  [-10, -80],
];

test('before calibration, rotations are used as they are', () => {
  const q = pose(30, -10);
  assertSameRotation(applyReference(NO_REFERENCE, q), q);
});

test('at the calibration pose, the view looks forward and level', () => {
  for (const [yaw, pitch] of POSES) {
    const q = pose(yaw, pitch);
    assertSameRotation(applyReference(recordReference(q), q), identity());
  }
  // The same, from real readings: a phone tipped forward 25° and facing alpha 120.
  const reading = deviceRotation({ alpha: 120, beta: 65, gamma: 0 });
  assertSameRotation(applyReference(recordReference(reading), reading), identity());
});

test('turning in place changes the heading by the same angle, and the view stays level', () => {
  for (const [yaw, pitch] of POSES) {
    const reference = recordReference(pose(yaw, pitch));
    for (const turn of [15, 90, -120, 180]) {
      const angles = eulerYXZ(applyReference(reference, pose(yaw + turn, pitch)));
      assertClose(wrapAngle(angles.yaw - turn * DEG), 0, `heading after turning ${turn}° from ${yaw}°`, 1e-7);
      assertClose(angles.pitch, 0, `pitch after turning ${turn}°`, 1e-7);
      assertClose(angles.roll, 0, `roll after turning ${turn}°`, 1e-7);
    }
  }
});

test('tilting after calibration tilts the view by the same angle from level', () => {
  for (const [yaw, pitch] of POSES) {
    const calibrated = pose(yaw, pitch);
    const reference = recordReference(calibrated);
    for (const tilt of [10, -30, 45]) {
      const tilted = multiply(calibrated, rotationX(tilt * DEG));
      const angles = eulerYXZ(applyReference(reference, tilted));
      assertClose(angles.pitch, tilt * DEG, `pitch after tilting ${tilt}° from ${pitch}°`, 1e-7);
      assertClose(wrapAngle(angles.yaw), 0, `heading after tilting ${tilt}°`, 1e-7);
    }
  }
});

test('a sideways roll at calibration is kept, so the horizon follows gravity', () => {
  const rolled = pose(60, -20, 12);
  const reference = recordReference(rolled);
  // Only the forward-and-back tilt becomes level: the view looks straight ahead, still rolled.
  const view = applyReference(reference, rolled);
  assertVector(rotateVector(view, FORWARD), FORWARD, 1e-9);
  // The roll matches how far the phone's right edge is above level: about 11.3° here.
  const edgeAboveLevel = Math.asin(rotateVector(rolled, RIGHT).y);
  assertClose(eulerYXZ(view).roll, edgeAboveLevel, 'roll');
  assert.ok(edgeAboveLevel > 11 * DEG && edgeAboveLevel < 12 * DEG);
  // At every pose, the view's right edge sits as high or low as the phone's.
  for (const [yaw, pitch, roll] of [[60, -20, 12], [100, 10, -5], [-30, -60, 30], [170, 40, 0]]) {
    const q = pose(yaw, pitch, roll);
    assertClose(rotateVector(applyReference(reference, q), RIGHT).y, rotateVector(q, RIGHT).y, `right edge at ${yaw}, ${pitch}, ${roll}`);
  }
});

test('calibrating with the phone flat makes its top edge forward', () => {
  // Flat on the palm, screen up, facing alpha 30: the camera looks straight down.
  const flat = deviceRotation({ alpha: 30, beta: 0, gamma: 0 });
  const reference = recordReference(flat);
  assertClose(reference.tilt, -90 * DEG, 'tilt');
  assertSameRotation(applyReference(reference, flat), identity());
  // Raising the phone to upright then looks straight up.
  const upright = applyReference(reference, deviceRotation({ alpha: 30, beta: 90, gamma: 0 }));
  assertVector(rotateVector(upright, FORWARD), { x: 0, y: 1, z: 0 }, 1e-9);
});

test('recalibrating removes drift', () => {
  // Calibrated facing alpha 0. Later the gyroscope drifts, and the same pose reads alpha 10.
  const reference = recordReference(deviceRotation({ alpha: 0, beta: 90, gamma: 0 }));
  const drifted = deviceRotation({ alpha: 10, beta: 90, gamma: 0 });
  assertClose(eulerYXZ(applyReference(reference, drifted)).yaw, 10 * DEG, 'heading with drift');
  const again = recordReference(drifted);
  assertClose(eulerYXZ(applyReference(again, drifted)).yaw, 0, 'heading after recalibrating');
});
