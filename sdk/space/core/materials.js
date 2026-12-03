// Materials: the texture presets, and how a material from scene.js turns into
// concrete values. Pure, so it's tested in Node. The browser side draws the
// presets and builds the Three.js materials (see ../web/materials.js).

/** The textures the SDK draws itself, with seeded code and no image files. */
export const TEXTURE_PRESETS = Object.freeze(['wallpaper', 'wood', 'floorboards', 'plaster', 'tiles', 'metal', 'brick', 'fabric']);

/** The biggest canvas a preset is drawn on, in pixels. */
export const MAX_TEXTURE_SIZE = 512;

/** The biggest repeat a material may ask for. */
export const MAX_REPEAT = 64;

/** What each preset looks like unless the material says otherwise. */
export const PRESET_DEFAULTS = Object.freeze({
  wallpaper: { roughness: 0.9, metalness: 0 },
  wood: { roughness: 0.7, metalness: 0 },
  floorboards: { roughness: 0.65, metalness: 0 },
  plaster: { roughness: 0.95, metalness: 0 },
  tiles: { roughness: 0.35, metalness: 0 },
  metal: { roughness: 0.4, metalness: 0.8 },
  brick: { roughness: 0.95, metalness: 0 },
  fabric: { roughness: 1, metalness: 0 },
});

const PLAIN = Object.freeze({ roughness: 0.85, metalness: 0 });

/** The fields of a text texture. */
export const TEXT_TEXTURE_FIELDS = Object.freeze(['text', 'background', 'color', 'aspect']);

/** The longest text a text texture may draw, in characters. */
export const MAX_TEXT_LENGTH = 32;

/** The width of a text texture's canvas, in pixels. Nothing is above 512. */
export const TEXT_CANVAS_WIDTH = 512;

/** The shapes a text texture may be: its width divided by its height. */
export const MIN_TEXT_ASPECT = 0.5;
export const MAX_TEXT_ASPECT = 8;

/**
 * A texture drawn from some text, such as a sign: bold text in `color` on a `background`.
 * @typedef {object} TextTexture
 * @property {string} text  Up to 32 characters, such as 'WET CHEMICAL'. Long text on two words is set on two lines.
 * @property {string} [background]  '#rrggbb'. Default white.
 * @property {string} [color]  The text's color, '#rrggbb'. Default near-black.
 * @property {number} [aspect]  The shape of the picture, width divided by height, from 0.5 to 8, so the text isn't stretched on the surface it goes on: a sign 0.44 m wide and 0.22 m tall is 2. Default 2.
 */

/**
 * True when a texture is a text texture, an object, rather than a preset name or an image path.
 * @param {unknown} texture
 * @returns {texture is TextTexture}
 */
export const isTextTexture = (texture) => texture !== null && typeof texture === 'object' && !Array.isArray(texture);

/**
 * Fills in what a text texture leaves out.
 * @param {TextTexture} spec
 * @returns {{ text: string, background: string, color: string, aspect: number }}
 */
export function resolveTextTexture(spec) {
  return { text: spec.text, background: spec.background ?? '#ffffff', color: spec.color ?? '#111111', aspect: spec.aspect ?? 2 };
}

/**
 * The size of a text texture's canvas, 512 pixels wide at the most.
 * @param {number} aspect
 * @returns {{ width: number, height: number }}
 */
export function textTextureSize(aspect) {
  const height = Math.round(TEXT_CANVAS_WIDTH / Math.min(MAX_TEXT_ASPECT, Math.max(MIN_TEXT_ASPECT, aspect)));
  return { width: TEXT_CANVAS_WIDTH, height: Math.max(64, Math.min(TEXT_CANVAS_WIDTH, height)) };
}

/**
 * What identifies a text texture, so the same sign is drawn once and shared.
 * @param {TextTexture} spec
 * @returns {string}
 */
export const textTextureKey = (spec) => JSON.stringify(resolveTextTexture(spec));

/**
 * Where the text goes: on one line, or, for text with a space in it, on two, whichever lets it be bigger. It
 * fills most of the picture without touching its edges.
 * @param {string} text
 * @param {number} width  The canvas width in pixels.
 * @param {number} height  The canvas height in pixels.
 * @param {(line: string) => number} widthAt100  How wide a line is at a font size of 100 pixels, as measureText says.
 * @returns {{ lines: string[], size: number }}  `size` is the font size in pixels.
 */
export function layoutText(text, width, height, widthAt100) {
  const room = width * 0.84;
  const fit = (lines, limit) => Math.min(limit, (100 * room) / Math.max(1, ...lines.map(widthAt100)));
  const one = { lines: [text], size: fit([text], height * 0.62) };
  const spaces = [...text.matchAll(/ /g)].map((match) => match.index);
  if (spaces.length === 0) return one;
  // Split at the space nearest the middle, so the two lines are about as long.
  const at = spaces.reduce((best, index) => (Math.abs(index - text.length / 2) < Math.abs(best - text.length / 2) ? index : best));
  const lines = [text.slice(0, at), text.slice(at + 1)];
  const two = { lines, size: fit(lines, height * 0.36) };
  return two.size > one.size * 1.3 ? two : one;
}

/**
 * A surface's look. Every field is optional.
 * @typedef {object} MaterialSpec
 * @property {string | TextTexture} [texture]  A preset ('wallpaper', 'wood', 'floorboards', 'plaster', 'tiles', 'metal', 'brick' or 'fabric'), a path such as 'assets/stone.jpg' (.jpg or .webp), or a text texture such as `{ text: 'WATER', background: '#c62828', color: '#ffffff' }`.
 * @property {string} [color]  '#rrggbb'. With a texture it tints the texture. Without one it's the surface's color.
 * @property {number} [roughness]  0 is a mirror, 1 is matte.
 * @property {number} [metalness]  0 to 1.
 * @property {string} [emissive]  '#rrggbb' light the surface gives off.
 * @property {number} [emissiveIntensity]  Default 1.
 * @property {number} [opacity]  0 to 1. Default 1.
 * @property {number | [number, number]} [repeat]  How many times the texture tiles across the surface. Default one tile a metre on room surfaces, and 1 on shapes.
 */

/**
 * True when a texture is one of the drawn presets.
 * @param {unknown} texture
 */
export const isPreset = (texture) => typeof texture === 'string' && TEXTURE_PRESETS.includes(texture);

/**
 * Fills in everything a material leaves out.
 * @param {MaterialSpec | undefined} spec
 * @param {object} [surface]
 * @param {[number, number]} [surface.size]  The surface's width and height in metres, for the default repeat.
 * @param {string} [surface.fallbackColor]  The color when the material has none and no texture.
 * @returns {{ texture: string | TextTexture | null, color: string, roughness: number, metalness: number, emissive: string | null, emissiveIntensity: number, opacity: number, repeat: [number, number] }}
 */
export function resolveMaterial(spec, { size, fallbackColor = '#9a958c' } = {}) {
  const given = spec ?? {};
  // A text texture is filled in, so two signs that differ only in what they leave out are one look.
  const texture = isTextTexture(given.texture) ? resolveTextTexture(given.texture) : given.texture ?? null;
  const base = isPreset(texture) ? PRESET_DEFAULTS[texture] : PLAIN;
  let repeat = [1, 1];
  if (typeof given.repeat === 'number') repeat = [given.repeat, given.repeat];
  else if (Array.isArray(given.repeat)) repeat = [given.repeat[0], given.repeat[1]];
  else if (size) repeat = [Math.max(1, Math.round(size[0])), Math.max(1, Math.round(size[1]))];
  return {
    texture,
    color: given.color ?? (texture ? '#ffffff' : fallbackColor),
    roughness: given.roughness ?? base.roughness,
    metalness: given.metalness ?? base.metalness,
    emissive: given.emissive ?? null,
    emissiveIntensity: given.emissiveIntensity ?? 1,
    opacity: given.opacity ?? 1,
    repeat,
  };
}

/**
 * Every material a scene uses, each with words that say where it is, for error messages.
 * @param {import('./scene-format.js').SceneEntry} entry
 * @returns {{ spec: MaterialSpec, what: string }[]}
 */
export function collectMaterials(entry) {
  const found = [];
  const room = entry.room ?? {};
  for (const [name, spec] of Object.entries(room.materials ?? {})) if (spec) found.push({ spec, what: `the room's ${name}` });
  (room.furniture ?? []).forEach((item, k) => {
    if (item?.material) found.push({ spec: item.material, what: `room.furniture[${k}]` });
  });
  for (const object of entry.objects ?? []) if (object?.material) found.push({ spec: object.material, what: `object "${object.id}"` });
  return found;
}

/**
 * The image files the materials of a scene need, each with what uses it.
 * @param {import('./scene-format.js').SceneEntry} entry
 * @returns {Map<string, string[]>}
 */
export function materialImages(entry) {
  const images = new Map();
  for (const { spec, what } of collectMaterials(entry)) {
    if (typeof spec.texture !== 'string' || isPreset(spec.texture)) continue;
    images.set(spec.texture, [...(images.get(spec.texture) ?? []), `the material of ${what}`]);
  }
  return images;
}
