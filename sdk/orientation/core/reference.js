// Calibration math: records "forward" and "level" from the phone's current
// rotation, and applies them to later rotations. Pure.

import { multiply, conjugate, rotateVector, rotationX, rotationY, eulerYXZ } from './math.js';

/**
 * What calibration recorded.
 * @typedef {object} Reference
 * @property {number} yaw  Heading of the level view at calibration, in radians.
 * @property {number} tilt  How far the phone was tilted about its own side-to-side axis, in radians. Negative is tilted down.
 */

/** The reference before any calibration: rotations are used as they are. */
export const NO_REFERENCE = Object.freeze({ yaw: 0, tilt: 0 });

/**
 * Records the current heading as forward and the current tilt as level.
 * The tilt is measured about the phone's own side-to-side axis, from
 * gravity, so a sideways roll at calibration isn't counted as tilt.
 * @param {import('./math.js').Quaternion} rotation  The phone's rotation, from deviceRotation().
 * @returns {Reference}
 */
export function recordReference(rotation) {
  // Which way is up, seen from the phone: x is its right edge, y its top edge, z its screen.
  const up = rotateVector(conjugate(rotation), { x: 0, y: 1, z: 0 });
  // When the right edge points straight up or down, there's no tilt to measure.
  const tilt = Math.hypot(up.y, up.z) < 1e-6 ? 0 : Math.atan2(-up.z, up.y);
  const level = multiply(rotation, rotationX(-tilt));
  return { yaw: eulerYXZ(level).yaw, tilt };
}

/**
 * Applies a reference: rotationY(-yaw) × rotation × rotationX(-tilt).
 * The turn on the left makes the recorded heading forward. The tilt on the
 * right acts in the phone's own frame, like a camera mounted on the phone at
 * that angle, so the view stays level as the player turns, and the horizon
 * always follows gravity.
 * @param {Reference} reference
 * @param {import('./math.js').Quaternion} rotation  The phone's rotation.
 * @returns {import('./math.js').Quaternion}
 */
export function applyReference(reference, rotation) {
  return multiply(multiply(rotationY(-reference.yaw), rotation), rotationX(-reference.tilt));
}
