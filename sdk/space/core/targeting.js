// Targeting math: the ray through a point on the screen, a ray against a
// box, and the nearest target within reach. Pure: the browser code passes in
// the camera pose and each targetable object's world-space box.

import { normalize, rotate } from './math.js';

/** @typedef {import('./math.js').Vec3} Vec3 */
/** @typedef {import('./math.js').Quat} Quat */

/** Objects smaller than this on a side, in metres, are targeted as if they were this size. */
export const MIN_TARGET_SIZE = 0.2;

/**
 * @typedef {object} CameraPose
 * @property {Vec3} position
 * @property {Quat} rotation  Looks along −Z at the identity, with +Y up.
 * @property {number} fov  Vertical field of view, in degrees.
 * @property {number} aspect  Width divided by height.
 */

/**
 * @typedef {object} Ray
 * @property {Vec3} origin
 * @property {Vec3} direction  Unit length.
 */

/**
 * @typedef {object} TargetBox
 * @property {string} id
 * @property {Vec3} min
 * @property {Vec3} max
 */

/**
 * The ray from the camera through a point on the screen.
 * @param {CameraPose} camera
 * @param {{ x: number, y: number }} point  0 to 1 across and down the screen. { x: 0.5, y: 0.5 } is the center.
 * @returns {Ray}
 */
export function screenRay(camera, point) {
  const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
  const local = /** @type {Vec3} */ ([(2 * point.x - 1) * tanHalf * camera.aspect, (1 - 2 * point.y) * tanHalf, -1]);
  return { origin: [camera.position[0], camera.position[1], camera.position[2]], direction: normalize(rotate(camera.rotation, local)) };
}

/**
 * How far along the ray it enters the box: 0 when it starts inside, and null
 * when it misses or the box is behind.
 * @param {Ray} ray
 * @param {Vec3} min
 * @param {Vec3} max
 * @returns {number | null}
 */
export function rayBox(ray, min, max) {
  let near = 0;
  let far = Infinity;
  for (let axis = 0; axis < 3; axis++) {
    const origin = ray.origin[axis];
    const direction = ray.direction[axis];
    if (Math.abs(direction) < 1e-12) {
      if (origin < min[axis] || origin > max[axis]) return null;
      continue;
    }
    let enter = (min[axis] - origin) / direction;
    let leave = (max[axis] - origin) / direction;
    if (enter > leave) [enter, leave] = [leave, enter];
    if (enter > near) near = enter;
    if (leave < far) far = leave;
    if (near > far) return null;
  }
  return near;
}

/**
 * Grows a box to at least `size` on each side, around its center.
 * @param {Vec3} min
 * @param {Vec3} max
 * @param {number} [size]
 * @returns {{ min: Vec3, max: Vec3 }}
 */
export function growBox(min, max, size = MIN_TARGET_SIZE) {
  /** @type {Vec3} */
  const grownMin = [min[0], min[1], min[2]];
  /** @type {Vec3} */
  const grownMax = [max[0], max[1], max[2]];
  for (let axis = 0; axis < 3; axis++) {
    if (max[axis] - min[axis] < size) {
      const center = (min[axis] + max[axis]) / 2;
      grownMin[axis] = center - size / 2;
      grownMax[axis] = center + size / 2;
    }
  }
  return { min: grownMin, max: grownMax };
}

/**
 * The nearest box the ray hits within reach, with small boxes grown to the
 * minimum size. Ties go to the earlier box.
 * @param {Ray} ray
 * @param {TargetBox[]} boxes  The targetable objects only.
 * @param {number} reach  In metres.
 * @returns {{ id: string, distance: number } | null}
 */
export function pickTarget(ray, boxes, reach) {
  let best = null;
  for (const box of boxes) {
    const grown = growBox(box.min, box.max);
    const distance = rayBox(ray, grown.min, grown.max);
    if (distance === null || distance > reach) continue;
    if (best === null || distance < best.distance) best = { id: box.id, distance };
  }
  return best;
}
