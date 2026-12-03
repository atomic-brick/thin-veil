// Hand measures from MediaPipe's 21 hand landmarks.
// Pure: no browser APIs, and time comes from each frame's timestamp.

import { createLandmarkFilter } from './core/one-euro.js';

/** @typedef {{ x: number, y: number, z?: number }} Landmark one landmark in 0..1 video space */
/** @typedef {{ x: number, y: number }} Point a position in 0..1 screen space */

export const LANDMARK_COUNT = 21;
export const WRIST = 0;
export const THUMB_TIP = 4;
export const INDEX_BASE = 5;
export const INDEX_TIP = 8;
export const MIDDLE_BASE = 9;
export const PINKY_BASE = 17;

/**
 * Whether a value looks like one detected hand: 21 landmarks with numeric x and y.
 * @param {unknown} landmarks
 * @returns {boolean}
 */
export function isHand(landmarks) {
  return Array.isArray(landmarks)
    && landmarks.length >= LANDMARK_COUNT
    && landmarks.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
}

/**
 * Flips landmarks left to right, for a mirrored webcam.
 * @param {Landmark[]} landmarks
 * @returns {Landmark[]}
 */
export function mirrorLandmarks(landmarks) {
  return landmarks.map((p) => ({ ...p, x: 1 - p.x }));
}

function gap(a, b, aspect) {
  return Math.hypot((b.x - a.x) * aspect, b.y - a.y);
}

/**
 * Thumb tip to index tip distance divided by the hand size (wrist to middle finger base).
 * x is scaled by the video's width-to-height ratio, so distances are in true proportion.
 * @param {Landmark[]} landmarks
 * @param {number} [aspect] video width divided by height
 * @returns {number} Infinity when the hand size is zero
 */
export function pinchRatio(landmarks, aspect = 1) {
  const size = gap(landmarks[WRIST], landmarks[MIDDLE_BASE], aspect);
  return size > 0 ? gap(landmarks[THUMB_TIP], landmarks[INDEX_TIP], aspect) / size : Infinity;
}

/**
 * Angle in radians of the line from the index finger base to the pinky base, in -PI..PI.
 * @param {Landmark[]} landmarks
 * @param {number} [aspect] video width divided by height
 * @returns {number}
 */
export function wristAngle(landmarks, aspect = 1) {
  const a = landmarks[INDEX_BASE];
  const b = landmarks[PINKY_BASE];
  return Math.atan2(b.y - a.y, (b.x - a.x) * aspect);
}

/**
 * The middle of the thumb tip and the index tip, clamped to 0..1.
 * @param {Landmark[]} landmarks
 * @returns {Point}
 */
export function pinchPoint(landmarks) {
  const a = landmarks[THUMB_TIP];
  const b = landmarks[INDEX_TIP];
  return { x: clamp01((a.x + b.x) / 2), y: clamp01((a.y + b.y) / 2) };
}

/**
 * Wraps an angle to -PI..PI.
 * @param {number} angle radians
 * @returns {number}
 */
export function wrapAngle(angle) {
  const turn = 2 * Math.PI;
  const wrapped = angle - turn * Math.round(angle / turn);
  return wrapped === -Math.PI ? Math.PI : wrapped;
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

// Gestures: pinch, tap, hold and release from a stream of frames.

/** Pinched when the pinch ratio falls below this. */
export const PINCH_CLOSE = 0.25;
/** Open again when the pinch ratio rises above this. Between the two, the grip keeps its state. */
export const PINCH_OPEN = 0.4;
/** A pinch kept this long is held. */
export const HOLD_MS = 300;
/** A tap's point moves less than this many screen pixels. */
export const TAP_MOVE_PX = 8;
/** A held pinch is used when the wrist turns more than this many radians (25 degrees). */
export const USE_TURN_RAD = (25 * Math.PI) / 180;
/** The hand is lost when no hand has been seen for this long. */
export const LOST_MS = 500;
/** The low-light tip shows when no hand has been seen for this long since the camera started or the last hand. */
export const LOW_LIGHT_MS = 3000;
/** A frame whose hand confidence is below this is ignored, as if no hand was seen. */
export const MIN_CONFIDENCE = 0.5;
/** Time constant of the wrist turn smoothing. */
export const TURN_SMOOTHING_MS = 50;
export const LOW_LIGHT_TEXT = 'More light helps hand tracking. Touch and mouse always work.';
/** The screen size used when a frame doesn't give one: a 390 x 844 phone. */
export const DEFAULT_SCREEN = Object.freeze({ width: 390, height: 844 });

/**
 * One camera frame's worth of input.
 * @typedef {object} HandFrame
 * @property {number} time time of the frame in ms, from a clock that only moves forward
 * @property {Landmark[] | null} landmarks the 21 landmarks of one hand, or null when none was detected
 * @property {number} [confidence] 0..1, how sure the detector is that this is a hand. Below MIN_CONFIDENCE the frame counts as no hand. Missing means sure.
 * @property {number} [aspect] video width divided by height, 1 when missing
 * @property {number} [width] screen width in px, used to measure how far the point moved
 * @property {number} [height] screen height in px
 */

/**
 * What a gesture reports.
 * @typedef {object} HandEvent
 * @property {string} name hand:tapped, hand:held, hand:used, hand:released, hand:lost or hint:shown
 * @property {Record<string, unknown>} detail
 */

/**
 * The hand's current values.
 * @typedef {object} HandState
 * @property {boolean} visible true from the first detected hand until hand:lost, so one missed frame doesn't hide it
 * @property {number | null} pinch 0..1, high when pinched: 1 at or below the pinch threshold, 0 at or above the release threshold
 * @property {Point | null} point where the fingers meet, in 0..1 screen space
 * @property {number | null} wristTurn smoothed angle of the knuckle line in radians, in -PI..PI, growing clockwise on screen
 * @property {number | null} size wrist to middle finger base, in video heights. It grows as the hand moves toward the camera.
 * @property {number} hold 0..1, how far a pinch is toward counting as a hold: 0 when open, 1 once held
 */

/**
 * Turns frames into gestures. It reads no clock: time comes from each frame.
 * @param {{ mirrored?: boolean, filter?: boolean }} [options] mirrored: the camera image is a mirror, so x is flipped.
 *   filter: smooth the landmarks with a One Euro filter. Off unless true. The camera hand turns it on, and tests that feed exact poses leave it off.
 */
export function createGestures(options = {}) {
  const mirrored = Boolean(options.mirrored);
  const filtered = options.filter === true;
  const smoother = createLandmarkFilter();
  let s = fresh();

  function fresh() {
    return {
      grip: 'open',
      visible: false,
      ratio: null,
      pinch: null,
      point: null,
      angle: null,
      size: null,
      hold: 0,
      seenAt: null,
      watchFrom: null,
      hinted: false,
      pinchStart: 0,
      origin: null,
      moved: 0,
      closedPoint: null,
      turnRef: 0,
    };
  }

  /**
   * Takes one frame and returns the gesture events it caused, in order.
   * @param {HandFrame} frame
   * @returns {HandEvent[]}
   */
  function update(frame) {
    const events = [];
    s.watchFrom ??= frame.time;
    const unsure = Number.isFinite(frame.confidence) && frame.confidence < MIN_CONFIDENCE;
    if (!unsure && isHand(frame.landmarks)) see(frame, events);
    else miss(frame.time, events);
    return events;
  }

  function see(frame, events) {
    const flipped = mirrored ? mirrorLandmarks(frame.landmarks) : frame.landmarks;
    const landmarks = filtered ? smoother.smooth(flipped, frame.time) : flipped;
    const aspect = frame.aspect ?? 1;
    s.ratio = pinchRatio(landmarks, aspect);
    s.pinch = pinchStrength(s.ratio);
    s.point = pinchPoint(landmarks);
    s.size = gap(landmarks[WRIST], landmarks[MIDDLE_BASE], aspect);
    s.angle = smoothAngle(s.angle, wristAngle(landmarks, aspect), frame.time - s.seenAt);
    s.visible = true;
    s.seenAt = frame.time;
    s.watchFrom = frame.time;
    grip(frame, events);
    if (s.grip === 'held') s.hold = 1;
    else s.hold = s.grip === 'pinched' ? Math.min(1, (frame.time - s.pinchStart) / HOLD_MS) : 0;
  }

  // A frame without a hand changes nothing until the hand has been gone for LOST_MS,
  // so one missed detection doesn't drop a held pinch.
  function miss(time, events) {
    if (s.visible && time - s.seenAt >= LOST_MS) {
      events.push(event('hand:lost', { held: s.grip === 'held' }));
      s.visible = false;
      s.grip = 'open';
      s.ratio = s.pinch = s.point = s.angle = s.size = null;
      s.hold = 0;
      smoother.reset();
    }
    if (!s.visible && !s.hinted && time - s.watchFrom >= LOW_LIGHT_MS) {
      s.hinted = true;
      events.push(event('hint:shown', { kind: 'camera', text: LOW_LIGHT_TEXT }));
    }
  }

  function grip(frame, events) {
    const { time } = frame;
    if (s.grip === 'open') {
      if (s.ratio < PINCH_CLOSE) {
        s.grip = 'pinched';
        s.pinchStart = time;
        s.origin = s.point;
        s.moved = 0;
        s.closedPoint = s.point;
      }
      return;
    }
    if (s.ratio > PINCH_OPEN) {
      const was = s.grip;
      s.grip = 'open';
      if (was === 'held') events.push(event('hand:released', { point: { ...s.closedPoint } }));
      else if (s.moved < TAP_MOVE_PX) events.push(event('hand:tapped', { point: { ...s.closedPoint } }));
      return;
    }
    s.closedPoint = s.point;
    s.moved = Math.max(s.moved, distancePx(s.point, s.origin, frame));
    if (s.grip === 'pinched') {
      if (time - s.pinchStart < HOLD_MS) return;
      s.grip = 'held';
      s.turnRef = s.angle;
      events.push(event('hand:held', { point: { ...s.point } }));
      return;
    }
    const turn = wrapAngle(s.angle - s.turnRef);
    if (Math.abs(turn) > USE_TURN_RAD) {
      s.turnRef = s.angle;
      events.push(event('hand:used', { point: { ...s.point }, turn }));
    }
  }

  return {
    update,
    /**
     * The hand's current values. While no hand is visible, everything but `visible` is null.
     * @returns {HandState}
     */
    getState() {
      return { visible: s.visible, pinch: s.pinch, point: s.point && { ...s.point }, wristTurn: s.angle, size: s.size, hold: s.hold };
    },
    /**
     * Whether the fingers are open, pinched, or pinched for HOLD_MS or longer.
     * @returns {'open' | 'pinched' | 'held'}
     */
    getGrip() {
      return s.grip;
    },
    /** Forgets everything, as at the start of a camera session. */
    reset() {
      s = fresh();
      smoother.reset();
    },
    /**
     * Forgets the hand when the camera stops, such as when the tab is hidden.
     * The low-light tip stays shown if it was, and its count restarts at the next frame.
     * @returns {HandEvent[]} hand:lost when a hand was visible, so a hold in progress ends
     */
    drop() {
      const events = s.visible ? [event('hand:lost', { held: s.grip === 'held' })] : [];
      s = { ...fresh(), hinted: s.hinted };
      smoother.reset();
      return events;
    },
  };
}

/** How long the hand marker takes to fade out, in ms. */
export const MARKER_FADE_MS = 250;

const MARKER_LOOKS = {
  // A ring: the hand is seen, fingers open.
  open: { size: 28, background: 'transparent', border: '3px solid #ffffff', boxShadow: '0 0 0 2px rgba(0, 0, 0, 0.55)' },
  // A smaller filled disc: pinched.
  pinched: { size: 22, background: '#ffffff', border: '3px solid #ffffff', boxShadow: '0 0 0 2px rgba(0, 0, 0, 0.55)' },
  // A larger filled disc in a second ring: holding.
  held: { size: 34, background: '#ffd166', border: '3px solid #ffffff', boxShadow: '0 0 0 4px rgba(0, 0, 0, 0.55), 0 0 0 7px #ffd166' },
};

/**
 * The hand marker's inline styles for a state. Each grip differs in size and fill as well as color.
 * @param {{ visible: boolean, point: Point | null, grip: 'open' | 'pinched' | 'held', width: number, height: number }} input
 *   width and height: the screen size in px
 * @returns {Record<string, string>} CSS properties for element.style
 */
export function markerStyle({ visible, point, grip, width, height }) {
  const look = MARKER_LOOKS[grip] ?? MARKER_LOOKS.open;
  const style = {
    width: `${look.size}px`,
    height: `${look.size}px`,
    background: look.background,
    border: look.border,
    boxShadow: look.boxShadow,
    opacity: visible && point ? '0.9' : '0',
  };
  if (visible && point) {
    const x = point.x * width - look.size / 2;
    const y = point.y * height - look.size / 2;
    style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }
  return style;
}

/** At most this many detections a second. */
export const DETECT_RATE = 30;

/**
 * Spaces detections to at most `rate` a second on average, from frame times, so a
 * 60, 120 or 144 Hz screen doesn't run detection on every frame. A frame up to a few ms
 * early still counts, so 60 Hz frames give a steady 30 a second despite timer jitter.
 * After a pause it waits a full interval instead of catching up in a burst.
 * @param {number} [rate] detections a second
 * @returns {{ ready: (now: number) => boolean, reset: () => void }} ready(now) is true, and counts a detection, when one may run
 */
export function createDetectClock(rate = DETECT_RATE) {
  const interval = 1000 / rate;
  const slack = Math.min(4, interval / 4);
  let due = -Infinity;
  return {
    ready(now) {
      if (now < due - slack) return false;
      due = Math.max(due + interval, now + interval - slack);
      return true;
    },
    reset() {
      due = -Infinity;
    },
  };
}

const TOUCH_STILL_WORKS = 'Touch and mouse still work.';

/**
 * A message for the player that says why hand input couldn't start and what to do.
 * @param {string} [kind] a DOMException name from getUserMedia, or 'unsupported', 'load' or 'play'
 * @returns {string}
 */
export function cameraErrorMessage(kind) {
  switch (kind) {
    case 'NotAllowedError':
    case 'SecurityError':
    case 'PermissionDeniedError':
      return `Hand input: camera access was blocked. Allow the camera for this site in your browser settings, then turn hand mode on again. ${TOUCH_STILL_WORKS}`;
    case 'NotFoundError':
    case 'OverconstrainedError':
    case 'DevicesNotFoundError':
      return `Hand input: no camera was found. Connect or enable a camera, then turn hand mode on again. ${TOUCH_STILL_WORKS}`;
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return `Hand input: the camera is busy or couldn't start. Close other apps or tabs that use it, then turn hand mode on again. ${TOUCH_STILL_WORKS}`;
    case 'unsupported':
      return `Hand input: this browser can't use the camera on this page. Open the page over HTTPS in Chrome or Safari to use your hand. ${TOUCH_STILL_WORKS}`;
    case 'load':
      return `Hand input: hand tracking couldn't load from vendor/mediapipe/. Check the connection and reload the page. ${TOUCH_STILL_WORKS}`;
    case 'play':
      return `Hand input: the camera opened but its video didn't start. Turn hand mode on again. ${TOUCH_STILL_WORKS}`;
    default:
      return `Hand input: the camera couldn't start${kind ? ` (${kind})` : ''}. Turn hand mode on again, or reload the page. ${TOUCH_STILL_WORKS}`;
  }
}

/**
 * Turns a pinch ratio into the 0..1 pinch strength that getState() reports: 1 at or below
 * PINCH_CLOSE, 0 at or above PINCH_OPEN, and a straight line between.
 * @param {number} ratio thumb-to-index distance over hand size
 * @returns {number}
 */
export function pinchStrength(ratio) {
  const strength = (PINCH_OPEN - ratio) / (PINCH_OPEN - PINCH_CLOSE);
  return Math.min(1, Math.max(0, strength));
}

/**
 * Moves a smoothed angle toward a new one, the short way round, with an exponential filter.
 * @param {number | null} previous the smoothed angle so far, or null for none
 * @param {number} angle the new angle in radians
 * @param {number} dt ms since the previous angle
 * @param {number} [tau] the filter's time constant in ms
 * @returns {number} an angle in -PI..PI
 */
export function smoothAngle(previous, angle, dt, tau = TURN_SMOOTHING_MS) {
  if (previous === null) return angle;
  const weight = 1 - Math.exp(-Math.max(0, dt) / tau);
  return wrapAngle(previous + weight * wrapAngle(angle - previous));
}

/**
 * Whether the app should ask for the camera now. The camera is asked for only after the player
 * turned hand mode on, calibrated and has a scene showing, never twice at once, and not after the game ended.
 * @param {object} state
 * @param {boolean} state.wanted  The player turned hand mode on.
 * @param {boolean} state.on  The camera already runs, or is wanted on.
 * @param {boolean} state.asking  The permission screen or start() is already in progress.
 * @param {boolean} state.calibrated
 * @param {boolean} state.sceneShown  A scene has loaded.
 * @param {boolean} state.ended  The game ended, and no new scene has loaded since.
 * @returns {boolean}
 */
export function shouldStartHand({ wanted, on, asking, calibrated, sceneShown, ended }) {
  return wanted === true && on !== true && asking !== true && calibrated === true && sceneShown === true && ended !== true;
}

function event(name, detail) {
  return { name, detail };
}

function distancePx(a, b, frame) {
  const width = frame.width ?? DEFAULT_SCREEN.width;
  const height = frame.height ?? DEFAULT_SCREEN.height;
  return Math.hypot((a.x - b.x) * width, (a.y - b.y) * height);
}
