// Step detection from devicemotion acceleration. Pure: time comes from each
// sample's timestamp, never the clock, so a recorded walk replays in a test
// exactly as it happened on the phone.
//
// The detector works on the size of the acceleration, which doesn't depend on
// how the phone is held. A low-pass filter removes jitter, and a slow baseline
// follows gravity and the sensor's offset. A step is a rise above the baseline
// after a dip below it, at least minStepMs after the last step. The first step
// of a walk waits for the next one, so a lone bump doesn't move the player.

/**
 * One devicemotion reading: `event.timeStamp` and `event.accelerationIncludingGravity`.
 * @typedef {object} MotionSample
 * @property {number} t  Time in milliseconds.
 * @property {number} x  Acceleration in m/s², device x axis.
 * @property {number} y  Acceleration in m/s², device y axis.
 * @property {number} z  Acceleration in m/s², device z axis.
 */

/**
 * Detector settings. Each one can be set through `options.detector`.
 * @typedef {object} DetectorConfig
 * @property {number} peakThreshold  How far above the baseline a peak must rise, in m/s².
 * @property {number} valleyThreshold  How far below the baseline the signal must dip between peaks, in m/s².
 * @property {number} minStepMs  A peak sooner than this after the last step is ignored.
 * @property {number} maxStepMs  A longer pause between steps starts a new walk.
 * @property {number} confirmSteps  How many steps in a row confirm a new walk.
 * @property {number} maxGapMs  A longer gap between samples restarts detection.
 * @property {number} smoothMs  Time constant of the low-pass filter, in ms.
 * @property {number} baselineMs  Time constant of the baseline, in ms.
 */

/** @type {Readonly<DetectorConfig>} */
export const DETECTOR_DEFAULTS = Object.freeze({
  peakThreshold: 1.0,
  valleyThreshold: 0.5,
  minStepMs: 300,
  maxStepMs: 2000,
  confirmSteps: 2,
  maxGapMs: 500,
  smoothMs: 50,
  baselineMs: 1500,
});

/** Shows a bad value in an error message. */
function shown(value) {
  return typeof value === 'string' ? `"${value}"` : String(value);
}

/**
 * Merges detector settings with the defaults, and checks them.
 * @param {Partial<DetectorConfig>} [config]
 * @returns {DetectorConfig}
 */
export function detectorConfig(config = {}) {
  if (config === null || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error(`detector must be an object of settings, such as { peakThreshold: 1.2 }, but it's ${shown(config)}.`);
  }
  const merged = { ...DETECTOR_DEFAULTS };
  for (const [name, value] of Object.entries(config)) {
    if (!Object.hasOwn(DETECTOR_DEFAULTS, name)) {
      throw new Error(`detector.${name} isn't a detector setting. Use one of: ${Object.keys(DETECTOR_DEFAULTS).join(', ')}.`);
    }
    if (value === undefined) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new Error(`detector.${name} must be a positive number, but it's ${shown(value)}.`);
    }
    merged[name] = value;
  }
  if (!Number.isInteger(merged.confirmSteps)) {
    throw new Error(`detector.confirmSteps must be a whole number of steps, such as 2, but it's ${merged.confirmSteps}.`);
  }
  return merged;
}

/** True when a sample has a numeric time and three numeric axes. */
function isReading(sample) {
  return sample !== null && typeof sample === 'object'
    && [sample.t, sample.x, sample.y, sample.z].every((value) => typeof value === 'number' && Number.isFinite(value));
}

/**
 * Creates a step detector. Feed it every motion sample in order.
 * @param {Partial<DetectorConfig>} [config]  Settings that replace the defaults.
 * @returns {{ push: (sample: MotionSample) => number, reset: () => void }}
 *   `push` returns how many steps that sample counted: usually 0 or 1, and
 *   `confirmSteps` when it confirms a new walk. `reset` starts over.
 */
export function createStepDetector(config) {
  const settings = detectorConfig(config);
  let lastTime = null;
  let smooth = 0;
  let baseline = 0;
  let armed = true;
  let lastStep = -Infinity;
  let held = 0;
  let walking = false;

  /** Starts detection again from one sample, forgetting any walk. */
  const restart = (time, size) => {
    lastTime = time;
    smooth = size;
    baseline = size;
    armed = true;
    lastStep = -Infinity;
    held = 0;
    walking = false;
  };

  /** Counts a peak as a step, or holds it until a new walk is confirmed. */
  const takeStep = (time) => {
    const continues = time - lastStep <= settings.maxStepMs;
    lastStep = time;
    if (walking && continues) return 1;
    walking = false;
    held = continues ? held + 1 : 1;
    if (held < settings.confirmSteps) return 0;
    const confirmed = held;
    held = 0;
    walking = true;
    return confirmed;
  };

  return {
    push(sample) {
      if (!isReading(sample)) return 0;
      const time = sample.t;
      const size = Math.hypot(sample.x, sample.y, sample.z);
      if (lastTime === null || time < lastTime || time - lastTime > settings.maxGapMs) {
        restart(time, size);
        return 0;
      }
      const dt = time - lastTime;
      lastTime = time;
      smooth += (size - smooth) * (1 - Math.exp(-dt / settings.smoothMs));
      baseline += (size - baseline) * (1 - Math.exp(-dt / settings.baselineMs));
      const signal = smooth - baseline;
      if (signal < -settings.valleyThreshold) {
        armed = true;
        return 0;
      }
      if (!armed || signal <= settings.peakThreshold) return 0;
      armed = false;
      if (time - lastStep < settings.minStepMs) return 0;
      return takeStep(time);
    },
    reset() {
      lastTime = null;
    },
  };
}

/**
 * Counts the steps in a list of samples, such as a recording.
 * @param {Iterable<MotionSample>} samples
 * @param {Partial<DetectorConfig>} [config]
 * @returns {number}
 */
export function countSteps(samples, config) {
  const detector = createStepDetector(config);
  let steps = 0;
  for (const sample of samples) steps += detector.push(sample);
  return steps;
}
