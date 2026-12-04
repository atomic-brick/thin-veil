// What an actor may look like, and the size of a photo figure. Pure: the
// browser code (web/actor.js) builds the figure from what this checks.

/** The tallest a photo figure may be, in metres. */
export const MAX_PHOTO_HEIGHT = 10;

/** The default alpha test for a photo: a pixel less than half there is cut. */
export const DEFAULT_ALPHA_TEST = 0.5;

const PHOTO_FIELDS = ['image', 'height', 'tint', 'unlit', 'alphaTest', 'billboard', 'overlay', 'id'];
const PHOTO_PATH = /^assets\/([a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*\.(png|webp)$/;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

const shown = (value) => {
  if (value === undefined) return 'nothing';
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 40 ? `${text.slice(0, 37)}...` : text;
};

/**
 * What a photo figure is: a cut-out image on a plane that stands on the floor.
 * @typedef {object} PhotoLook
 * @property {string} image  A .png or .webp in the app's assets/ folder, such as 'assets/ghost.png'. A PNG can have a see-through background.
 * @property {number} height  How tall the figure is in metres, above 0 and up to 10. Its width follows the image's proportions.
 * @property {string} [tint]  '#rrggbb', multiplied with the photo's colors. Default '#ffffff', no tint.
 * @property {boolean} [unlit]  True (the default) for a photo that the scene's lights don't change. The scene's fog still does.
 * @property {number} [alphaTest]  From 0 to 1: a pixel less than this there is cut, which keeps the edge clean. Default 0.5.
 * @property {boolean} [billboard]  True (the default) for a plane that always turns to face the camera around the vertical axis, so it is never edge-on. With false, the pose's yaw turns it.
 * @property {string} [id]  A kebab-case name, such as 'watcher'. A sound in scene.js with `at: 'watcher'` comes from the figure, and follows it. Any look can have one.
 * @property {boolean} [overlay]  True for a figure drawn over everything else, with no depth test, such as a reflection in a mirror that the wall would hide. Parts and models can have it too. Default false.
 */

/**
 * Says what's wrong with an actor's look, or returns null when it's fine.
 * @param {unknown} look  What addActor() was given.
 * @returns {string | null}
 */
export function actorLookProblem(look) {
  const example = "{ parts: [{ shape: 'sphere', size: [0.2, 0.25, 0.2], position: [0, 1.6, 0] }] }, { model: 'assets/ghost.glb' } or { image: 'assets/ghost.png', height: 1.65 }";
  if (!isObject(look)) return `addActor(look): look must be an object, such as ${example}. Got ${shown(look)}.`;
  if (look.overlay !== undefined && typeof look.overlay !== 'boolean') return `addActor(look): overlay must be true or false. Got ${shown(look.overlay)}.`;
  if (look.id !== undefined && !(typeof look.id === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(look.id))) {
    return `addActor(look): id must be a kebab-case name, such as 'watcher', which a sound's \`at\` can use to come from the figure. Got ${shown(look.id)}.`;
  }
  const hasParts = Array.isArray(look.parts) && look.parts.length > 0;
  const hasModel = typeof look.model === 'string';
  const hasImage = look.image !== undefined;
  if (!hasImage) {
    return hasParts || hasModel ? null : `addActor(look): look needs parts, a list of shapes such as [{ shape: 'sphere', size: [0.2, 0.25, 0.2], position: [0, 1.6, 0] }], or a model such as 'assets/ghost.glb', or an image such as { image: 'assets/ghost.png', height: 1.65 }.`;
  }
  if (hasParts || hasModel || look.parts !== undefined || look.model !== undefined) {
    return 'addActor(look): look has an image, and parts or a model too. Use one of the three.';
  }
  for (const key of Object.keys(look)) {
    if (!PHOTO_FIELDS.includes(key)) return `addActor(look): "${key}" isn't a field of an image look. Fields: ${PHOTO_FIELDS.join(', ')}.`;
  }
  if (typeof look.image !== 'string' || !PHOTO_PATH.test(look.image) || look.image.split('/').includes('..')) {
    return `addActor(look): image must be a .png or .webp in the app's assets/ folder, with lowercase letters, digits, hyphens and underscores, such as 'assets/ghost.png'. Got ${shown(look.image)}.`;
  }
  if (!(isNumber(look.height) && look.height > 0 && look.height <= MAX_PHOTO_HEIGHT)) {
    return `addActor(look): height is needed for an image: how tall the figure is in metres, above 0 and up to ${MAX_PHOTO_HEIGHT}, such as 1.65. Got ${shown(look.height)}.`;
  }
  if (look.tint !== undefined && !(typeof look.tint === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(look.tint))) {
    return `addActor(look): tint must be a color such as '#c3d3f2'. Got ${shown(look.tint)}.`;
  }
  if (look.alphaTest !== undefined && !(isNumber(look.alphaTest) && look.alphaTest >= 0 && look.alphaTest <= 1)) {
    return `addActor(look): alphaTest must be from 0 to 1, such as 0.5. Got ${shown(look.alphaTest)}.`;
  }
  for (const key of ['unlit', 'billboard']) {
    if (look[key] !== undefined && typeof look[key] !== 'boolean') return `addActor(look): ${key} must be true or false. Got ${shown(look[key])}.`;
  }
  return null;
}

/**
 * The size of a photo figure's plane: `height` tall, and as wide as the image's proportions say.
 * @param {number} height  Metres.
 * @param {number} imageWidth  The image's width in pixels.
 * @param {number} imageHeight  The image's height in pixels.
 * @returns {{ width: number, height: number }}
 */
export function photoSize(height, imageWidth, imageHeight) {
  if (!(imageWidth > 0 && imageHeight > 0)) return { width: height, height };
  return { width: (height * imageWidth) / imageHeight, height };
}

/**
 * The yaw that turns a plane at (x, z) to face a point, in radians about +y, where 0 faces +z. 0 when the two are the same spot.
 * @param {number} fromX
 * @param {number} fromZ
 * @param {number} toX
 * @param {number} toZ
 * @returns {number}
 */
export function yawToFace(fromX, fromZ, toX, toZ) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  return Math.hypot(dx, dz) < 1e-6 ? 0 : Math.atan2(dx, dz);
}
