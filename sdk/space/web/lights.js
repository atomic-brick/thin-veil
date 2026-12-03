// The scene's own lights (scene.lights): point and spot lights that can
// flicker, and at most one that casts shadows. Browser code: the flicker
// comes from ../core/flicker.js.

import { Color, Group, PointLight, SpotLight } from 'three';
import { flickerFactor } from '../core/flicker.js';

/** Three.js intensity for scene.js intensity 1, the same as build.js uses for point lights. */
const LIGHT_INTENSITY = 12;
const SHADOW_MAP_SIZE = 512;
const SPOT_ANGLE = Math.PI / 4;

/**
 * Builds the lights of a scene.
 * @param {import('../core/atmosphere-format.js').PlacedLight[]} defs
 * @param {{ shadows: boolean }} quality  False leaves shadows off, as on a slow device.
 */
export function createPlacedLights(defs, { shadows }) {
  const group = new Group();
  group.name = 'lights';
  const items = defs.map((def, k) => {
    const color = new Color(def.color ?? '#ffffff');
    const base = (def.intensity ?? 1) * LIGHT_INTENSITY;
    const distance = def.distance ?? 0;
    const light = def.type === 'spot' ? new SpotLight(color, base, distance, SPOT_ANGLE, 0.5, 2) : new PointLight(color, base, distance, 2);
    light.position.set(def.position[0], def.position[1], def.position[2]);
    if (def.type === 'spot') {
      const target = def.target ?? [def.position[0], 0, def.position[2]];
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
    return { def, light, base, seed: k + 1 };
  });
  const casting = items.some((item) => item.def.castShadow === true);

  return {
    group,
    /** True when a light in the scene is meant to cast shadows. */
    hasShadows: casting,
    /** Sets each flickering light's intensity for this moment. */
    update(seconds, reduceMotion) {
      for (const { def, light, base, seed } of items) {
        if (def.flicker) light.intensity = base * flickerFactor(seconds, { ...def.flicker, seed }, reduceMotion);
      }
    },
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
