// Smooth flicker for lights, such as candles. Pure: time comes from the
// caller, and the noise is seeded, so a flame looks the same every run.

/** The biggest flicker amount a scene may ask for: the light never drops below 60%. */
export const MAX_FLICKER = 0.4;

/** The most new noise points a second, so no big change comes faster than 3 times a second. */
export const MAX_FLICKER_SPEED = 3;

/**
 * A seeded random generator (mulberry32).
 * @param {number} seed
 * @returns {() => number}  Each call gives a number from 0 up to 1.
 */
export function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A repeatable number from 0 up to 1 for a lattice point. */
function lattice(seed, k) {
  return createRandom((Math.imul(k | 0, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca6b)) >>> 0)();
}

/**
 * How much of its full intensity a flickering light has: from `1 - amount` up
 * to 1, never 0. Value noise with a new point at most 3 times a second and
 * smooth steps between points.
 * @param {number} seconds  Time in seconds, from the caller.
 * @param {{ amount: number, speed?: number, seed?: number }} flicker
 * @param {boolean} [reduceMotion]  True keeps the light steady at full intensity.
 * @returns {number}
 */
export function flickerFactor(seconds, { amount, speed = 1, seed = 0 }, reduceMotion = false) {
  if (reduceMotion || !(amount > 0) || !Number.isFinite(seconds)) return 1;
  const strength = Math.min(amount, MAX_FLICKER);
  const rate = Math.max(0.05, Math.min(speed, MAX_FLICKER_SPEED));
  const position = seconds * rate;
  const k = Math.floor(position);
  const t = position - k;
  const smooth = t * t * (3 - 2 * t);
  const noise = lattice(seed, k) * (1 - smooth) + lattice(seed, k + 1) * smooth;
  return 1 - strength * noise;
}
