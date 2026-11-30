// The built-in shapes an object or a piece of furniture can be instead of a
// model, and how to fit Three.js's unit geometry to a shape's size. Pure.

/** @typedef {import('./math.js').Vec3} Vec3 */

/** @type {readonly ('box' | 'cylinder' | 'sphere' | 'plane')[]} */
export const SHAPES = Object.freeze(['box', 'cylinder', 'sphere', 'plane']);

/**
 * The scale and rotation that turn a unit shape into one of `size`, centered
 * on the origin. The unit shapes are a 1 m box, a cylinder of radius 0.5 and
 * height 1 standing along y, a sphere of radius 0.5, and a 1 m plane facing +z.
 * @param {'box' | 'cylinder' | 'sphere' | 'plane'} shape
 * @param {Vec3} size  [x, y, z] in metres. A plane has exactly one 0, across its flat side.
 * @returns {{ scale: Vec3, rotation: Vec3 }}  The rotation is in radians, about x, y and z.
 */
export function shapePose(shape, size) {
  const [x, y, z] = size;
  if (shape !== 'plane') return { scale: [x, y, z], rotation: [0, 0, 0] };
  if (y === 0) return { scale: [x, z, 1], rotation: [-Math.PI / 2, 0, 0] };
  if (x === 0) return { scale: [z, y, 1], rotation: [0, Math.PI / 2, 0] };
  return { scale: [x, y, 1], rotation: [0, 0, 0] };
}
