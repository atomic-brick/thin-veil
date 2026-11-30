// Walking in the browser: listens to devicemotion, runs the frame loop and
// emits steps:taken. It stays thin: the logic lives in core/.

import { createStepDetector } from './core/detector.js';
import { createWalker, controlsFor, finite, NO_INPUT } from './core/walk.js';

/** How long to wait for a first motion reading before treating the sensor as missing. */
const SENSOR_WAIT_MS = 1000;

/**
 * Options for createMovement.
 * @typedef {object} MovementOptions
 * @property {{ on: (name: string, fn: (detail: any) => void) => () => void, off: (name: string, fn: Function) => void,
 *   emit: (name: string, detail?: any) => void }} events  The event bus from createEvents() (sdk/events).
 * @property {() => number} getHeading  orientation.getHeading: yaw in radians, 0 is the calibrated forward, positive is turned left.
 * @property {{ seated?: boolean }} [settings]  The player's settings (sdk/ui). seated is read when start() is called.
 * @property {import('./core/walk.js').Bounds} [bounds]  Where the player may walk. Default: anywhere.
 * @property {boolean} [realSteps]  false switches off walking by real steps (cut 6): no devicemotion, and the button always shows. Default true.
 * @property {Partial<import('./core/detector.js').DetectorConfig>} [detector]  Step detector settings.
 * @property {import('./core/walk.js').Point} [position]  Where the player starts. Default { x: 0, z: 0 }.
 * @property {number} [stepLength]  Metres per step. Default 0.6.
 * @property {number} [stepSeconds]  How long one step's glide takes. Default 0.3.
 * @property {number} [walkSpeed]  Metres a second with the button and keys. Default 1.2.
 * @property {number} [radius]  How close the player may come to a wall, in metres. Default 0.3.
 */

/**
 * Creates the movement component. Each step moves the player forward along
 * getHeading() by one step length, and emits steps:taken with
 * { count, source }, where source is 'sensor', 'button' or 'keys'.
 * @param {MovementOptions} options
 * @returns {{ start: () => Promise<void>, stop: () => void, getPosition: () => import('./core/walk.js').Point }}
 *   getPosition returns { x, z } in metres, as a new object each time.
 */
export function createMovement(options = {}) {
  const { events, getHeading } = options;
  if (!events || typeof events.on !== 'function' || typeof events.emit !== 'function') {
    throw new Error('createMovement: options.events is missing. Pass the event bus from createEvents() in sdk/events.');
  }
  if (typeof getHeading !== 'function') {
    throw new Error('createMovement: options.getHeading is missing. Pass getHeading from the orientation component (orientation.getHeading).');
  }
  let detector;
  let walker;
  try {
    detector = createStepDetector(options.detector);
    walker = createWalker(options);
  } catch (error) {
    throw new Error(`createMovement: options.${error.message}`, { cause: error });
  }
  const realSteps = options.realSteps !== false;

  let started = false;
  let seated = false;
  let listening = false;
  let sawReading = false;
  let sensorsMissing = false;
  let waitTimer = null;
  let frame = 0;
  let lastFrame = null;
  let count = 0;
  let unsubscribe = null;

  const heading = () => finite(getHeading());

  const emitStep = (source) => {
    count += 1;
    events.emit('steps:taken', { count, source });
  };

  const onMotion = (event) => {
    const reading = event.accelerationIncludingGravity;
    // Desktop browsers send devicemotion with null values: those aren't readings.
    if (!reading || ![reading.x, reading.y, reading.z].every(Number.isFinite)) return;
    sawReading = true;
    const steps = detector.push({ t: event.timeStamp, x: reading.x, y: reading.y, z: reading.z });
    for (let k = 0; k < steps; k++) {
      walker.addStep(heading());
      emitStep('sensor');
    }
  };

  const stopListening = () => {
    if (!listening) return;
    listening = false;
    window.removeEventListener('devicemotion', onMotion);
    clearTimeout(waitTimer);
    waitTimer = null;
  };

  const startListening = () => {
    listening = true;
    sawReading = false;
    detector.reset();
    window.addEventListener('devicemotion', onMotion);
    waitTimer = setTimeout(() => {
      waitTimer = null;
      if (sawReading || sensorsMissing) return;
      sensorsMissing = true;
      applyControls();
    }, SENSOR_WAIT_MS);
  };

  function applyControls() {
    const controls = controlsFor({ realSteps, seated, sensorsMissing });
    if (controls.listen && !listening) startListening();
    if (!controls.listen && listening) stopListening();
  }

  const onSettingChanged = (detail) => {
    if (!detail || detail.name !== 'seated') return;
    seated = Boolean(detail.value);
    applyControls();
  };

  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    const seconds = lastFrame === null ? 0 : (now - lastFrame) / 1000;
    lastFrame = now;
    const input = NO_INPUT;
    const steps = walker.update(seconds, heading(), input);
    for (let k = 0; k < steps; k++) emitStep(input.source);
  };

  return {
    async start() {
      if (started) return;
      started = true;
      seated = Boolean(options.settings?.seated);
      unsubscribe = events.on('ui:setting-changed', onSettingChanged);
      lastFrame = null;
      frame = requestAnimationFrame(tick);
      applyControls();
    },
    stop() {
      if (!started) return;
      started = false;
      if (typeof unsubscribe === 'function') unsubscribe();
      else if (typeof events.off === 'function') events.off('ui:setting-changed', onSettingChanged);
      unsubscribe = null;
      stopListening();
      cancelAnimationFrame(frame);
    },
    getPosition() {
      return walker.getPosition();
    },
  };
}
