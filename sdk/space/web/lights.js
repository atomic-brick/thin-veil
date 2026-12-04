// The scene's own lights (scene.lights): point and spot lights that can
// flicker, and at most one that casts shadows. Browser code: the flicker
// comes from ../core/flicker.js.

import { Color, Group, PointLight, SpotLight } from 'three';
import { flickerFactor } from '../core/flicker.js';
import { followPosition, followScale } from '../core/follow.js';
import { lightOverride, lightFlicker, lightScale } from '../core/light-control.js';

/** Three.js intensity for scene.js intensity 1, the same as build.js uses for point lights. */
const LIGHT_INTENSITY = 12;
const SHADOW_MAP_SIZE = 512;
const SPOT_ANGLE = Math.PI / 4;

/**
 * Builds the lights of a scene.
 * @param {import('../core/atmosphere-format.js').PlacedLight[]} defs
 * @param {{ shadows: boolean }} quality  False leaves shadows off, as on a slow device.
 * @param {Map<string, { def: { position: [number, number, number] }, holder: { visible: boolean } }>} [objects]  The scene's objects by id, for lights with `follow`.
 */
export function createPlacedLights(defs, { shadows }, objects = new Map()) {
  const group = new Group();
  group.name = 'lights';
  const items = defs.map((def, k) => {
    const color = new Color(def.color ?? '#ffffff');
    const base = (def.intensity ?? 1) * LIGHT_INTENSITY;
    const distance = def.distance ?? 0;
    const light = def.type === 'spot' ? new SpotLight(color, base, distance, SPOT_ANGLE, 0.5, 2) : new PointLight(color, base, distance, 2);
    const followed = def.follow === undefined ? null : objects.get(def.follow) ?? null;
    const position = followed ? followPosition(followed.def.position, def.offset) : def.position;
    light.position.set(position[0], position[1], position[2]);
    if (def.type === 'spot') {
      const target = def.target ?? [position[0], 0, position[2]];
      light.target.position.set(target[0], target[1], target[2]);
      group.add(light.target);
    }
    if (def.castShadow === true) {
      light.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
      light.shadow.camera.near = 0.1;
      light.shadow.camera.far = distance > 0 ? distance : 12;
      light.shadow.bias = -0.002;
      light.castShadow = shadows;
    }
    group.add(light);
    return { def, light, base, seed: k + 1, followed, override: null, dirty: false };
  });
  const casting = items.some((item) => item.def.castShadow === true);

  return {
    group,
    /** True when a light in the scene is meant to cast shadows. */
    hasShadows: casting,
    /**
     * Sets each light's intensity for this moment: its flicker, and for a light that follows an
     * object, nothing while the object is hidden and less as its use progress grows. A light that
     * is off stays in the scene at intensity 0, so Three.js doesn't rebuild every material.
     * @param {number} seconds
     * @param {boolean} reduceMotion
     * @param {(id: string) => number} [progressOf]  The use progress of an object, 0 to 1.
     */
    update(seconds, reduceMotion, progressOf = () => 0) {
      for (const item of items) {
        const { def, light, base, seed, followed, override } = item;
        const spec = lightFlicker(def, override);
        // A light with nothing to change keeps the intensity it was built with. One just put back gets it once more.
        if (!spec && !followed && !override && !item.dirty) continue;
        const flicker = spec ? flickerFactor(seconds, { ...spec, seed }, reduceMotion) : 1;
        const follow = followed ? (followed.holder.visible ? followScale(progressOf(def.follow)) : 0) : 1;
        light.intensity = base * lightScale(override) * flicker * follow;
        if (!override) item.dirty = false;
      }
    },
    /**
     * Sets the brightness and flicker of the light with this id, for setLight(). An empty object puts the light back as
     * scene.js has it. The next update shows it.
     * @param {string} id
     * @param {import('../core/light-control.js').LightControl} options  Valid options.
     * @returns {boolean}  False when no light in the scene has that id.
     */
    setOverride(id, options) {
      const item = typeof id === 'string' ? items.find(({ def }) => def.id === id) : undefined;
      if (!item) return false;
      item.override = lightOverride(options);
      item.dirty = true;
      return true;
    },
    /** The ids of the lights that have one. */
    ids: () => items.map(({ def }) => def.id).filter((id) => id !== undefined),
    /** Turns shadows on or off, for a slow device. */
    setShadows(on) {
      for (const { def, light } of items) if (def.castShadow === true) light.castShadow = on;
    },
    dispose() {
      for (const { light } of items) light.shadow?.dispose();
    },
  };
}

/**
 * Lets everything solid in the scene cast and receive shadows. Hidden hotspot
 * boxes and markers are left out.
 * @param {import('three').Object3D} root
 */
export function enableShadows(root) {
  root.traverse((node) => {
    if (node.isMesh && node.visible && !node.name.endsWith(' marker')) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
}

/**
 * Makes every material in the scene rebuild, which Three.js needs after shadows turn on or off.
 * @param {import('three').Object3D} root
 */
export function refreshMaterials(root) {
  root.traverse((node) => {
    const list = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const material of list) material.needsUpdate = true;
  });
}
