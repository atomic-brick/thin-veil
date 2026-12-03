// The scene's atmosphere (scene.atmosphere): fog in the world, and a vignette
// and film grain as a CSS overlay above the canvas. Browser code.

import { Color, FogExp2 } from 'three';
import { createRandom } from '../core/flicker.js';

const GRAIN_SIZE = 128;
const GRAIN_OPACITY = 0.09;
/** The grain shifts a few times a second. It's a faint texture, not a flash. */
const GRAIN_STEP_MS = 160;

/** A tile of seeded grey noise as a blob: URL, which the page's CSP allows for images. */
function grainUrl() {
  const canvas = document.createElement('canvas');
  canvas.width = GRAIN_SIZE;
  canvas.height = GRAIN_SIZE;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(GRAIN_SIZE, GRAIN_SIZE);
  const random = createRandom(2024);
  for (let k = 0; k < image.data.length; k += 4) {
    const value = Math.floor(random() * 256);
    image.data[k] = value;
    image.data[k + 1] = value;
    image.data[k + 2] = value;
    image.data[k + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return new Promise((done) => canvas.toBlob((blob) => done(blob ? URL.createObjectURL(blob) : null)));
}

/** The CSS gradient for a vignette of strength 0 to 1. */
export function vignetteBackground(strength) {
  const clear = Math.round(75 - 45 * strength);
  const edge = (0.3 + 0.65 * strength).toFixed(2);
  return `radial-gradient(ellipse at center, rgba(0, 0, 0, 0) ${clear}%, rgba(0, 0, 0, ${edge}) 110%)`;
}

/**
 * Creates the atmosphere for a space.
 * @param {object} options
 * @param {import('three').Scene} options.world  Where the fog goes.
 * @param {HTMLElement} options.container  Where the overlay goes, above the canvas.
 */
export function createAtmosphere({ world, container }) {
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  const fixed = container === document.body;
  Object.assign(layer.style, { position: fixed ? 'fixed' : 'absolute', inset: '0', pointerEvents: 'none', zIndex: '1', display: 'none' });
  const vignette = document.createElement('div');
  const grain = document.createElement('div');
  for (const part of [vignette, grain]) Object.assign(part.style, { position: 'absolute', inset: '0', display: 'none' });
  Object.assign(grain.style, { opacity: String(GRAIN_OPACITY), backgroundSize: `${GRAIN_SIZE}px ${GRAIN_SIZE}px` });
  layer.append(vignette, grain);
  container.append(layer);

  let wantsGrain = false;
  let reduce = false;
  let timer = null;
  let url = null;
  let urlPromise = null;
  let disposed = false;

  function stopGrain() {
    if (timer !== null) clearInterval(timer);
    timer = null;
    grain.style.display = 'none';
  }

  async function showGrain() {
    if (timer !== null) return;
    urlPromise ??= grainUrl();
    const made = await urlPromise;
    if (disposed || !made || !wantsGrain || reduce || timer !== null) return;
    url = made;
    grain.style.backgroundImage = `url("${url}")`;
    grain.style.display = 'block';
    const random = createRandom(7);
    timer = setInterval(() => {
      grain.style.backgroundPosition = `${Math.floor(random() * GRAIN_SIZE)}px ${Math.floor(random() * GRAIN_SIZE)}px`;
    }, GRAIN_STEP_MS);
  }

  function refreshGrain() {
    if (wantsGrain && !reduce) showGrain();
    else stopGrain();
  }

  return {
    /**
     * Shows a scene's atmosphere, replacing the last one. Without one, everything is off.
     * @param {import('../core/atmosphere-format.js').Atmosphere | undefined} atmosphere
     */
    apply(atmosphere) {
      const { fog, vignette: strength = 0, grain: wanted = false } = atmosphere ?? {};
      world.fog = fog ? new FogExp2(new Color(fog.color), fog.density) : null;
      vignette.style.display = strength > 0 ? 'block' : 'none';
      if (strength > 0) vignette.style.background = vignetteBackground(strength);
      wantsGrain = wanted === true;
      layer.style.display = strength > 0 || wantsGrain ? 'block' : 'none';
      refreshGrain();
    },
    /** The player's reduce-motion setting. With it on, the grain is off. */
    setReduceMotion(on) {
      reduce = on === true;
      refreshGrain();
    },
    dispose() {
      disposed = true;
      stopGrain();
      if (url) URL.revokeObjectURL(url);
      world.fog = null;
      layer.remove();
    },
  };
}
