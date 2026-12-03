// A mirror that may show her: where its glass is, where her reflection stands, and
// whether the player can see it in the glass from where they are. Pure. There is no
// real reflection: the space draws a second figure at the image, and this says when.

const MIRROR_FIELDS = ['position', 'facing', 'size', 'stands'];

/** The glass counts as this much smaller than it is, so the reflection never shows at the very edge. */
export const GLASS_INSET = 0.9;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isVec3 = (value) => Array.isArray(value) && value.length === 3 && value.every(isNumber);

const shown = (value) => {
  if (value === undefined) return 'nothing';
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 40 ? `${text.slice(0, 37)}...` : text;
};

/**
 * The mirror as the watcher uses it.
 * @typedef {object} Mirror
 * @property {[number, number, number]} position  The middle of the glass, in metres.
 * @property {[number, number]} normal  The way the glass faces, along the floor, as a unit-length [x, z].
 * @property {[number, number]} size  The glass's width and height in metres.
 * @property {[number, number, number]} stands  Where her reflection stands, in the room the mirror shows, when she is only in the mirror.
 */

/**
 * Every problem with the watcher's `mirror`.
 * @param {unknown} mirror
 * @returns {{ where: string, message: string }[]}
 */
export function mirrorProblems(mirror) {
  if (mirror === undefined) return [];
  const example = '{ position: [-1.99, 1, 0.55], facing: [1, 0], size: [0.49, 0.74] }';
  if (!isObject(mirror)) return [{ where: 'mirror', message: `must be an object, such as ${example}. Got ${shown(mirror)}.` }];
  const problems = [];
  const report = (where, message) => problems.push({ where: `mirror.${where}`, message });
  for (const key of Object.keys(mirror)) {
    if (!MIRROR_FIELDS.includes(key)) report(key, `"${key}" isn't a field here. Fields here: ${MIRROR_FIELDS.join(', ')}.`);
  }
  if (!isVec3(mirror.position)) report('position', `is needed: [x, y, z] in metres, the middle of the glass, such as [-1.99, 1, 0.55]. Got ${shown(mirror.position)}.`);
  const { facing } = mirror;
  if (!(Array.isArray(facing) && facing.length === 2 && facing.every(isNumber) && Math.hypot(facing[0], facing[1]) > 1e-6)) {
    report('facing', `is needed: [x, z], the way the glass faces along the floor, such as [1, 0] for a mirror on the left wall that faces +x. Got ${shown(facing)}.`);
  }
  const { size } = mirror;
  if (!(Array.isArray(size) && size.length === 2 && size.every((n) => isNumber(n) && n > 0))) {
    report('size', `is needed: [width, height] of the glass in metres, both above 0, such as [0.49, 0.74]. Got ${shown(size)}.`);
  }
  if (mirror.stands !== undefined && !isVec3(mirror.stands)) {
    report('stands', `must be [x, y, z] in metres: where her reflection stands when she is only in the mirror. Got ${shown(mirror.stands)}.`);
  }
  return problems;
}

/**
 * The mirror with its defaults: the facing made unit length, and her reflection standing at `home`.
 * @param {{ position: number[], facing: number[], size: number[], stands?: number[] }} mirror  A valid mirror.
 * @param {[number, number, number]} home  Her place, where the reflection stands unless `stands` says otherwise.
 * @returns {Mirror}
 */
export function normalizeMirror(mirror, home) {
  const length = Math.hypot(mirror.facing[0], mirror.facing[1]);
  return {
    position: [mirror.position[0], mirror.position[1], mirror.position[2]],
    normal: [mirror.facing[0] / length, mirror.facing[1] / length],
    size: [mirror.size[0], mirror.size[1]],
    stands: mirror.stands ? [mirror.stands[0], mirror.stands[1], mirror.stands[2]] : [home[0], home[1], home[2]],
  };
}

/**
 * Where a point's image is: as far behind the glass's plane as the point is in front of it. Its height stays.
 * @param {[number, number, number]} point
 * @param {Mirror} mirror
 * @returns {[number, number, number]}
 */
export function reflectPoint(point, mirror) {
  const [nx, nz] = mirror.normal;
  const away = (point[0] - mirror.position[0]) * nx + (point[2] - mirror.position[2]) * nz;
  return [point[0] - 2 * away * nx, point[1], point[2] - 2 * away * nz];
}

/**
 * The yaw of a figure that faces a direction, in radians about +y, where 0 faces +z: the yaw of her image looking at the player.
 * @param {[number, number, number]} from
 * @param {{ x: number, z: number }} to
 * @returns {number}
 */
export function yawFrom(from, to) {
  const dx = to.x - from[0];
  const dz = to.z - from[2];
  return Math.hypot(dx, dz) < 1e-6 ? 0 : Math.atan2(dx, dz);
}

/** How high up a figure the glass is tested, in metres above her feet: her legs, her waist and her chest. */
export const REFLECTION_HEIGHTS = Object.freeze([0.4, 0.9, 1.4]);

/** How solid her reflection is, next to her: a mirror shows a little less. */
export const REFLECTION_OPACITY = 0.85;

/**
 * Whether the player sees a figure in the glass: the player is in front of it, and the line from their eyes to the figure's
 * image crosses the glass, a little inside its edges, at one of a few heights up the figure.
 * @param {Mirror} mirror
 * @param {[number, number, number]} eye  Where the player's eyes are.
 * @param {[number, number, number]} image  The image of the figure's feet, from reflectPoint().
 * @returns {boolean}
 */
export function seenInGlass(mirror, eye, image) {
  const [nx, nz] = mirror.normal;
  const inFront = (eye[0] - mirror.position[0]) * nx + (eye[2] - mirror.position[2]) * nz;
  if (inFront <= 0) return false;
  return REFLECTION_HEIGHTS.some((height) => {
    const x1 = image[0];
    const y1 = image[1] + height;
    const z1 = image[2];
    // Where the line from the eyes to the image crosses the glass's plane.
    const toward = (x1 - eye[0]) * nx + (z1 - eye[2]) * nz;
    if (toward >= 0) return false;
    const t = -inFront / toward;
    if (t <= 0 || t >= 1) return false;
    const x = eye[0] + (x1 - eye[0]) * t;
    const y = eye[1] + (y1 - eye[1]) * t;
    const z = eye[2] + (z1 - eye[2]) * t;
    // Along the glass: the direction on the floor at a right angle to the way it faces.
    const along = (x - mirror.position[0]) * -nz + (z - mirror.position[2]) * nx;
    return Math.abs(along) <= (mirror.size[0] / 2) * GLASS_INSET && Math.abs(y - mirror.position[1]) <= (mirror.size[1] / 2) * GLASS_INSET;
  });
}
