// A scene's extra effects in one place: its own lights, glow halos and
// particles. build.js makes them with the scene, and space.js updates them
// every frame. Browser code.

import { createPlacedLights, enableShadows, refreshMaterials } from './lights.js';
import { createGlows } from './glow.js';
import { createParticleSystem, USED_WINDOW } from './particles.js';
import { createFlames } from './flames.js';

/**
 * What the space turns down on a slow device.
 * @typedef {object} Quality
 * @property {boolean} shadows  False leaves shadows off.
 * @property {boolean} halved  True halves the particles.
 */

/** The full quality, the start of every space. */
export const FULL_QUALITY = Object.freeze({ shadows: true, halved: false });

/**
 * @param {import('../core/scene-format.js').SceneEntry} entry
 * @param {import('three').Group} root  The scene's root, with its room and objects already in it.
 * @param {Map<string, import('./build.js').BuiltObject>} objects
 * @param {Quality} quality
 */
export function createSceneEffects(entry, root, objects, quality) {
  const lights = createPlacedLights(entry.lights ?? [], quality, objects);
  root.add(lights.group);
  if (lights.hasShadows) enableShadows(root);
  const glows = createGlows(entry, root, objects);
  const particles = createParticleSystem(entry, root, objects, quality);
  const flames = createFlames(entry, root, objects, quality);
  /** When each object was last used, in milliseconds. */
  const usedAt = new Map();
  /** The last use progress of each object, from 0 to 1, for the lights that follow it. */
  const progress = new Map();
  let last = null;

  return {
    /** True when the scene has shadows or particles that can be turned down. */
    canTurnDown: lights.hasShadows || (entry.particles?.length ?? 0) > 0,
    /** True when a light in the scene is meant to cast shadows, so the renderer needs its shadow map. */
    hasShadows: lights.hasShadows,
    /** Records an object:used event, which keeps `whileUsed` emitters going for a moment. */
    noteUsed(id, now, used) {
      usedAt.set(id, now);
      if (typeof used === 'number' && Number.isFinite(used)) progress.set(id, Math.min(1, Math.max(0, used)));
    },
    /** Sets a light's brightness and flicker by its id. Returns false when no light has that id. */
    setLight: (id, options) => lights.setOverride(id, options),
    /** The ids of the scene's lights that have one. */
    lightIds: () => lights.ids(),
    /** Records an object:completed event: the object has been used all the way. */
    noteCompleted(id) {
      progress.set(id, 1);
    },
    /**
     * Updates everything for one frame.
     * @param {number} now  Milliseconds, from the frame's timestamp.
     * @param {boolean} reduceMotion
     */
    update(now, reduceMotion) {
      const dt = last === null ? 0 : Math.max(0, (now - last) / 1000);
      last = now;
      lights.update(now / 1000, reduceMotion, (id) => progress.get(id) ?? 0);
      glows.update();
      particles.update({ dt, reduceMotion, isUsed: (id) => now - (usedAt.get(id) ?? -Infinity) <= USED_WINDOW * 1000 });
      flames.update(now / 1000, reduceMotion, (id) => progress.get(id) ?? 0);
    },
    /** @param {Quality} next */
    setQuality(next) {
      lights.setShadows(next.shadows);
      particles.setHalved(next.halved);
      flames.setHalved(next.halved);
      if (lights.hasShadows) refreshMaterials(root);
    },
    dispose() {
      glows.dispose();
      particles.dispose();
      flames.dispose();
      lights.dispose();
    },
  };
}
