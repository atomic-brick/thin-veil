// Flames: particles of kind 'flame' in scene.js. Each emitter draws a few
// camera-facing sprites with a flame picture, added together so they glow, and
// no depth write, so they don't cut holes in each other. A tongue rises, sways,
// stretches and fades on its own cycle (../core/flame.js). A flame shrinks and
// dies with its object's use progress, and is out while the object is hidden.
// Browser code, because the picture is drawn on a canvas.

import { AdditiveBlending, CanvasTexture, Color, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import {
  DEFAULT_FLAME_SIZE, DEFAULT_FLAME_TONGUES, FLAME_TEXTURE_HEIGHT, FLAME_TEXTURE_WIDTH, flameLevel, flamePixels, tongueState, visibleTongues,
} from '../core/flame.js';

/** The flame picture on a canvas: a teardrop, white-yellow in the middle, then orange, then red and transparent at the edge. */
function flameCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = FLAME_TEXTURE_WIDTH;
  canvas.height = FLAME_TEXTURE_HEIGHT;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(FLAME_TEXTURE_WIDTH, FLAME_TEXTURE_HEIGHT);
  image.data.set(flamePixels());
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** How much smaller than its full size a flame is, as its level falls from 1 to 0, so it shrinks before it dies. */
const smallest = 0.3;

/**
 * Builds the flame emitters of a scene into its root.
 * @param {import('../core/scene-format.js').SceneEntry} entry
 * @param {import('three').Group} root
 * @param {Map<string, import('./build.js').BuiltObject>} objects
 * @param {{ halved: boolean }} quality
 */
export function createFlames(entry, root, objects, { halved }) {
  const defs = (entry.particles ?? []).map((def, k) => ({ def, k })).filter(({ def }) => def.kind === 'flame');
  if (defs.length === 0) return { update() {}, setHalved() {}, dispose() {} };

  const texture = new CanvasTexture(flameCanvas());
  texture.colorSpace = SRGBColorSpace;
  let isHalved = halved;

  const emitters = defs.map(({ def, k }) => {
    const anchor = objects.get(def.at);
    const [x, y, z] = def.offset ? anchor.def.position.map((n, axis) => n + def.offset[axis]) : anchor.def.position;
    const tongues = Array.from({ length: def.count ?? DEFAULT_FLAME_TONGUES }, () => {
      const material = new SpriteMaterial({
        map: texture,
        color: new Color(def.color ?? '#ffffff'),
        blending: AdditiveBlending,
        depthWrite: false,
        transparent: true,
        fog: false,
      });
      const sprite = new Sprite(material);
      // The sprite grows up from its bottom edge, which stands on the base.
      sprite.center.set(0.5, 0);
      sprite.name = 'flame';
      // A sprite is never targeted, but keep it out of raycasts anyway.
      sprite.raycast = () => {};
      sprite.visible = false;
      root.add(sprite);
      return sprite;
    });
    return { def, anchor, seed: 500 + k, base: [x, y, z], size: def.size ?? DEFAULT_FLAME_SIZE, tongues };
  });

  return {
    /**
     * Moves every tongue on for this frame.
     * @param {number} seconds  The frame's time.
     * @param {boolean} reduceMotion
     * @param {(id: string) => number} progressOf  The use progress of an object, 0 to 1.
     */
    update(seconds, reduceMotion, progressOf) {
      for (const { def, anchor, seed, base, size, tongues } of emitters) {
        const lit = anchor.holder.visible && anchor.holder.parent === root;
        const level = lit ? flameLevel(progressOf(def.at)) : 0;
        const shown = level > 0.01 ? visibleTongues(tongues.length, { reduceMotion, halved: isHalved }) : 0;
        const scale = size * (smallest + (1 - smallest) * level);
        tongues.forEach((sprite, i) => {
          sprite.visible = i < shown;
          if (!sprite.visible) return;
          const tongue = tongueState(seed, i, seconds, reduceMotion);
          // Each tongue stands a little way from the middle, in its own direction, and leans along it.
          const reach = (tongue.spread + tongue.lean) * scale;
          sprite.position.set(base[0] + Math.sin(tongue.angle) * reach, base[1] + tongue.y * scale, base[2] + Math.cos(tongue.angle) * reach);
          sprite.scale.set(Math.max(0.001, tongue.width * scale), Math.max(0.001, tongue.height * scale), 1);
          sprite.material.opacity = tongue.alpha * level;
        });
      }
    },
    /** Halves the tongues of every flame, for a slow device. */
    setHalved(on) {
      isHalved = on;
    },
    dispose() {
      for (const { tongues } of emitters) {
        for (const sprite of tongues) {
          root.remove(sprite);
          sprite.material.dispose();
        }
      }
      texture.dispose();
    },
  };
}
