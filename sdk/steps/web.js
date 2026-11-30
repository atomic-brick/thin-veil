// Walking in the browser: listens to devicemotion, runs the frame loop and
// emits steps:taken. It stays thin: the logic lives in core/.

import { createStepDetector } from './core/detector.js';
import { createWalker, controlsFor, finite, inputFromKeys, walkKeyOf } from './core/walk.js';

/** How long to wait for a first motion reading before treating the sensor as missing. */
const SENSOR_WAIT_MS = 1000;

/** Button colours: white text on these is 15:1 and 7:1, above the 4.5:1 minimum. */
const BUTTON_COLOR = '#14213d';
const HOLDING_COLOR = '#2e5c8a';

/**
 * Creates the hold-to-walk button, hidden. It's styled only through
 * element.style properties: the CSP blocks style attributes, including
 * setAttribute('style', ...). The ui stylesheet can restyle it through the
 * tv-walk-button class, with !important, because inline styles win otherwise.
 * @returns {HTMLButtonElement}
 */
function createWalkButton() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tv-walk-button';
  button.textContent = 'Hold to walk';
  button.hidden = true;
  const style = button.style;
  style.display = 'none';
  style.position = 'fixed';
  // The second value wins where the browser supports it, and the first stays where it doesn't.
  style.right = '16px';
  style.right = 'max(16px, env(safe-area-inset-right))';
  style.bottom = '16px';
  style.bottom = 'max(16px, env(safe-area-inset-bottom))';
  style.zIndex = '10';
  style.minWidth = '120px';
  style.minHeight = '56px';
  style.padding = '12px 20px';
  style.border = '2px solid #ffffff';
  style.borderRadius = '28px';
  style.background = BUTTON_COLOR;
  style.color = '#ffffff';
  style.font = '600 18px/1.2 system-ui, sans-serif';
  style.cursor = 'pointer';
  // A press must not scroll, zoom, select text or open the iOS callout.
  style.touchAction = 'none';
  style.userSelect = 'none';
  style.webkitUserSelect = 'none';
  style.webkitTouchCallout = 'none';
  return button;
}

/** True for the keys that press a focused button: Space and Enter. */
const isPressKey = (event) => event.code === 'Space' || event.code === 'Enter' || event.key === ' ' || event.key === 'Enter';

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
 * @property {HTMLElement} [container]  Where the hold-to-walk button goes. Default document.body.
 */

/**
 * Creates the movement component. Each step moves the player forward along
 * getHeading() by one step length, and emits steps:taken with
 * { count, source }, where source is 'sensor', 'button' or 'keys'.
 * @param {MovementOptions} options
 * @returns {{ start: () => Promise<void>, stop: () => void, getPosition: () => import('./core/walk.js').Point,
 *   setBounds: (bounds?: import('./core/walk.js').Bounds) => void, setPosition: (point?: import('./core/walk.js').Point) => void }}
 *   getPosition returns { x, z } in metres, as a new object each time.
 *   setBounds changes where the player may walk, such as the walking area
 *   of a scene that just loaded. setPosition puts the player at a point,
 *   the centre { x: 0, z: 0 } by default.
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
  let button = null;
  let holdPointer = null;
  let holdKey = false;
  const pressed = new Set();

  const heading = () => finite(getHeading());
  const holding = () => holdPointer !== null || holdKey;

  /** Shows whether the button is held: a lighter colour, and data-holding for the ui stylesheet. */
  const paintButton = () => {
    if (!button) return;
    const on = holding();
    button.style.background = on ? HOLDING_COLOR : BUTTON_COLOR;
    if (on) button.dataset.holding = '';
    else delete button.dataset.holding;
  };

  const releaseButton = () => {
    holdPointer = null;
    holdKey = false;
    paintButton();
  };

  /** Stops all walking by button and keys, as when the window loses focus. */
  const releaseAll = () => {
    pressed.clear();
    releaseButton();
  };

  const showButton = (visible) => {
    if (!button) return;
    button.hidden = !visible;
    button.style.display = visible ? '' : 'none';
    if (!visible) releaseButton();
  };

  const onPointerDown = (event) => {
    if (event.button !== 0 || holdPointer !== null) return;
    // Keep the press from selecting text, scrolling, or reaching drag to look.
    event.preventDefault();
    event.stopPropagation();
    holdPointer = event.pointerId;
    try {
      button.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone. pointerup or pointercancel still ends the hold.
    }
    paintButton();
  };

  const onPointerEnd = (event) => {
    if (event.pointerId !== holdPointer) return;
    holdPointer = null;
    paintButton();
  };

  const onButtonKeyDown = (event) => {
    if (!isPressKey(event)) return;
    event.preventDefault();
    event.stopPropagation();
    holdKey = true;
    paintButton();
  };

  const onButtonKeyUp = (event) => {
    if (!isPressKey(event)) return;
    event.preventDefault();
    holdKey = false;
    paintButton();
  };

  const preventDefault = (event) => event.preventDefault();

  const onKeyDown = (event) => {
    const code = walkKeyOf(event);
    if (code) pressed.add(code);
  };

  // A key is always let go, even with a modifier held, so no key gets stuck.
  const onKeyUp = (event) => pressed.delete(event.code);

  const onVisibility = () => {
    if (document.hidden) releaseAll();
  };

  const BUTTON_LISTENERS = [
    ['pointerdown', onPointerDown],
    ['pointerup', onPointerEnd],
    ['pointercancel', onPointerEnd],
    ['lostpointercapture', onPointerEnd],
    ['keydown', onButtonKeyDown],
    ['keyup', onButtonKeyUp],
    ['blur', releaseButton],
    ['contextmenu', preventDefault],
    ['dragstart', preventDefault],
  ];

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
    showButton(controls.button);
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
    const input = inputFromKeys(pressed, holding());
    const steps = walker.update(seconds, heading(), input);
    for (let k = 0; k < steps; k++) emitStep(input.source);
  };

  return {
    async start() {
      if (started) return;
      started = true;
      seated = Boolean(options.settings?.seated);
      unsubscribe = events.on('ui:setting-changed', onSettingChanged);
      button = createWalkButton();
      for (const [type, fn] of BUTTON_LISTENERS) button.addEventListener(type, fn);
      (options.container ?? document.body).append(button);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', releaseAll);
      document.addEventListener('visibilitychange', onVisibility);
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
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', onVisibility);
      releaseAll();
      button.remove();
      button = null;
    },
    getPosition() {
      return walker.getPosition();
    },
    setBounds(bounds) {
      try {
        walker.setBounds(bounds);
      } catch (error) {
        throw new Error(`movement.setBounds: ${error.message}`, { cause: error });
      }
    },
    setPosition(point) {
      try {
        walker.setPosition(point);
      } catch (error) {
        throw new Error(`movement.setPosition: ${error.message}`, { cause: error });
      }
    },
  };
}
