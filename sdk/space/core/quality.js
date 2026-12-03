// Watches the frame rate. Pure: each call gets the frame's timestamp, so a
// recorded run of frames replays in a test exactly as it happened.

/** The frame rate the space aims for at least. */
export const MIN_FPS = 30;

/** How long the rate may stay under MIN_FPS before the space turns effects down. */
export const SLOW_SECONDS = 3;

const WINDOW_MS = 500;
/** A gap this long is a hidden tab or a scene load, not slow drawing. */
const GAP_MS = 1000;

/**
 * Creates a monitor. Call `sample(timestampMs)` once per frame.
 * @param {{ minFps?: number, seconds?: number }} [options]
 * @returns {{ sample: (timestampMs: number) => boolean, reset: () => void }}
 *   `sample` returns true once, the frame the rate has stayed under `minFps` for `seconds`.
 */
export function createFrameMonitor({ minFps = MIN_FPS, seconds = SLOW_SECONDS } = {}) {
  let last = null;
  let windowStart = null;
  let frames = 0;
  let slowSince = null;
  let fired = false;

  const reset = () => {
    last = null;
    windowStart = null;
    frames = 0;
    slowSince = null;
  };

  return {
    reset,
    sample(now) {
      if (fired || !Number.isFinite(now)) return false;
      if (last !== null && (now - last > GAP_MS || now < last)) reset();
      last = now;
      if (windowStart === null) {
        windowStart = now;
        frames = 0;
        return false;
      }
      frames++;
      const elapsed = now - windowStart;
      if (elapsed < WINDOW_MS) return false;
      const fps = (frames * 1000) / elapsed;
      windowStart = now;
      frames = 0;
      if (fps >= minFps) {
        slowSince = null;
        return false;
      }
      if (slowSince === null) slowSince = now - elapsed;
      if (now - slowSince >= seconds * 1000) {
        fired = true;
        return true;
      }
      return false;
    },
  };
}
