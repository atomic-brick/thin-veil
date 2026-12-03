// Draws the scene's particle emitters (scene.particles) as soft points that
// fade in and out. The simulation is in ../core/particles.js. Browser code.

import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, NormalBlending, Points, PointsMaterial } from 'three';
import { PROFILES, alphaOf, createParticles, stepParticles, visibleCount } from '../core/particles.js';
import { softDot } from './glow.js';

/** How long after the last object:used event an emitter with whileUsed keeps emitting, in seconds. */
export const USED_WINDOW = 0.35;

/** How far around an object, in metres, an `at` emitter is born. */
const AT_SPREAD = 0.06;
const AT_HEIGHT = 0.1;

/** The born-in box of an emitter. */
function areaOf(def, objects) {
  if (def.area) return { min: [...def.area.min], max: [...def.area.max] };
  const [x, y, z] = objects.get(def.at).def.position;
  return { min: [x - AT_SPREAD, y, z - AT_SPREAD], max: [x + AT_SPREAD, y + AT_HEIGHT, z + AT_SPREAD] };
}

/**
 * Builds the emitters of a scene into its root.
 * @param {import('../core/scene-format.js').SceneEntry} entry
 * @param {import('three').Group} root
 * @param {Map<string, import('./build.js').BuiltObject>} objects
 * @param {{ halved: boolean }} quality
 */
export function createParticleSystem(entry, root, objects, { halved }) {
  const texture = softDot();
  let isHalved = halved;
  const emitters = (entry.particles ?? []).map((def, k) => {
    // A flame isn't made of points: flames.js draws it.
    if (def.kind === 'flame') return null;
    const profile = PROFILES[def.kind];
    const state = createParticles({
      kind: def.kind,
      count: def.count ?? 60,
      area: areaOf(def, objects),
      rate: def.rate,
      seed: 1000 + k,
      onDemand: def.whileUsed === true,
    });
    const positions = new BufferAttribute(state.positions, 3);
    positions.setUsage(DynamicDrawUsage);
    const colors = new Float32Array(state.count * 4);
    const rgb = new Color(def.color ?? profile.color);
    for (let i = 0; i < state.count; i++) colors.set([rgb.r, rgb.g, rgb.b, 0], i * 4);
    const colorAttribute = new BufferAttribute(colors, 4);
    colorAttribute.setUsage(DynamicDrawUsage);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', positions);
    geometry.setAttribute('color', colorAttribute);
    const material = new PointsMaterial({
      size: profile.size,
      map: texture,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: profile.additive ? AdditiveBlending : NormalBlending,
      fog: false,
    });
    const points = new Points(geometry, material);
    points.name = `particles ${def.kind}`;
    points.frustumCulled = false;
    root.add(points);
    return { def, state, profile, points, geometry, material, colors, colorAttribute, positions };
  }).filter(Boolean);

  return {
    /**
     * Moves the particles on and updates what they look like.
     * @param {object} step
     * @param {number} step.dt  Seconds since the last frame.
     * @param {boolean} step.reduceMotion
     * @param {(id: string) => boolean} step.isUsed  Whether an object is being used right now.
     */
    update({ dt, reduceMotion, isUsed }) {
      for (const emitter of emitters) {
        const { def, state, profile, colors } = emitter;
        const emitting = def.whileUsed === true ? isUsed(def.at) : true;
        const shown = visibleCount(state.count, { reduceMotion, halved: isHalved });
        emitter.points.visible = def.at === undefined || objects.get(def.at).holder.visible;
        stepParticles(state, Math.min(dt, 0.1), { emitting, reduceMotion });
        for (let i = 0; i < state.count; i++) {
          // With reduce motion a few particles stay where they are, at full strength, while the emitter emits.
          const alpha = reduceMotion ? (emitting && i < shown ? 1 : 0) : alphaOf(state, i);
          colors[i * 4 + 3] = alpha * profile.alpha;
        }
        emitter.geometry.setDrawRange(0, shown);
        emitter.positions.needsUpdate = true;
        emitter.colorAttribute.needsUpdate = true;
      }
    },
    /** Halves every emitter's particles, for a slow device. */
    setHalved(on) {
      isHalved = on;
    },
    dispose() {
      for (const { points, geometry, material } of emitters) {
        root.remove(points);
        geometry.dispose();
        material.dispose();
      }
      texture.dispose();
    },
  };
}
