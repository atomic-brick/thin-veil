// Moving the player on the floor: heading vectors, and bounds with walls.
// Pure: no browser APIs and no clock.
//
// Positions are { x, z } in metres. After calibration, -Z is forward and +X
// is to the right, as in Three.js.

/**
 * A point on the floor, in metres.
 * @typedef {object} Point
 * @property {number} x
 * @property {number} z
 */

/**
 * A rectangle on the floor, in metres.
 * @typedef {object} Rect
 * @property {number} minX
 * @property {number} maxX
 * @property {number} minZ
 * @property {number} maxZ
 */

/**
 * Where the player may walk: inside `area`, and never into a wall.
 * @typedef {object} Bounds
 * @property {Rect} [area]  The rectangle the player stays inside.
 * @property {Rect[]} [walls]  Rectangles the player can't enter.
 */

/**
 * Bounds after checkBounds: copied, with every edge a number.
 * @typedef {object} CheckedBounds
 * @property {Rect | null} area
 * @property {Rect[]} walls
 */

/**
 * The way the player faces. Heading 0 is the calibrated forward (-Z), and a
 * positive heading is turned to the left, as a Three.js rotation about +Y.
 * @param {number} heading  Yaw in radians.
 * @returns {Point}  A vector 1 m long.
 */
export function forwardOf(heading) {
  return { x: -Math.sin(heading), z: -Math.cos(heading) };
}

/**
 * The direction to the player's right.
 * @param {number} heading  Yaw in radians.
 * @returns {Point}  A vector 1 m long.
 */
export function rightOf(heading) {
  return { x: Math.cos(heading), z: -Math.sin(heading) };
}

/** Shows a bad value in an error message. */
export function shown(value) {
  if (typeof value === 'string') return `"${value}"`;
  if (value !== null && typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return 'an object';
    }
  }
  return String(value);
}

/** A number, or 0 for anything else, so bad input never moves the player. */
export const finite = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

const EDGES = ['minX', 'maxX', 'minZ', 'maxZ'];
const EXAMPLE = '{ minX: -2, maxX: 2, minZ: -3, maxZ: 3 }';

/** Checks one rectangle, and copies it. `path` names it in errors, such as bounds.walls[2]. */
function checkRect(rect, path) {
  if (rect === null || typeof rect !== 'object' || Array.isArray(rect)) {
    throw new Error(`${path} must be a rectangle in metres, such as ${EXAMPLE}, but it's ${shown(rect)}.`);
  }
  for (const edge of EDGES) {
    const value = rect[edge];
    if (value === undefined) {
      throw new Error(`${path}.${edge} is missing. Give each rectangle minX, maxX, minZ and maxZ in metres, such as ${EXAMPLE}.`);
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`${path}.${edge} must be a number of metres, but it's ${shown(value)}.`);
    }
  }
  for (const axis of ['X', 'Z']) {
    const min = rect[`min${axis}`];
    const max = rect[`max${axis}`];
    if (max < min) throw new Error(`${path}.max${axis} (${max}) is smaller than ${path}.min${axis} (${min}). Swap the two values.`);
  }
  return { minX: rect.minX, maxX: rect.maxX, minZ: rect.minZ, maxZ: rect.maxZ };
}

/**
 * Checks bounds and copies them. Errors name the field, such as
 * bounds.walls[2].maxX, and say how to fix it.
 * @param {Bounds} [bounds]  Leave it out for no limits.
 * @returns {CheckedBounds}
 */
export function checkBounds(bounds) {
  if (bounds === undefined || bounds === null) return { area: null, walls: [] };
  if (typeof bounds !== 'object' || Array.isArray(bounds)) {
    throw new Error(`bounds must be an object such as { area: ${EXAMPLE}, walls: [] }, but it's ${shown(bounds)}.`);
  }
  const area = bounds.area === undefined ? null : checkRect(bounds.area, 'bounds.area');
  if (bounds.walls !== undefined && !Array.isArray(bounds.walls)) {
    throw new Error(`bounds.walls must be a list of rectangles, such as [${EXAMPLE}], but it's ${shown(bounds.walls)}.`);
  }
  const walls = (bounds.walls ?? []).map((wall, k) => checkRect(wall, `bounds.walls[${k}]`));
  return { area, walls };
}

/**
 * Moves along one axis and stops at the first wall edge the move would
 * cross. A wall only blocks a move that starts outside it, so a player
 * inside a wall can walk out.
 */
function sweep(start, delta, across, walls, radius, axis, other) {
  let end = start + delta;
  for (const wall of walls) {
    if (across <= wall[`min${other}`] - radius || across >= wall[`max${other}`] + radius) continue;
    const near = wall[`min${axis}`] - radius;
    const far = wall[`max${axis}`] + radius;
    if (delta > 0 && start <= near && end > near) end = near;
    if (delta < 0 && start >= far && end < far) end = far;
  }
  return end;
}

/** Keeps one coordinate inside the area, `radius` from its edges. */
function keepInside(value, area, radius, axis) {
  if (!area) return value;
  const low = area[`min${axis}`] + radius;
  const high = area[`max${axis}`] - radius;
  if (low > high) return (low + high) / 2;
  return Math.min(high, Math.max(low, value));
}

/**
 * Moves a point by (dx, dz) without entering a wall or leaving the area.
 * It moves along x, then along z, so a move at an angle slides along a wall.
 * Each part stops at the first wall in its way, so no move passes through a
 * wall, however long it is.
 * @param {Point} from
 * @param {number} dx  Metres along x.
 * @param {number} dz  Metres along z.
 * @param {CheckedBounds} bounds  From checkBounds.
 * @param {number} radius  How close the player may come to an edge, in metres.
 * @returns {Point}  A new point.
 */
export function moveWithin(from, dx, dz, bounds, radius) {
  const x = keepInside(sweep(from.x, finite(dx), from.z, bounds.walls, radius, 'X', 'Z'), bounds.area, radius, 'X');
  const z = keepInside(sweep(from.z, finite(dz), x, bounds.walls, radius, 'Z', 'X'), bounds.area, radius, 'Z');
  return { x, z };
}
