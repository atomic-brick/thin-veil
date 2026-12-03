// Looking around. Listens to the motion sensors, dragging and the arrow
// keys, and gives the view rotation each frame. Browser code: the logic is
// in core/, and this file only connects it to the browser.

import { deviceRotation } from './core/device.js';
import { eulerYXZ, multiply, rotationY } from './core/math.js';
import { iosCompassHeading, absoluteCompassHeading, compassSample } from './core/compass.js';
import { NO_REFERENCE, recordReference, applyReference } from './core/reference.js';
import { createSmoothing, smoothRotation, SMOOTHING_MS } from './core/smoothing.js';
import {
  createLook, lookMode, recenterLook, startDrag, moveDrag, endDrag, isLookKey, holdKeys, viewRotation,
} from './core/look.js';
import {
  createSensors, isValidReading, permissionAnswered, sensorsUnsupported, readingArrived, checkSensors,
} from './core/sensors.js';

/**
 * @typedef {import('./core/math.js').Quaternion} Quaternion
 * @typedef {import('./core/sensors.js').SensorStatus} SensorStatus
 * @typedef {'granted' | 'denied' | 'not-needed'} Permission
 */

/**
 * @typedef {object} EventsBus
 * @property {(name: string, fn: (detail: any) => void) => (() => void)} on  Returns a function that unsubscribes.
 * @property {(name: string, fn: (detail: any) => void) => void} off
 * @property {(name: string, detail?: any) => void} emit
 */

/**
 * @typedef {object} OrientationOptions
 * @property {EventsBus} [events]  The SDK's events bus. Orientation listens for ui:setting-changed.
 * @property {{ seated?: boolean }} [settings]  The player's settings. `seated` turns on seated play.
 * @property {HTMLElement} [element]  Where dragging looks around: the space's canvas. Without it, dragging works on the whole page, but touch-action isn't set, so phones may scroll instead.
 * @property {number} [smoothing=40]  The smoothing time constant in milliseconds. 0 turns smoothing off.
 * @property {(event: PointerEvent) => boolean} [shouldLook]  Asked when a press starts. Return false when the press does something else, such as dragging an object, and the view stays still. Default: always look.
 */

/**
 * @typedef {object} Orientation
 * @property {() => Promise<void>} start  Starts listening. Resolves at once; use ready() for the sensor status.
 * @property {() => void} stop  Removes every listener and timer.
 * @property {() => Quaternion} getRotation  The view rotation now. After calibration, -Z is forward and +Y is up.
 * @property {() => number} getHeading  The view's yaw in radians, in (-π, π]. Positive is turned left.
 * @property {() => SensorStatus} getSensorStatus  'waiting', 'available' or 'missing'.
 * @property {() => Promise<'available' | 'missing'>} ready  Resolves once the sensor status is known.
 * @property {() => Promise<Permission>} requestPermission  Asks for motion permission. Call it directly in a tap.
 * @property {() => void} recenter  Makes the current view forward and level, and clears the heading correction.
 * @property {() => ({ compass: number, sensor: number, time: number } | null)} getCompassSample
 *   The latest compass heading paired with the phone's own heading, for calibration's drift helper, or null without a compass.
 * @property {(radians: number) => void} setHeadingCorrection  Turns the phone's view left by this angle, to undo drift.
 */

/**
 * Creates the orientation component.
 * @param {OrientationOptions} [options]
 * @returns {Orientation}
 */
export function createOrientation(options = {}) {
  const { events = null, settings = {}, element = null, smoothing = SMOOTHING_MS, shouldLook = null } = options;

  let seated = Boolean(settings.seated);
  let sensors = createSensors();
  let smoothed = createSmoothing(smoothing);
  let reference = NO_REFERENCE;
  let correction = 0;
  /** The latest phone rotation before smoothing, to pair with compass readings. */
  let latest = null;
  let compass = null;
  let look = createLook();
  const heldKeys = new Set();
  let lastStep = null;
  let started = false;
  let timer = null;
  let granted = false;
  let pendingPermission = null;
  let readyWaiters = [];
  let pointerId = null;
  let dragTarget = null;
  let previousTouchAction = null;
  let unsubscribe = null;
  /** Every listener start() added, as [target, type, handler], so stop() removes exactly those. */
  const listeners = [];

  const now = () => performance.now();
  const mode = () => lookMode(sensors.status, seated);

  function listen(target, type, handler) {
    target.addEventListener(type, handler);
    listeners.push([target, type, handler]);
  }

  function setSensors(next) {
    const before = sensors.status;
    sensors = next;
    if (sensors.status === 'waiting') {
      scheduleCheck();
      return;
    }
    if (before === 'waiting') {
      clearTimer();
      for (const resolve of readyWaiters.splice(0)) resolve(sensors.status);
    }
  }

  function scheduleCheck() {
    if (!started || timer !== null || sensors.deadline === null) return;
    timer = setTimeout(() => {
      timer = null;
      setSensors(checkSensors(sensors, now()));
    }, Math.max(0, sensors.deadline - now()));
  }

  function clearTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function screenAngle() {
    const angle = window.screen?.orientation?.angle;
    if (typeof angle === 'number') return angle;
    // window.orientation is older, and the only one on iOS before 16.4.
    return typeof window.orientation === 'number' ? window.orientation : 0;
  }

  function onOrientation(event) {
    const reading = { alpha: event.alpha, beta: event.beta, gamma: event.gamma };
    setSensors(readingArrived(sensors, reading));
    if (sensors.status !== 'available' || !isValidReading(reading)) return;
    latest = deviceRotation(reading, screenAngle());
    smoothed = smoothRotation(smoothed, latest, now());
    // iOS puts its compass heading on the same readings.
    const heading = iosCompassHeading(event.webkitCompassHeading, event.webkitCompassAccuracy);
    if (heading !== null) takeCompass(heading);
  }

  /** Android Chrome sends compass-based readings as a separate event. */
  function onAbsoluteOrientation(event) {
    const reading = { alpha: event.alpha, beta: event.beta, gamma: event.gamma };
    if (sensors.status !== 'available' || !latest || !isValidReading(reading)) return;
    takeCompass(absoluteCompassHeading(reading, screenAngle()));
  }

  function takeCompass(heading) {
    const sample = compassSample(heading, latest);
    if (sample) compass = { ...sample, time: now() };
  }

  /** Turns the view for the arrow keys held since the last step. */
  function step() {
    const time = now();
    if (lastStep !== null && heldKeys.size > 0) look = holdKeys(look, heldKeys, time - lastStep, mode());
    lastStep = time;
  }

  function onPointerDown(event) {
    if (pointerId !== null || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // A press on an object to twist or pull drags the object, not the view.
    if (shouldLook && !shouldLook(event)) return;
    look = startDrag(look, event.clientX, event.clientY, mode());
    if (look.drag) pointerId = event.pointerId;
  }

  function onPointerMove(event) {
    if (event.pointerId !== pointerId) return;
    const wasActive = Boolean(look.drag?.active);
    look = moveDrag(look, event.clientX, event.clientY, mode());
    if (!wasActive && look.drag?.active) {
      try {
        dragTarget.setPointerCapture(pointerId);
      } catch {
        // The pointer is already gone. pointerup or pointercancel ends the drag.
      }
    }
  }

  function onPointerEnd(event) {
    if (event.pointerId !== pointerId) return;
    pointerId = null;
    look = endDrag(look);
  }

  function describeKey(event) {
    const focused = event.target;
    const isElement = focused && focused.nodeType === 1;
    return {
      key: event.key,
      altKey: event.altKey,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      target: isElement
        ? { tagName: focused.tagName, type: focused.type, role: focused.getAttribute('role'), isContentEditable: focused.isContentEditable }
        : null,
    };
  }

  function onKeyDown(event) {
    if (!isLookKey(describeKey(event), mode())) return;
    // Keep the page from scrolling.
    event.preventDefault();
    if (heldKeys.has(event.key)) return;
    step();
    heldKeys.add(event.key);
  }

  function onKeyUp(event) {
    if (!heldKeys.has(event.key)) return;
    step();
    heldKeys.delete(event.key);
  }

  function onBlur() {
    step();
    heldKeys.clear();
    pointerId = null;
    look = endDrag(look);
  }

  function onSettingChanged(payload) {
    // The contract doesn't say whether handlers get the detail or an event that holds it, so accept both.
    const setting = payload && typeof payload.detail === 'object' && payload.detail !== null ? payload.detail : payload;
    if (setting?.name !== 'seated') return;
    step();
    seated = Boolean(setting.value);
  }

  function start() {
    if (started) return Promise.resolve();
    started = true;
    const Orientation = window.DeviceOrientationEvent;
    if (!Orientation) {
      setSensors(sensorsUnsupported(sensors));
    } else {
      listen(window, 'deviceorientation', onOrientation);
      listen(window, 'deviceorientationabsolute', onAbsoluteOrientation);
      if (typeof Orientation.requestPermission !== 'function') {
        setSensors(permissionAnswered(sensors, 'not-needed', now()));
      }
    }
    dragTarget = element ?? document.documentElement;
    listen(dragTarget, 'pointerdown', onPointerDown);
    listen(dragTarget, 'lostpointercapture', onPointerEnd);
    // Moves and releases are heard on the window, so a drag that leaves the element still ends.
    listen(window, 'pointermove', onPointerMove);
    listen(window, 'pointerup', onPointerEnd);
    listen(window, 'pointercancel', onPointerEnd);
    if (element) {
      // Touch drags look around instead of scrolling or zooming the page.
      previousTouchAction = element.style.touchAction;
      element.style.touchAction = 'none';
    }
    listen(window, 'keydown', onKeyDown);
    listen(window, 'keyup', onKeyUp);
    listen(window, 'blur', onBlur);
    if (events) {
      const off = events.on('ui:setting-changed', onSettingChanged);
      unsubscribe = typeof off === 'function' ? off : () => events.off('ui:setting-changed', onSettingChanged);
    }
    scheduleCheck();
    return Promise.resolve();
  }

  function stop() {
    if (!started) return;
    started = false;
    clearTimer();
    for (const [target, type, handler] of listeners.splice(0)) target.removeEventListener(type, handler);
    if (element && previousTouchAction !== null) element.style.touchAction = previousTouchAction;
    previousTouchAction = null;
    unsubscribe?.();
    unsubscribe = null;
    heldKeys.clear();
    pointerId = null;
    look = endDrag(look);
    for (const resolve of readyWaiters.splice(0)) resolve(sensors.status === 'available' ? 'available' : 'missing');
  }

  function finishPermission(permission) {
    pendingPermission = null;
    if (permission === 'granted') granted = true;
    setSensors(permissionAnswered(sensors, permission, now()));
    return permission;
  }

  function requestPermission() {
    if (granted) return Promise.resolve('granted');
    if (pendingPermission) return pendingPermission;
    const Orientation = window.DeviceOrientationEvent;
    if (!Orientation || typeof Orientation.requestPermission !== 'function') {
      return Promise.resolve(finishPermission('not-needed'));
    }
    let request;
    try {
      // iOS allows these only during a tap, so both start now, before anything is awaited.
      // Steps needs the motion half, and asking together means one prompt.
      request = Promise.resolve(Orientation.requestPermission());
      const Motion = window.DeviceMotionEvent;
      if (typeof Motion?.requestPermission === 'function') Promise.resolve(Motion.requestPermission()).catch(() => {});
    } catch (error) {
      request = Promise.reject(error);
    }
    pendingPermission = request.then(
      (answer) => finishPermission(answer === 'granted' ? 'granted' : 'denied'),
      (error) => {
        console.warn(`ThinVeil orientation: the motion permission request failed (${error?.name ?? error}). iOS allows it only during a tap, so call calibration.calibrate() or orientation.requestPermission() directly in the button's click handler, before any await.`);
        return finishPermission('denied');
      },
    );
    return pendingPermission;
  }

  function ready() {
    if (sensors.status !== 'waiting') return Promise.resolve(sensors.status);
    return new Promise((resolve) => readyWaiters.push(resolve));
  }

  /** The calibrated, smoothed phone rotation, or null without sensors. */
  function phoneRotation() {
    if (sensors.status !== 'available' || !smoothed.rotation) return null;
    return applyReference(reference, smoothed.rotation);
  }

  function getRotation() {
    step();
    const phone = phoneRotation();
    const corrected = phone && correction !== 0 ? multiply(rotationY(correction), phone) : phone;
    const q = viewRotation(mode(), look, corrected);
    return { x: q.x, y: q.y, z: q.z, w: q.w };
  }

  function recenter() {
    step();
    look = recenterLook(look);
    correction = 0;
    if (sensors.status === 'available' && smoothed.rotation) reference = recordReference(smoothed.rotation);
  }

  return {
    start,
    stop,
    getRotation,
    getHeading: () => eulerYXZ(getRotation()).yaw,
    getSensorStatus: () => sensors.status,
    ready,
    requestPermission,
    recenter,
    getCompassSample: () => (compass ? { ...compass } : null),
    setHeadingCorrection: (radians) => {
      correction = Number.isFinite(radians) ? radians : 0;
    },
  };
}
