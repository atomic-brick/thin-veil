// The flame effect (particles of kind 'flame' in scene.js): a handful of
// flame tongues that each rise, sway, stretch and fade on their own random
// cycle, and the picture each tongue is drawn with. Pure: time comes from the
// caller and every random number is a hash of its inputs, so a fire looks the
// same in a test as on a phone.

import { followScale } from './follow.js';

/** The most tongues one flame emitter may have. */
export const MAX_FLAME_TONGUES = 24;

/** How many tongues an emitter has when scene.js gives no `count`. */
export const DEFAULT_FLAME_TONGUES = 6;

/** How tall the tallest tongue is, in metres, when scene.js gives no `size`. */
export const DEFAULT_FLAME_SIZE = 0.5;

/** The tallest flame scene.js may ask for, in metres. */
export const MAX_FLAME_SIZE = 3;

/** How many tongues stay, and glow without moving, with reduce motion on. */
export const STEADY_TONGUES = 3;

/** The size of the tongue picture, in pixels. It is small, because it is soft. */
export const FLAME_TEXTURE_WIDTH = 64;
export const FLAME_TEXTURE_HEIGHT = 128;

/**
 * A number from 0 up to but not including 1, made from whole numbers. The same inputs always give the same number.
 * @param {...number} inputs
 * @returns {number}
 */
export function unit(...inputs) {
  let h = 0x9e3779b9;
  for (const input of inputs) {
    h = Math.imul(h ^ (Math.floor(input) | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return (h >>> 0) / 4294967296;
}

/**
 * How much of its flame an object keeps, from its use progress: 1 at no progress, 0 when done. Like a follow light.
 * @param {number} progress
 * @returns {number}
 */
export const flameLevel = (progress) => followScale(progress);

/**
 * How many tongues to draw.
 * @param {number} count  What scene.js asked for.
 * @param {{ reduceMotion?: boolean, halved?: boolean }} [options]  Reduce motion shows a few steady ones. A slow device halves them.
 * @returns {number}
 */
export function visibleTongues(count, { reduceMotion = false, halved = false } = {}) {
  if (reduceMotion) return Math.min(count, STEADY_TONGUES);
  return halved ? Math.max(1, Math.ceil(count / 2)) : count;
}

/**
 * Where one tongue is, and how it looks, at a moment. Positions and sizes are in units of the flame's size:
 * `x` and `z` are the tongue's sideways place (turned to a direction in the room by the tongue's fixed angle),
 * `y` is how far it has risen from the base, `width` and `height` are its size, and `alpha` is from 0 to 1.
 * Each tongue lives a cycle of 0.5 to 1.2 seconds. In each cycle it rises from the base, fades in, stretches
 * and fades out, and every cycle leans, sways and stretches a bit differently, so no two moments are the same.
 * @param {number} seed  A number for the emitter, so two fires don't flicker together.
 * @param {number} index  The tongue's number, from 0.
 * @param {number} time  Seconds, from the caller.
 * @param {boolean} [reduceMotion]  A steady, gentle glow: the same pose at every time.
 * @returns {{ angle: number, spread: number, lean: number, y: number, width: number, height: number, alpha: number }}
 */
export function tongueState(seed, index, time, reduceMotion = false) {
  const angle = unit(seed, index, 1) * Math.PI * 2;
  const spread = 0.04 + unit(seed, index, 2) * 0.1;
  if (reduceMotion) {
    // Steady: each tongue stands in the middle of its cycle, a little taller or shorter than its neighbors.
    const height = 0.7 + unit(seed, index, 3) * 0.3;
    return { angle, spread, lean: 0, y: 0, width: height * 0.5, height, alpha: 0.55 };
  }
  const period = 0.5 + unit(seed, index, 4) * 0.7;
  const offset = unit(seed, index, 5);
  const cycles = time / period + offset;
  const cycle = Math.floor(cycles);
  const phase = cycles - cycle;
  // What changes from one cycle to the next: how far the tongue leans, how high it climbs, how tall it grows.
  const lean = (unit(seed, index, 6, cycle) - 0.5) * 0.5;
  const climb = 0.25 + unit(seed, index, 7, cycle) * 0.3;
  const stretch = 0.65 + unit(seed, index, 8, cycle) * 0.5;
  const swayRate = 2 + unit(seed, index, 9) * 3;
  const sway = Math.sin(time * swayRate + offset * Math.PI * 2) * 0.05 * phase;
  const grow = Math.sin(Math.PI * Math.min(1, phase * 1.15));
  const height = (0.35 + 0.65 * grow) * stretch;
  return {
    angle,
    spread,
    lean: lean * phase + sway,
    y: phase * climb,
    width: height * 0.5 * (1 - 0.45 * phase),
    height,
    alpha: Math.sin(Math.PI * phase) ** 0.7,
  };
}

const clamp01 = (n) => Math.max(0, Math.min(1, n));
const smooth = (n) => n * n * (3 - 2 * n);

/**
 * The picture a tongue is drawn with: a teardrop, round at the bottom and pointed at the top, with a white-yellow
 * core, then orange, then a red edge that fades to transparent. Rows run from the top down, as a canvas wants.
 * @param {number} [width]
 * @param {number} [height]
 * @returns {Uint8ClampedArray}  RGBA, width * height * 4 values.
 */
export function flamePixels(width = FLAME_TEXTURE_WIDTH, height = FLAME_TEXTURE_HEIGHT) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row++) {
    // From 0 at the bottom of the picture to 1 at the tip.
    const v = 1 - (row + 0.5) / height;
    // The teardrop's half width at this height: round at the bottom, then narrowing to a point.
    const half = 0.92 * (1 - v) ** 1.15 * Math.min(1, v / 0.14) ** 0.5;
    for (let col = 0; col < width; col++) {
      const u = ((col + 0.5) / width) * 2 - 1;
      const edge = half > 0.001 ? clamp01(1 - Math.abs(u) / half) : 0;
      const k = (row * width + col) * 4;
      if (edge === 0) continue;
      // Heat: 1 in the middle of the core, falling toward the edge and the tip.
      const heat = smooth(edge) * (1 - 0.5 * v);
      const r = 255 - (heat < 0.3 ? (0.3 - heat) * 100 : 0);
      const g = clamp01((heat - 0.1) / 0.8) * 245 + 10;
      const b = clamp01((heat - 0.6) / 0.4) * 190;
      const alpha = smooth(clamp01(edge / 0.55)) * (0.95 - 0.35 * v);
      pixels[k] = r;
      pixels[k + 1] = g;
      pixels[k + 2] = b;
      pixels[k + 3] = alpha * 255;
    }
  }
  return pixels;
}
