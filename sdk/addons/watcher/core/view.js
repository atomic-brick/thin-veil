// Where the player looks, and what is in view. Pure: the view comes in as a quaternion,
// as orientation.getRotation() returns it, with -Z forward and +Y up.

/** She is in view while she is within this angle of the look direction, in radians (50°). */
export const VIEW_ANGLE = (50 * Math.PI) / 180;

/** Where the player's eyes are above the floor, and where on her to look, in metres. */
export const EYE_HEIGHT = 1.5;
export const CHEST_HEIGHT = 1.2;

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** @typedef {{ x: number, y: number, z: number, w: number }} Quaternion */

/**
 * The direction the player looks, as a unit-length [x, y, z], or null when the quaternion isn't a number.
 * @param {Quaternion | null | undefined} rotation
 * @returns {[number, number, number] | null}
 */
export function forwardOf(rotation) {
  if (!rotation || ![rotation.x, rotation.y, rotation.z, rotation.w].every(isNumber)) return null;
  const { x, y, z, w } = rotation;
  // The quaternion turns (0, 0, -1).
  const forward = [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))];
  const length = Math.hypot(...forward);
  return length < 1e-9 ? null : [forward[0] / length, forward[1] / length, forward[2] / length];
}

/**
 * The direction the player looks along the floor, as a unit-length [x, z], or null when they look straight up or down.
 * @param {Quaternion | null | undefined} rotation
 * @returns {[number, number] | null}
 */
export function groundForward(rotation) {
  const forward = forwardOf(rotation);
  if (!forward) return null;
  const length = Math.hypot(forward[0], forward[2]);
  return length < 0.05 ? null : [forward[0] / length, forward[2] / length];
}

/**
 * The angle between where the player looks and a point, in radians, or null when it can't be told.
 * @param {Quaternion | null | undefined} rotation
 * @param {[number, number, number]} eye  Where the player's eyes are.
 * @param {[number, number, number]} point
 * @returns {number | null}
 */
export function viewAngle(rotation, eye, point) {
  const forward = forwardOf(rotation);
  if (!forward) return null;
  const toward = [point[0] - eye[0], point[1] - eye[1], point[2] - eye[2]];
  const length = Math.hypot(...toward);
  if (length < 1e-9) return null;
  const dot = forward[0] * toward[0] + forward[1] * toward[1] + forward[2] * toward[2];
  return Math.acos(Math.min(1, Math.max(-1, dot / length)));
}

/**
 * Whether an angle from viewAngle() is in view. An angle that couldn't be told counts as out of view.
 * @param {number | null | undefined} angle
 * @returns {boolean}
 */
export function isInView(angle) {
  return isNumber(angle) && angle <= VIEW_ANGLE;
}
