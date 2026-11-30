// Small vector and quaternion helpers for the space's pure code. Vectors are
// [x, y, z] arrays. Quaternions are { x, y, z, w } objects, the shape
// orientation.getRotation() returns. Candidates for sdk/shared/math.js.

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {{ x: number, y: number, z: number, w: number }} Quat */

/** @type {Readonly<Quat>} */
export const IDENTITY = Object.freeze({ x: 0, y: 0, z: 0, w: 1 });

/** @returns {Vec3} */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** @returns {Vec3} */
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @returns {Vec3} */
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);

/**
 * The vector at unit length, or [0, 0, 0] for a zero vector.
 * @param {Vec3} a
 * @returns {Vec3}
 */
export function normalize(a) {
  const n = length(a);
  return n === 0 ? [0, 0, 0] : scale(a, 1 / n);
}

/**
 * Rotates a vector by a unit quaternion.
 * @param {Quat} q
 * @param {Vec3} v
 * @returns {Vec3}
 */
export function rotate(q, v) {
  // v' = v + w·t + u × t, where u = (x, y, z) and t = 2 (u × v)
  const { x, y, z, w } = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + (y * tz - z * ty),
    v[1] + w * ty + (z * tx - x * tz),
    v[2] + w * tz + (x * ty - y * tx),
  ];
}

/**
 * A turn of `angle` radians about a unit axis, counter-clockwise when the
 * axis points at you (the right-hand rule).
 * @param {Vec3} axis
 * @param {number} angle
 * @returns {Quat}
 */
export function axisAngle(axis, angle) {
  const s = Math.sin(angle / 2);
  return { x: axis[0] * s, y: axis[1] * s, z: axis[2] * s, w: Math.cos(angle / 2) };
}

/**
 * The product a × b: rotating by b, then by a.
 * @param {Quat} a
 * @param {Quat} b
 * @returns {Quat}
 */
export function multiply(a, b) {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}
