// The validators for atmosphere, lights, particles, materials and glow in
// scene.js. validateScene() (scene-format.js) calls them with its own helpers,
// so every message reads the same as the rest. Pure.

import { MAX_FLICKER, MAX_FLICKER_SPEED } from './flicker.js';
import { MAX_PARTICLES, PARTICLE_KINDS } from './particles.js';
import { MAX_REPEAT, MAX_TEXT_ASPECT, MAX_TEXT_LENGTH, MIN_TEXT_ASPECT, TEXT_TEXTURE_FIELDS, TEXTURE_PRESETS, isPreset, isTextTexture } from './materials.js';
import { DEFAULT_FLAME_SIZE, DEFAULT_FLAME_TONGUES, MAX_FLAME_SIZE, MAX_FLAME_TONGUES } from './flame.js';

/**
 * Fog, ambient light, and two screen effects.
 * @typedef {object} Atmosphere
 * @property {{ color: string, density: number }} [fog]  Distant surfaces fade into the color. Density 0 to 1: 0.05 is a light haze, 0.3 is thick.
 * @property {{ color?: string, intensity?: number }} [ambient]  The soft light from all sides. Replaces lighting.ambient. Intensity 1 is normal.
 * @property {number} [vignette]  0 to 1: how much the screen edges darken. A CSS overlay.
 * @property {boolean} [grain]  A faint film grain. A CSS overlay, off with reduce motion.
 */

/**
 * A light that can flicker. A scene's `lights` replace the default light, unless it has `lighting`.
 * @typedef {object} PlacedLight
 * @property {string} [id]  kebab-case and unique in the scene, such as 'candle'. The setLight(id, { intensity, flicker }) action finds the light by it.
 * @property {'point' | 'spot'} type  A spot light shines in a cone toward `target`.
 * @property {import('./scene-format.js').Vec3} position
 * @property {string} [color]  '#rrggbb'. Default white.
 * @property {number} [intensity]  1 is normal. Default 1.
 * @property {number} [distance]  How far the light reaches in metres, fading out. 0 or left out is no limit.
 * @property {boolean} [castShadow]  Casts shadows. At most one light in a scene may.
 * @property {{ amount: number, speed?: number }} [flicker]  `amount` 0 to 0.4 is how much the light dims at most. `speed` up to 3 is how many new levels a second. Steady with reduce motion.
 * @property {import('./scene-format.js').Vec3} [target]  A spot light's aim. Default straight down.
 * @property {string} [follow]  The id of an object in the same scene. The light sits at that object's position (plus `offset`), is off while the object is hidden, and dims to nothing as the object's use progress reaches 1: its intensity is multiplied by `1 - progress`. The flicker still applies. A light with `follow` needs no `position`, and `position` is ignored if given.
 * @property {import('./scene-format.js').Vec3} [offset]  With `follow`: metres from the object's position, such as [0, 0.3, 0] for a light above a fire.
 */

/**
 * @typedef {object} ParticleEmitter
 * @property {'dust' | 'embers' | 'smoke' | 'spray' | 'flame'} kind  A `flame` isn't made of points: it is a few camera-facing flame tongues. It needs `at`.
 * @property {{ min: import('./scene-format.js').Vec3, max: import('./scene-format.js').Vec3 }} [area]  Where particles are born, as two opposite corners. Use this or `at`.
 * @property {string} [at]  The id of an object. Particles are born at it. Use this or `area`.
 * @property {number} [count]  Up to 300 (up to 24 for a flame). Default 60 (6 for a flame).
 * @property {string} [color]  '#rrggbb'. Each kind has its own default. For a flame it tints the flame, which is yellow, orange and red without it.
 * @property {number} [rate]  New particles a second. Default count / 4. Not for a flame.
 * @property {boolean} [whileUsed]  With `at`: emit only while the object is being used, which is while `object:used` events for it keep coming. Not for a flame.
 * @property {number} [size]  Only for a flame: how tall its tallest tongue is, in metres, up to 3. Default 0.5.
 * @property {import('./scene-format.js').Vec3} [offset]  Only for a flame: metres from the object's position, such as [0.1, 0, 0] to keep a flame at a wall off it.
 *
 * A `flame` stands on the object `at`: its tongues rise, sway, stretch and fade, each on its own random cycle.
 * It shrinks and dies as that object's use progress (`object:used`) goes from 0 to 1, like a light that follows
 * the object, and it is out while the object is hidden. With reduce motion it is a gentle steady glow.
 */

/**
 * A soft halo on an object or a piece of furniture, such as a candle's flame.
 * @typedef {object} Glow
 * @property {string} color  '#rrggbb'.
 * @property {number} [size]  The halo's width in metres. Default 0.4, up to 5.
 */

export const ATMOSPHERE_FIELDS = Object.freeze({
  atmosphere: ['fog', 'ambient', 'vignette', 'grain'],
  fog: ['color', 'density'],
  ambient: ['color', 'intensity'],
  light: ['id', 'type', 'position', 'color', 'intensity', 'distance', 'castShadow', 'flicker', 'target', 'follow', 'offset'],
  flicker: ['amount', 'speed'],
  particle: ['kind', 'area', 'at', 'count', 'color', 'rate', 'whileUsed', 'size', 'offset'],
  area: ['min', 'max'],
  material: ['texture', 'color', 'roughness', 'metalness', 'emissive', 'emissiveIntensity', 'opacity', 'repeat'],
  materials: ['walls', 'floor', 'ceiling'],
  glow: ['color', 'size'],
});

export const LIGHT_TYPES = Object.freeze(['point', 'spot']);

/** The biggest glow, in metres. */
export const MAX_GLOW_SIZE = 5;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const inRange = (value, low, high) => isNumber(value) && value >= low && value <= high;

/**
 * The helpers validateScene gives the checks below.
 * @typedef {object} CheckContext
 * @property {(where: string, message: string) => void} report
 * @property {(value: object, allowed: string[], base: string) => void} unknownFields
 * @property {(value: unknown, where: string) => void} checkColor
 * @property {(value: unknown, where: string) => void} checkBoolean
 * @property {(value: unknown, where: string, options?: object) => void} checkVec3
 * @property {(value: unknown, where: string, kind: 'model' | 'image' | 'sound') => void} checkAsset
 * @property {(value: unknown) => string} shown
 * @property {(base: string, field: string) => string} at
 * @property {(name: string, candidates: string[]) => string} suggest
 */

/**
 * Checks a text texture: `{ text, background, color, aspect }`, such as a sign.
 * @param {CheckContext} ctx
 * @param {Record<string, any>} texture
 * @param {string} where  Such as 'scene "hall", object "sign", material, texture'.
 */
function checkTextTexture(ctx, texture, where) {
  const { report, shown, at } = ctx;
  ctx.unknownFields(texture, [...TEXT_TEXTURE_FIELDS], where);
  const { text } = texture;
  if (typeof text !== 'string' || text.trim() === '') {
    report(at(where, 'text'), `is needed: the words on the sign, such as 'WATER', up to ${MAX_TEXT_LENGTH} characters. Got ${shown(text)}.`);
  } else if (text.length > MAX_TEXT_LENGTH) {
    report(at(where, 'text'), `is ${text.length} characters, and the most is ${MAX_TEXT_LENGTH}. Shorten it, such as to 'WET CHEMICAL'.`);
  }
  if (texture.background !== undefined) ctx.checkColor(texture.background, at(where, 'background'));
  if (texture.color !== undefined) ctx.checkColor(texture.color, at(where, 'color'));
  const { aspect } = texture;
  if (aspect !== undefined && !inRange(aspect, MIN_TEXT_ASPECT, MAX_TEXT_ASPECT)) {
    report(at(where, 'aspect'), `must be the picture's width divided by its height, from ${MIN_TEXT_ASPECT} to ${MAX_TEXT_ASPECT}, such as 2 for a sign twice as wide as it is tall. Got ${shown(aspect)}.`);
  }
}

/**
 * Checks a material.
 * @param {CheckContext} ctx
 * @param {unknown} spec
 * @param {string} where  Such as 'scene "hall", object "ball", material'.
 */
export function checkMaterial(ctx, spec, where) {
  const { report, shown, at, suggest } = ctx;
  const example = "{ texture: 'wood', color: '#c8a070', roughness: 0.6 }";
  if (!isObject(spec)) {
    report(where, `must be an object, such as ${example}. Got ${shown(spec)}.`);
    return;
  }
  ctx.unknownFields(spec, ATMOSPHERE_FIELDS.material, where);
  const { texture } = spec;
  if (isTextTexture(texture)) {
    checkTextTexture(ctx, texture, at(where, 'texture'));
  } else if (texture !== undefined) {
    if (typeof texture !== 'string' || texture === '') {
      report(at(where, 'texture'), `must be a preset name, a path in the app's assets/ folder such as 'assets/stone.jpg', or a text texture such as { text: 'WATER', background: '#1565c0', color: '#ffffff' }. Presets are ${TEXTURE_PRESETS.join(', ')}. Got ${shown(texture)}.`);
    } else if (!isPreset(texture)) {
      if (texture.includes('/') || texture.includes('.')) {
        ctx.checkAsset(texture, at(where, 'texture'), 'image');
      } else {
        report(at(where, 'texture'), `"${texture}" isn't a texture preset.${suggest(texture, [...TEXTURE_PRESETS])} Presets are ${TEXTURE_PRESETS.join(', ')}. For your own image, use a path such as 'assets/stone.jpg'.`);
      }
    }
  }
  if (spec.color !== undefined) ctx.checkColor(spec.color, at(where, 'color'));
  if (spec.emissive !== undefined) ctx.checkColor(spec.emissive, at(where, 'emissive'));
  for (const name of ['roughness', 'metalness', 'opacity']) {
    if (spec[name] !== undefined && !inRange(spec[name], 0, 1)) report(at(where, name), `must be from 0 to 1, such as 0.5. Got ${shown(spec[name])}.`);
  }
  if (spec.emissiveIntensity !== undefined && !inRange(spec.emissiveIntensity, 0, 20)) {
    report(at(where, 'emissiveIntensity'), `must be from 0 to 20: 1 is normal. Got ${shown(spec.emissiveIntensity)}.`);
  }
  if (spec.emissiveIntensity !== undefined && spec.emissive === undefined) {
    report(at(where, 'emissiveIntensity'), "does nothing without emissive. Add emissive: '#ffcc88', or remove it.");
  }
  const { repeat } = spec;
  if (repeat !== undefined) {
    const good = (n) => isNumber(n) && n > 0 && n <= MAX_REPEAT;
    if (!(good(repeat) || (Array.isArray(repeat) && repeat.length === 2 && repeat.every(good)))) {
      report(at(where, 'repeat'), `must be a number above 0, or [across, down], up to ${MAX_REPEAT}, such as 4 or [4, 2]. Got ${shown(repeat)}.`);
    }
  }
}

/**
 * Checks what an object or a piece of furniture may have besides its look: a material (shapes only) and a glow.
 * @param {CheckContext} ctx
 * @param {Record<string, any>} item
 * @param {string} base  Such as 'scene "hall", object "ball"'.
 */
export function checkLookExtras(ctx, item, base) {
  const { report, shown, at } = ctx;
  if (item.material !== undefined) {
    if (item.shape === undefined) {
      report(at(base, 'material'), `is only for shapes, such as shape: 'box'. ${item.model !== undefined ? 'A model has its own materials.' : 'A hotspot is invisible.'}`);
    } else {
      checkMaterial(ctx, item.material, at(base, 'material'));
    }
    if (item.shape !== undefined && item.material !== undefined && item.color !== undefined) {
      report(at(base, 'color'), 'is set, and so is material. Use material.color instead.');
    }
  }
  if (item.glow !== undefined) {
    const where = at(base, 'glow');
    if (!isObject(item.glow)) {
      report(where, `must be an object, such as { color: '#ffb347', size: 0.5 }. Got ${shown(item.glow)}.`);
      return;
    }
    ctx.unknownFields(item.glow, ATMOSPHERE_FIELDS.glow, where);
    if (item.glow.color === undefined) report(at(where, 'color'), "is needed: the halo's color, such as '#ffb347'.");
    else ctx.checkColor(item.glow.color, at(where, 'color'));
    if (item.glow.size !== undefined && !(isNumber(item.glow.size) && item.glow.size > 0 && item.glow.size <= MAX_GLOW_SIZE)) {
      report(at(where, 'size'), `must be a width in metres above 0 and up to ${MAX_GLOW_SIZE}, such as 0.5. Got ${shown(item.glow.size)}.`);
    }
  }
}

/**
 * Checks a plain room's `materials`.
 * @param {CheckContext} ctx
 * @param {unknown} materials
 * @param {string} where  Such as 'scene "hall", room.materials'.
 */
export function checkRoomMaterials(ctx, materials, where) {
  if (!isObject(materials)) {
    ctx.report(where, `must be an object, such as { walls: { texture: 'wallpaper' }, floor: { texture: 'floorboards' } }. Got ${ctx.shown(materials)}.`);
    return;
  }
  ctx.unknownFields(materials, ATMOSPHERE_FIELDS.materials, where);
  for (const name of ATMOSPHERE_FIELDS.materials) {
    if (materials[name] !== undefined) checkMaterial(ctx, materials[name], ctx.at(where, name));
  }
}

function checkAtmosphere(ctx, atmosphere, base) {
  const { report, shown, at } = ctx;
  const where = at(base, 'atmosphere');
  if (!isObject(atmosphere)) {
    report(where, `must be an object, such as { fog: { color: '#101018', density: 0.1 }, vignette: 0.4, grain: true }. Got ${shown(atmosphere)}.`);
    return;
  }
  ctx.unknownFields(atmosphere, ATMOSPHERE_FIELDS.atmosphere, where);
  const { fog, ambient } = atmosphere;
  if (fog !== undefined) {
    const fogWhere = at(where, 'fog');
    if (!isObject(fog)) {
      report(fogWhere, `must be an object, such as { color: '#101018', density: 0.1 }. Got ${shown(fog)}.`);
    } else {
      ctx.unknownFields(fog, ATMOSPHERE_FIELDS.fog, fogWhere);
      if (fog.color === undefined) report(at(fogWhere, 'color'), "is needed, such as '#101018'.");
      else ctx.checkColor(fog.color, at(fogWhere, 'color'));
      if (!inRange(fog.density, 0, 1)) report(at(fogWhere, 'density'), `is needed, from 0 to 1: 0.05 is a light haze and 0.3 is thick. Got ${shown(fog.density)}.`);
    }
  }
  if (ambient !== undefined) {
    const ambientWhere = at(where, 'ambient');
    if (!isObject(ambient)) {
      report(ambientWhere, `must be an object, such as { color: '#334466', intensity: 0.5 }. Got ${shown(ambient)}.`);
    } else {
      ctx.unknownFields(ambient, ATMOSPHERE_FIELDS.ambient, ambientWhere);
      if (ambient.color !== undefined) ctx.checkColor(ambient.color, at(ambientWhere, 'color'));
      if (ambient.intensity !== undefined && !(isNumber(ambient.intensity) && ambient.intensity >= 0)) {
        report(at(ambientWhere, 'intensity'), `must be 0 or more: 1 is normal, 0 is none. Got ${shown(ambient.intensity)}.`);
      }
    }
  }
  if (atmosphere.vignette !== undefined && !inRange(atmosphere.vignette, 0, 1)) {
    report(at(where, 'vignette'), `must be from 0 to 1: 0 is none, 0.5 is clearly dark edges. Got ${shown(atmosphere.vignette)}.`);
  }
  if (atmosphere.grain !== undefined) ctx.checkBoolean(atmosphere.grain, at(where, 'grain'));
}

function checkLights(ctx, lights, base, byId) {
  const { report, shown, at, suggest } = ctx;
  const where = at(base, 'lights');
  const example = "[{ type: 'point', position: [0, 1, -1], color: '#ffb347', flicker: { amount: 0.2 } }]";
  if (!Array.isArray(lights)) {
    report(where, `must be a list, such as ${example}. Got ${shown(lights)}.`);
    return;
  }
  let shadows = 0;
  const lightIds = new Set();
  lights.forEach((light, k) => {
    const lightWhere = at(base, `lights[${k}]`);
    if (!isObject(light)) {
      report(lightWhere, `must be an object, such as { type: 'point', position: [0, 1, -1] }. Got ${shown(light)}.`);
      return;
    }
    ctx.unknownFields(light, ATMOSPHERE_FIELDS.light, lightWhere);
    if (light.id !== undefined) {
      if (typeof light.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(light.id)) {
        report(at(lightWhere, 'id'), `must be a kebab-case id: lowercase letters and digits joined by hyphens, such as 'candle', which setLight() uses. Got ${shown(light.id)}.`);
      } else if (lightIds.has(light.id)) {
        report(at(lightWhere, 'id'), `Two lights have the id "${light.id}". Each light needs its own id.`);
      } else {
        lightIds.add(light.id);
      }
    }
    if (!LIGHT_TYPES.includes(light.type)) report(at(lightWhere, 'type'), `must be 'point' or 'spot'. Got ${shown(light.type)}.`);
    if (light.position === undefined) {
      if (light.follow === undefined) report(at(lightWhere, 'position'), 'is needed: [x, y, z] in metres, such as [0, 2.2, 0]. A light that follows an object needs follow instead.');
    } else {
      ctx.checkVec3(light.position, at(lightWhere, 'position'), { example: '[0, 2.2, 0]' });
    }
    if (light.follow !== undefined) {
      const ids = [...byId.keys()];
      if (typeof light.follow !== 'string' || !byId.has(light.follow)) {
        report(at(lightWhere, 'follow'), `must be the id of an object in this scene, such as 'candle'. Got ${shown(light.follow)}.${typeof light.follow === 'string' ? suggest(light.follow, ids) : ''} ${ids.length === 0 ? 'This scene has no objects with valid ids.' : `Objects here: ${ids.slice(0, 12).join(', ')}${ids.length > 12 ? ', ...' : ''}.`}`);
      }
    }
    if (light.offset !== undefined) {
      if (light.follow === undefined) report(at(lightWhere, 'offset'), 'is only for a light that follows an object. Add follow: an object id, or remove offset and use position.');
      else ctx.checkVec3(light.offset, at(lightWhere, 'offset'), { example: '[0, 0.3, 0]' });
    }
    if (light.color !== undefined) ctx.checkColor(light.color, at(lightWhere, 'color'));
    if (light.intensity !== undefined && !(isNumber(light.intensity) && light.intensity >= 0)) {
      report(at(lightWhere, 'intensity'), `must be 0 or more: 1 is normal, 0.5 dim, 2 bright. Got ${shown(light.intensity)}.`);
    }
    if (light.distance !== undefined && !(isNumber(light.distance) && light.distance >= 0)) {
      report(at(lightWhere, 'distance'), `must be a distance in metres, 0 or more, such as 6. 0 means no limit. Got ${shown(light.distance)}.`);
    }
    if (light.castShadow !== undefined) {
      ctx.checkBoolean(light.castShadow, at(lightWhere, 'castShadow'));
      if (light.castShadow === true && ++shadows === 2) {
        report(at(lightWhere, 'castShadow'), 'is true, and an earlier light casts shadows too. Only one light in a scene may cast shadows, to keep phones fast. Set it on the one that matters most.');
      }
    }
    if (light.target !== undefined) {
      if (light.type !== 'spot') report(at(lightWhere, 'target'), "is only for spot lights. A point light shines in every direction.");
      else ctx.checkVec3(light.target, at(lightWhere, 'target'), { example: '[0, 0, -1]' });
    }
    if (light.flicker !== undefined) {
      const flickerWhere = at(lightWhere, 'flicker');
      if (!isObject(light.flicker)) {
        report(flickerWhere, `must be an object, such as { amount: 0.2, speed: 2 }. Got ${shown(light.flicker)}.`);
        return;
      }
      ctx.unknownFields(light.flicker, ATMOSPHERE_FIELDS.flicker, flickerWhere);
      if (!inRange(light.flicker.amount, 0, MAX_FLICKER)) {
        report(at(flickerWhere, 'amount'), `is needed, from 0 to ${MAX_FLICKER}: how much the light dims at most, so it is never off. Got ${shown(light.flicker.amount)}.`);
      }
      const { speed } = light.flicker;
      if (speed !== undefined && !(isNumber(speed) && speed > 0 && speed <= MAX_FLICKER_SPEED)) {
        report(at(flickerWhere, 'speed'), `must be above 0 and at most ${MAX_FLICKER_SPEED} new levels a second, so the light never flashes. Got ${shown(speed)}.`);
      }
    }
  });
}

function checkParticles(ctx, particles, base, byId) {
  const { report, shown, at, suggest } = ctx;
  const where = at(base, 'particles');
  const example = "[{ kind: 'dust', area: { min: [-2, 0, -2], max: [2, 2.5, 2] }, count: 80 }]";
  if (!Array.isArray(particles)) {
    report(where, `must be a list, such as ${example}. Got ${shown(particles)}.`);
    return;
  }
  particles.forEach((emitter, k) => {
    const emitterWhere = at(base, `particles[${k}]`);
    if (!isObject(emitter)) {
      report(emitterWhere, `must be an object, such as { kind: 'dust', area: { min: [-2, 0, -2], max: [2, 2.5, 2] } }. Got ${shown(emitter)}.`);
      return;
    }
    ctx.unknownFields(emitter, ATMOSPHERE_FIELDS.particle, emitterWhere);
    const kinds = [...PARTICLE_KINDS, 'flame'];
    if (!kinds.includes(emitter.kind)) {
      report(at(emitterWhere, 'kind'), `must be ${kinds.map((kind) => `'${kind}'`).join(', ')}. Got ${shown(emitter.kind)}.${typeof emitter.kind === 'string' ? suggest(emitter.kind, kinds) : ''}`);
    }
    const isFlame = emitter.kind === 'flame';
    const hasArea = emitter.area !== undefined;
    const hasAt = emitter.at !== undefined;
    if (isFlame && hasArea) {
      report(at(emitterWhere, 'area'), "is not for a flame, which stands on an object. Use at: an object id, such as 'candle'.");
    }
    if (!isFlame) {
      for (const field of ['size', 'offset']) {
        if (emitter[field] !== undefined) report(at(emitterWhere, field), `is only for kind 'flame'. Remove it, or make this emitter a flame.`);
      }
    } else {
      for (const field of ['rate', 'whileUsed']) {
        if (emitter[field] !== undefined) report(at(emitterWhere, field), `is not for a flame. A flame lives with its object: it dies as the object's use progress grows, and is out while the object is hidden.`);
      }
      if (emitter.size !== undefined && !(isNumber(emitter.size) && emitter.size >= 0.05 && emitter.size <= MAX_FLAME_SIZE)) {
        report(at(emitterWhere, 'size'), `must be how tall the flame is in metres, from 0.05 to ${MAX_FLAME_SIZE}, such as ${DEFAULT_FLAME_SIZE}. Got ${shown(emitter.size)}.`);
      }
      if (emitter.offset !== undefined) ctx.checkVec3(emitter.offset, at(emitterWhere, 'offset'), { example: '[0.1, 0, 0]' });
    }
    if (hasArea === hasAt) {
      report(emitterWhere, `needs either area, such as { min: [-2, 0, -2], max: [2, 2.5, 2] }, or at, an object id such as 'candle'. ${hasArea ? 'It has both.' : 'It has neither.'}`);
    }
    if (hasArea) {
      const areaWhere = at(emitterWhere, 'area');
      if (!isObject(emitter.area)) {
        report(areaWhere, `must be { min: [x, y, z], max: [x, y, z] }, two opposite corners in metres. Got ${shown(emitter.area)}.`);
      } else {
        ctx.unknownFields(emitter.area, ATMOSPHERE_FIELDS.area, areaWhere);
        for (const corner of ATMOSPHERE_FIELDS.area) ctx.checkVec3(emitter.area[corner], at(areaWhere, corner), { example: corner === 'min' ? '[-2, 0, -2]' : '[2, 2.5, 2]' });
        const { min, max } = emitter.area;
        const numbers = (v) => Array.isArray(v) && v.length === 3 && v.every(isNumber);
        if (numbers(min) && numbers(max) && min.some((n, axis) => n > max[axis])) {
          report(areaWhere, `has a min that is above its max on some axis. min must be the lower corner, such as { min: [-2, 0, -2], max: [2, 2.5, 2] }. Got ${shown(emitter.area)}.`);
        }
      }
    }
    if (hasAt && !byId.has(emitter.at)) {
      const ids = [...byId.keys()];
      report(at(emitterWhere, 'at'), `must be the id of an object in this scene. Got ${shown(emitter.at)}.${typeof emitter.at === 'string' ? suggest(emitter.at, ids) : ''} ${ids.length === 0 ? 'This scene has no objects with valid ids.' : `Objects here: ${ids.slice(0, 12).join(', ')}.`}`);
    }
    const limit = isFlame ? MAX_FLAME_TONGUES : MAX_PARTICLES;
    if (emitter.count !== undefined && !(Number.isInteger(emitter.count) && emitter.count >= 1 && emitter.count <= limit)) {
      report(at(emitterWhere, 'count'), isFlame
        ? `must be a whole number of flame tongues from 1 to ${MAX_FLAME_TONGUES}, such as ${DEFAULT_FLAME_TONGUES}. Each is a sprite phones draw every frame. Got ${shown(emitter.count)}.`
        : `must be a whole number from 1 to ${MAX_PARTICLES}, such as 80. Phones draw this many points every frame. Got ${shown(emitter.count)}.`);
    }
    if (emitter.color !== undefined) ctx.checkColor(emitter.color, at(emitterWhere, 'color'));
    if (emitter.rate !== undefined && !(isNumber(emitter.rate) && emitter.rate > 0 && emitter.rate <= MAX_PARTICLES)) {
      report(at(emitterWhere, 'rate'), `must be new particles a second, above 0 and up to ${MAX_PARTICLES}, such as 20. Got ${shown(emitter.rate)}.`);
    }
    if (emitter.whileUsed !== undefined) {
      ctx.checkBoolean(emitter.whileUsed, at(emitterWhere, 'whileUsed'));
      if (emitter.whileUsed === true && !hasAt) report(at(emitterWhere, 'whileUsed'), 'needs at: an object id. It emits while that object is being used.');
    }
  });
}

/**
 * Checks one scene's atmosphere, lights and particles.
 * @param {CheckContext} ctx
 * @param {Record<string, any>} entry  The scene.
 * @param {string} base  Such as 'scene "hall"'.
 * @param {Map<string, any>} byId  The scene's objects with valid ids.
 */
export function checkAtmosphereFields(ctx, entry, base, byId) {
  if (entry.atmosphere !== undefined) checkAtmosphere(ctx, entry.atmosphere, base);
  if (entry.lights !== undefined) checkLights(ctx, entry.lights, base, byId);
  if (entry.particles !== undefined) checkParticles(ctx, entry.particles, base, byId);
}
