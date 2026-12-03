// Lights that follow an object (a light's `follow` in scene.js): how bright
// the light is for the object's use progress. Pure.

/**
 * How much of its brightness a following light keeps, for the followed
 * object's use progress: 1 at no progress, 0 at full progress, and never
 * below 0 or above 1. A value that isn't a number counts as no progress.
 * @param {number} progress  From 0 to 1, as object:used reports it.
 * @returns {number}
 */
export function followScale(progress) {
  if (typeof progress !== 'number' || !Number.isFinite(progress)) return 1;
  return Math.min(1, Math.max(0, 1 - progress));
}

/**
 * Where a following light sits: the object's position plus the light's offset.
 * @param {import('./scene-format.js').Vec3} position  The followed object's position.
 * @param {import('./scene-format.js').Vec3} [offset]  The light's offset. Default [0, 0, 0].
 * @returns {import('./scene-format.js').Vec3}
 */
export function followPosition(position, offset = [0, 0, 0]) {
  return [position[0] + offset[0], position[1] + offset[1], position[2] + offset[2]];
}
