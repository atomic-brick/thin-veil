// Quaternion helpers for looking around. Pure: no browser APIs and no clock
// reads. Rotations are unit quaternions { x, y, z, w } in a right-handed
// world with +Y up, where the identity rotation looks along -Z.

/**
 * @typedef {object} Quaternion
 * @property {number} x
 * @property {number} y
 * @property {number} z
 * @property {number} w
 */

/**
 * @typedef {object} Vector3
 * @property {number} x
 * @property {number} y
 * @property {number} z
 */

/**
 * @typedef {object} EulerYXZ
 * @property {number} yaw  Turn about +Y in radians, in (-π, π]. Positive turns left.
 * @property {number} pitch  Tilt in radians, in [-π/2, π/2]. Positive looks up.
 * @property {number} roll  Roll about the view axis in radians, in (-π, π].
 */

/**
 * Converts degrees to radians.
 * @param {number} degrees
 * @returns {number}
 */
export function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Limits a number to a range.
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Wraps an angle into (-π, π].
 * @param {number} angle  Radians.
 * @returns {number}
 */
export function wrapAngle(angle) {
  const turn = 2 * Math.PI;
  let wrapped = angle % turn;
  if (wrapped <= -Math.PI) wrapped += turn;
  else if (wrapped > Math.PI) wrapped -= turn;
  return wrapped;
}

/**
 * The rotation that changes nothing.
 * @returns {Quaternion}
 */
export function identity() {
  return { x: 0, y: 0, z: 0, w: 1 };
}

/**
 * The product a × b. As a rotation, it turns by b first and then by a.
 * Seen the other way, b is a turn in a's own frame.
 * @param {Quaternion} a
 * @param {Quaternion} b
 * @returns {Quaternion}
 */
export function multiply(a, b) {
  return {
    x: a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y,
    y: a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
    z: a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

/**
 * Scales a quaternion to length 1. A zero quaternion becomes the identity.
 * @param {Quaternion} q
 * @returns {Quaternion}
 */
export function normalize(q) {
  const length = Math.hypot(q.x, q.y, q.z, q.w);
  if (length === 0 || !Number.isFinite(length)) return identity();
  return { x: q.x / length, y: q.y / length, z: q.z / length, w: q.w / length };
}

/**
 * The opposite rotation of a unit quaternion.
 * @param {Quaternion} q
 * @returns {Quaternion}
 */
export function conjugate(q) {
  return { x: -q.x, y: -q.y, z: -q.z, w: q.w };
}

/**
 * The dot product of two quaternions.
 * @param {Quaternion} a
 * @param {Quaternion} b
 * @returns {number}
 */
export function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
}

/**
 * A turn by `angle` radians about a unit axis, counter-clockwise when the
 * axis points at the viewer (the right-hand rule).
 * @param {Vector3} axis  Unit length.
 * @param {number} angle  Radians.
 * @returns {Quaternion}
 */
export function axisAngle(axis, angle) {
  const s = Math.sin(angle / 2);
  return { x: axis.x * s, y: axis.y * s, z: axis.z * s, w: Math.cos(angle / 2) };
}

/**
 * A turn about +X. Positive tilts the view up.
 * @param {number} angle  Radians.
 * @returns {Quaternion}
 */
export function rotationX(angle) {
  return { x: Math.sin(angle / 2), y: 0, z: 0, w: Math.cos(angle / 2) };
}

/**
 * A turn about +Y. Positive turns the view left.
 * @param {number} angle  Radians.
 * @returns {Quaternion}
 */
export function rotationY(angle) {
  return { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) };
}

/**
 * A turn about +Z. Positive rolls the view counter-clockwise.
 * @param {number} angle  Radians.
 * @returns {Quaternion}
 */
export function rotationZ(angle) {
  return { x: 0, y: 0, z: Math.sin(angle / 2), w: Math.cos(angle / 2) };
}

/**
 * Rotates a vector.
 * @param {Quaternion} q  Unit length.
 * @param {Vector3} v
 * @returns {Vector3}
 */
export function rotateVector(q, v) {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

/**
 * Splits a rotation into yaw, then pitch, then roll (three.js order 'YXZ'),
 * so that q = rotationY(yaw) × rotationX(pitch) × rotationZ(roll). When the
 * view points straight up or down, yaw takes the whole turn and roll is 0.
 * @param {Quaternion} q  Unit length.
 * @returns {EulerYXZ}
 */
export function eulerYXZ(q) {
  const { x, y, z, w } = q;
  const m13 = 2 * (x * z + w * y);
  const m23 = 2 * (y * z - w * x);
  const m33 = 1 - 2 * (x * x + y * y);
  const pitch = Math.asin(clamp(-m23, -1, 1));
  if (Math.abs(m23) < 0.9999999) {
    return {
      yaw: Math.atan2(m13, m33),
      pitch,
      roll: Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z)),
    };
  }
  return { yaw: Math.atan2(-2 * (x * z - w * y), 1 - 2 * (y * y + z * z)), pitch, roll: 0 };
}

/**
 * Moves from a toward b along the shortest path.
 * @param {Quaternion} a  Unit length.
 * @param {Quaternion} b  Unit length.
 * @param {number} t  0 gives a, 1 gives b.
 * @returns {Quaternion}
 */
export function slerp(a, b, t) {
  let cos = dot(a, b);
  let target = b;
  if (cos < 0) {
    // q and -q are the same rotation. Flip b so the path is the short one.
    cos = -cos;
    target = { x: -b.x, y: -b.y, z: -b.z, w: -b.w };
  }
  if (cos > 0.9995) {
    return normalize({
      x: a.x + (target.x - a.x) * t,
      y: a.y + (target.y - a.y) * t,
      z: a.z + (target.z - a.z) * t,
      w: a.w + (target.w - a.w) * t,
    });
  }
  const theta = Math.acos(cos);
  const sin = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / sin;
  const wb = Math.sin(t * theta) / sin;
  return {
    x: a.x * wa + target.x * wb,
    y: a.y * wa + target.y * wb,
    z: a.z * wa + target.z * wb,
    w: a.w * wa + target.w * wb,
  };
}

/**
 * The angle of the turn from a to b, in radians, in [0, π].
 * @param {Quaternion} a  Unit length.
 * @param {Quaternion} b  Unit length.
 * @returns {number}
 */
export function angleBetween(a, b) {
  return 2 * Math.acos(Math.min(1, Math.abs(dot(a, b))));
}
