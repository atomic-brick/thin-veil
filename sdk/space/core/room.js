// The walking area of a room, keeping the camera inside it, and eye height.
// Pure.

/** How close, in metres, the player may come to the edge of the walking area. Steps uses the same radius. */
export const PLAYER_RADIUS = 0.3;
export const EYE_HEIGHT = 1.5;
export const SEATED_EYE_HEIGHT = 1.2;

/**
 * A rectangle on the floor, in metres. Steps takes it as `bounds.area`.
 * @typedef {{ minX: number, maxX: number, minZ: number, maxZ: number }} Area
 */

/**
 * The floor the player may walk on, centered on the calibration spot: inside
 * the walls of a plain room, or a room model's bounds.
 * @param {import('./scene-format.js').PlainRoom | import('./scene-format.js').ModelRoom} room
 * @returns {Area}
 */
export function walkingArea(room) {
  const [width, depth] = 'size' in room && room.size ? [room.size[0], room.size[2]] : /** @type {[number, number]} */ (room.bounds);
  return { minX: -width / 2, maxX: width / 2, minZ: -depth / 2, maxZ: depth / 2 };
}

function clampAxis(value, min, max, radius) {
  const low = min + radius;
  const high = max - radius;
  if (low > high) return (min + max) / 2;
  return Math.min(high, Math.max(low, Number.isFinite(value) ? value : 0));
}

/**
 * Keeps a position at least `radius` inside the area. A missing or broken
 * position counts as the calibration spot.
 * @param {{ x: number, z: number } | null | undefined} position
 * @param {Area} area
 * @param {number} [radius]
 * @returns {{ x: number, z: number }}
 */
export function clampToArea(position, area, radius = PLAYER_RADIUS) {
  return {
    x: clampAxis(position?.x, area.minX, area.maxX, radius),
    z: clampAxis(position?.z, area.minZ, area.maxZ, radius),
  };
}

/**
 * The camera's height above the floor, in metres.
 * @param {{ seated?: boolean } | undefined} settings
 */
export function eyeHeight(settings) {
  return settings?.seated ? SEATED_EYE_HEIGHT : EYE_HEIGHT;
}
