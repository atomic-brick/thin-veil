// Hand measures from MediaPipe's 21 hand landmarks.
// Pure: no browser APIs, and time comes from each frame's timestamp.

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
/** The screen size used when a frame doesn't give one: a 390 x 844 phone. */
export const DEFAULT_SCREEN = Object.freeze({ width: 390, height: 844 });

/**
 * One camera frame's worth of input.
 * @typedef {object} HandFrame
 * @property {number} time time of the frame in ms, from a clock that only moves forward
 * @property {Landmark[] | null} landmarks the 21 landmarks of one hand, or null when none was detected
 * @property {number} [aspect] video width divided by height, 1 when missing
 * @property {number} [width] screen width in px, used to measure how far the point moved
 * @property {number} [height] screen height in px
 */

/**
 * What a gesture reports.
 * @typedef {object} HandEvent
 * @property {string} name hand:tapped, hand:held or hand:released
 * @property {Record<string, unknown>} detail
 */

/**
 * The hand's current values.
 * @typedef {object} HandState
 * @property {boolean} visible
 * @property {number | null} pinch thumb-to-index distance over hand size
 * @property {Point | null} point where the fingers meet, in 0..1 screen space
 * @property {number | null} wristTurn angle of the knuckle line in radians
 */

/**
 * Turns frames into gestures. It reads no clock: time comes from each frame.
 * @param {{ mirrored?: boolean }} [options] mirrored: the camera image is a mirror, so x is flipped
 */
export function createGestures(options = {}) {
  const mirrored = Boolean(options.mirrored);
  let s = fresh();

  function fresh() {
    return {
      grip: 'open',
      visible: false,
      pinch: null,
      point: null,
      angle: null,
      pinchStart: 0,
      origin: null,
      moved: 0,
      closedPoint: null,
    };
  }

  /**
   * Takes one frame and returns the gesture events it caused, in order.
   * @param {HandFrame} frame
   * @returns {HandEvent[]}
   */
  function update(frame) {
    const events = [];
    if (!isHand(frame.landmarks)) {
      s.visible = false;
      s.pinch = s.point = s.angle = null;
      return events;
    }
    const landmarks = mirrored ? mirrorLandmarks(frame.landmarks) : frame.landmarks;
    const aspect = frame.aspect ?? 1;
    s.pinch = pinchRatio(landmarks, aspect);
    s.point = pinchPoint(landmarks);
    s.angle = wristAngle(landmarks, aspect);
    s.visible = true;
    grip(frame, events);
    return events;
  }

  function grip(frame, events) {
    const { time } = frame;
    if (s.grip === 'open') {
      if (s.pinch < PINCH_CLOSE) {
        s.grip = 'pinched';
        s.pinchStart = time;
        s.origin = s.point;
        s.moved = 0;
        s.closedPoint = s.point;
      }
      return;
    }
    if (s.pinch > PINCH_OPEN) {
      const was = s.grip;
      s.grip = 'open';
      if (was === 'held') events.push(event('hand:released', { point: { ...s.closedPoint } }));
      else if (s.moved < TAP_MOVE_PX) events.push(event('hand:tapped', { point: { ...s.closedPoint } }));
      return;
    }
    s.closedPoint = s.point;
    s.moved = Math.max(s.moved, distancePx(s.point, s.origin, frame));
    if (s.grip === 'pinched' && time - s.pinchStart >= HOLD_MS) {
      s.grip = 'held';
      events.push(event('hand:held', { point: { ...s.point } }));
    }
  }

  return {
    update,
    /**
     * The hand's current values. While no hand is visible, everything but `visible` is null.
     * @returns {HandState}
     */
    getState() {
      return { visible: s.visible, pinch: s.pinch, point: s.point && { ...s.point }, wristTurn: s.angle };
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
    },
  };
}

function event(name, detail) {
  return { name, detail };
}

function distancePx(a, b, frame) {
  const width = frame.width ?? DEFAULT_SCREEN.width;
  const height = frame.height ?? DEFAULT_SCREEN.height;
  return Math.hypot((a.x - b.x) * width, (a.y - b.y) * height);
}
