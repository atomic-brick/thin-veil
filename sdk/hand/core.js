// Hand measures from MediaPipe's 21 hand landmarks.
// Pure: no browser APIs, and time comes from each frame's timestamp.

/** @typedef {{ x: number, y: number, z?: number }} Landmark one landmark in 0..1 video space */
/** @typedef {{ x: number, y: number }} Point a position in 0..1 screen space */

export const LANDMARK_COUNT = 21;
export const WRIST = 0;
export const THUMB_TIP = 4;
export const INDEX_BASE = 5;
export const INDEX_TIP = 8;
export const MIDDLE_BASE = 9;
export const PINKY_BASE = 17;

/**
 * Whether a value looks like one detected hand: 21 landmarks with numeric x and y.
 * @param {unknown} landmarks
 * @returns {boolean}
 */
export function isHand(landmarks) {
  return Array.isArray(landmarks)
    && landmarks.length >= LANDMARK_COUNT
    && landmarks.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
}

/**
 * Flips landmarks left to right, for a mirrored webcam.
 * @param {Landmark[]} landmarks
 * @returns {Landmark[]}
 */
export function mirrorLandmarks(landmarks) {
  return landmarks.map((p) => ({ ...p, x: 1 - p.x }));
}

function gap(a, b, aspect) {
  return Math.hypot((b.x - a.x) * aspect, b.y - a.y);
}

/**
 * Thumb tip to index tip distance divided by the hand size (wrist to middle finger base).
 * x is scaled by the video's width-to-height ratio, so distances are in true proportion.
 * @param {Landmark[]} landmarks
 * @param {number} [aspect] video width divided by height
 * @returns {number} Infinity when the hand size is zero
 */
export function pinchRatio(landmarks, aspect = 1) {
  const size = gap(landmarks[WRIST], landmarks[MIDDLE_BASE], aspect);
  return size > 0 ? gap(landmarks[THUMB_TIP], landmarks[INDEX_TIP], aspect) / size : Infinity;
}

/**
 * Angle in radians of the line from the index finger base to the pinky base, in -PI..PI.
 * @param {Landmark[]} landmarks
 * @param {number} [aspect] video width divided by height
 * @returns {number}
 */
export function wristAngle(landmarks, aspect = 1) {
  const a = landmarks[INDEX_BASE];
  const b = landmarks[PINKY_BASE];
  return Math.atan2(b.y - a.y, (b.x - a.x) * aspect);
}

/**
 * The middle of the thumb tip and the index tip, clamped to 0..1.
 * @param {Landmark[]} landmarks
 * @returns {Point}
 */
export function pinchPoint(landmarks) {
  const a = landmarks[THUMB_TIP];
  const b = landmarks[INDEX_TIP];
  return { x: clamp01((a.x + b.x) / 2), y: clamp01((a.y + b.y) / 2) };
}

/**
 * Wraps an angle to -PI..PI.
 * @param {number} angle radians
 * @returns {number}
 */
export function wrapAngle(angle) {
  const turn = 2 * Math.PI;
  const wrapped = angle - turn * Math.round(angle / turn);
  return wrapped === -Math.PI ? Math.PI : wrapped;
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}
