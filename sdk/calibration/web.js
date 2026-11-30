// Calibration. Records the player's current heading as forward and the
// current tilt as level, and tells the rest of the SDK. Browser code: the
// state is in core.js, and the sensors and the math are in orientation.

import { createCalibrationState, completeCalibration, isCalibrated, createDrift, driftReading } from './core.js';

/** How often the compass drift helper looks for a new compass reading, in milliseconds. */
const COMPASS_POLL_MS = 250;

/**
 * @typedef {import('./core.js').CalibrationResult} CalibrationResult
 */

/**
 * What calibration needs from orientation: the object createOrientation() returns.
 * @typedef {object} OrientationForCalibration
 * @property {() => Promise<'granted' | 'denied' | 'not-needed'>} requestPermission
 * @property {() => Promise<'available' | 'missing'>} ready
 * @property {() => void} recenter
 * @property {() => ({ compass: number, sensor: number, time: number } | null)} [getCompassSample]  Used by the optional compass drift helper.
 * @property {(radians: number) => void} [setHeadingCorrection]  Used by the optional compass drift helper.
 */

/**
 * @typedef {object} CalibrationOptions
 * @property {OrientationForCalibration} orientation  The orientation component.
 * @property {{ emit: (name: string, detail?: any) => void }} [events]  The SDK's events bus.
 */

/**
 * @typedef {object} Calibration
 * @property {() => Promise<void>} start
 * @property {() => void} stop
 * @property {() => Promise<CalibrationResult>} calibrate  Call it directly in the Calibrate button's click handler.
 * @property {() => boolean} isCalibrated
 */

/**
 * Creates the calibration component.
 * @param {CalibrationOptions} options
 * @returns {Calibration}
 */
export function createCalibration(options) {
  const { orientation, events = null } = options ?? {};
  const needed = ['requestPermission', 'ready', 'recenter'];
  if (!orientation || needed.some((name) => typeof orientation[name] !== 'function')) {
    throw new TypeError('createCalibration needs options.orientation, the object createOrientation() returns. Pass it in from sdk/index.js.');
  }

  let state = createCalibrationState();
  let pending = null;
  let drift = createDrift();
  let lastSampleTime = null;
  let poll = null;
  const hasCompass = typeof orientation.getCompassSample === 'function' && typeof orientation.setHeadingCorrection === 'function';

  /** The compass drift helper: moves the heading correction toward the compass, slowly. */
  function followCompass() {
    if (!isCalibrated(state)) return;
    const sample = orientation.getCompassSample();
    if (!sample || sample.time === lastSampleTime) return;
    lastSampleTime = sample.time;
    drift = driftReading(drift, sample, sample.time);
    orientation.setHeadingCorrection(drift.correction);
  }

  async function finish(permissionRequest) {
    const permission = await permissionRequest;
    const sensorStatus = await orientation.ready();
    orientation.recenter();
    const done = completeCalibration(state, { permission, sensorStatus });
    state = done.state;
    // Recalibrating clears drift. The compass reading from now is the baseline that later drift is measured from.
    drift = createDrift();
    lastSampleTime = null;
    if (hasCompass) {
      orientation.setHeadingCorrection(0);
      followCompass();
    }
    events?.emit(done.event.name, done.event.detail);
    return done.result;
  }

  /**
   * Asks for motion permission, waits until the sensor status is known, then
   * records the current pose. The first time it emits calibration:completed,
   * and after that calibration:reset. A second tap while one is running gets
   * the same promise.
   * @returns {Promise<CalibrationResult>}
   */
  function calibrate() {
    if (pending) return pending;
    // iOS allows the permission request only during a tap, so it starts here, before anything is awaited.
    const permissionRequest = orientation.requestPermission();
    pending = finish(permissionRequest).finally(() => {
      pending = null;
    });
    return pending;
  }

  function start() {
    if (hasCompass && poll === null) poll = setInterval(followCompass, COMPASS_POLL_MS);
    return Promise.resolve();
  }

  function stop() {
    if (poll !== null) clearInterval(poll);
    poll = null;
  }

  return {
    start,
    stop,
    calibrate,
    isCalibrated: () => isCalibrated(state),
  };
}
