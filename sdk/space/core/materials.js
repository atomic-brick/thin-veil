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

/**
 * A surface's look. Every field is optional.
 * @typedef {object} MaterialSpec
 * @property {string} [texture]  A preset ('wallpaper', 'wood', 'floorboards', 'plaster', 'tiles', 'metal', 'brick' or 'fabric'), or a path such as 'assets/stone.jpg' (.jpg or .webp).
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
 * @returns {{ texture: string | null, color: string, roughness: number, metalness: number, emissive: string | null, emissiveIntensity: number, opacity: number, repeat: [number, number] }}
 */
export function resolveMaterial(spec, { size, fallbackColor = '#9a958c' } = {}) {
  const given = spec ?? {};
  const texture = given.texture ?? null;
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
