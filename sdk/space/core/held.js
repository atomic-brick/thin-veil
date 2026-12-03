// Where the held object is drawn: at the hand point while the camera sees the
// hand, and in the lower right corner otherwise, moving smoothly between the
// two. Pure: the time since the last frame comes in as a parameter.

/** @typedef {{ x: number, y: number }} Point  A position in 0..1 screen space, from the top left. */

/** Where a held object sits when there is no hand point: the lower right. */
export const HELD_CORNER = Object.freeze({ x: 0.75, y: 0.75 });
/** Time constant of the smoothing, in ms. The object catches up with the hand in about a quarter of a second. */
export const HELD_FOLLOW_MS = 90;
/** A held object stays this far inside the screen's edge, as a fraction of the screen, so it never leaves the view. */
export const HELD_MARGIN = 0.1;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/**
 * Moves a point toward a goal with an exponential filter. The same movement
 * takes the same time at any frame rate.
 * @param {Point} current
 * @param {Point} goal
 * @param {number} dt  Milliseconds since the last frame.
 * @param {number} [tau]  The time constant in ms.
 * @returns {Point}
 */
export function followPoint(current, goal, dt, tau = HELD_FOLLOW_MS) {
  const weight = 1 - Math.exp(-Math.max(0, dt) / tau);
  return { x: current.x + (goal.x - current.x) * weight, y: current.y + (goal.y - current.y) * weight };
}

/**
 * Where a screen point is on the plane the held object sits on, as an offset
 * from the center of the view, kept inside the screen's margin.
 * @param {Point} point  0..1 across and down.
 * @param {number} halfWidth  Half the view's width at that distance, in metres.
 * @param {number} halfHeight  Half the view's height at that distance.
 * @returns {{ x: number, y: number }}  Right and up are positive.
 */
export function heldOffset(point, halfWidth, halfHeight) {
  const x = clamp(point.x, HELD_MARGIN, 1 - HELD_MARGIN);
  const y = clamp(point.y, HELD_MARGIN, 1 - HELD_MARGIN);
  return { x: (2 * x - 1) * halfWidth, y: (1 - 2 * y) * halfHeight };
}
