// The One Euro filter (Casiez, Roussel and Vogel, 2012): smooths a noisy signal
// a lot while it is slow, and little while it moves fast, so a still hand
// doesn't jitter and a quick pinch doesn't lag. Pure: time comes from each
// sample, so the same samples give the same output at any detection rate.

/** Smoothing of a slow signal, in Hz. Lower is smoother. */
export const MIN_CUTOFF = 1;
/** How quickly the cutoff rises with speed. Landmarks move in 0..1 units, so speeds are small and this is large. */
export const BETA = 4;
/** Smoothing of the speed estimate, in Hz. */
export const D_CUTOFF = 1;
/** A gap longer than this between samples starts the filter again, in ms. */
export const RESET_GAP_MS = 1000;

/**
 * The weight of a new sample for a cutoff and a time step.
 * @param {number} cutoff Hz
 * @param {number} dt seconds
 * @returns {number} 0..1
 */
export function smoothingFactor(cutoff, dt) {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

/**
 * A One Euro filter for one number.
 * @param {{ minCutoff?: number, beta?: number, dCutoff?: number }} [options]
 * @returns {{ filter: (value: number, time: number) => number, reset: () => void }} filter(value, time) takes the time in ms
 */
export function createOneEuro({ minCutoff = MIN_CUTOFF, beta = BETA, dCutoff = D_CUTOFF } = {}) {
  let last = null;
  let lastTime = 0;
  let speed = 0;
  return {
    filter(value, time) {
      if (last === null || time - lastTime > RESET_GAP_MS) {
        last = value;
        lastTime = time;
        speed = 0;
        return value;
      }
      const dt = (time - lastTime) / 1000;
      if (!(dt > 0)) return last;
      const rawSpeed = (value - last) / dt;
      speed += smoothingFactor(dCutoff, dt) * (rawSpeed - speed);
      const cutoff = minCutoff + beta * Math.abs(speed);
      last += smoothingFactor(cutoff, dt) * (value - last);
      lastTime = time;
      return last;
    },
    reset() {
      last = null;
      speed = 0;
    },
  };
}

/**
 * Filters a whole hand: x, y and z of each landmark.
 * @param {Parameters<typeof createOneEuro>[0]} [options]
 * @returns {{ smooth: (landmarks: { x: number, y: number, z?: number }[], time: number) => { x: number, y: number, z?: number }[], reset: () => void }}
 */
export function createLandmarkFilter(options) {
  /** @type {{ x: ReturnType<typeof createOneEuro>, y: ReturnType<typeof createOneEuro>, z: ReturnType<typeof createOneEuro> }[]} */
  let filters = [];
  const make = () => ({ x: createOneEuro(options), y: createOneEuro(options), z: createOneEuro(options) });
  return {
    smooth(landmarks, time) {
      while (filters.length < landmarks.length) filters.push(make());
      return landmarks.map((p, k) => {
        const f = filters[k];
        const out = { ...p, x: f.x.filter(p.x, time), y: f.y.filter(p.y, time) };
        if (Number.isFinite(p.z)) out.z = f.z.filter(p.z, time);
        return out;
      });
    },
    reset() {
      filters = [];
    },
  };
}
