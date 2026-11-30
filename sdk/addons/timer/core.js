// The timer addon's logic: the settings check, the countdown and its m:ss
// display. Pure: time comes in as a parameter, in milliseconds.

/** Under this much time left, the timer shows its warning style. */
export const LOW_MS = 60_000;

/** The events the countdown reacts to. */
export const TIMER_EVENTS = ['calibrated', 'scene-loaded', 'ended', 'calm-on', 'tick'];

/**
 * @typedef {object} TimerState
 * @property {number} total  The time limit, in milliseconds.
 * @property {'waiting' | 'running' | 'ended' | 'calm'} phase
 *   waiting: not calibrated yet. calm: calm mode is on, so the countdown never runs.
 * @property {boolean} calibrated  True once the player has calibrated.
 * @property {number | null} deadline  When time runs out, from the same clock as `time`, while running.
 * @property {number} remaining  Milliseconds left at the last step.
 */

function describeValue(value) {
  if (typeof value === 'string') return `"${value}"`;
  if (typeof value === 'function') return 'a function';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  if (typeof value === 'object') return 'an object';
  return String(value);
}

/**
 * Checks the timer's settings from scene.js.
 * @param {unknown} settings
 * @returns {{ seconds: number }}
 */
export function checkTimerSettings(settings) {
  const seconds = /** @type {any} */ (settings)?.seconds;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    throw new TypeError(`Timer addon: settings.seconds is ${describeValue(seconds)}. In scene.js, set it to the time limit in seconds, a positive number such as 600.`);
  }
  return { seconds };
}

/**
 * A countdown that waits for the player to calibrate.
 * @param {number} seconds  The time limit.
 * @param {{ calm?: boolean }} [options]  calm: calm mode is on, so the countdown never runs.
 * @returns {TimerState}
 */
export function createTimerState(seconds, { calm = false } = {}) {
  const total = seconds * 1000;
  return { total, phase: calm ? 'calm' : 'waiting', calibrated: false, deadline: null, remaining: total };
}

const begin = (state, time) => ({ ...state, phase: 'running', deadline: time + state.total, remaining: state.total });

/**
 * Moves the countdown on by one event.
 * @param {TimerState} state  Not changed.
 * @param {'calibrated' | 'scene-loaded' | 'ended' | 'calm-on' | 'tick'} event
 * @param {number} time  Now, in milliseconds.
 * @returns {{ state: TimerState, timeout: boolean }}  timeout is true once, when time runs out.
 */
export function timerStep(state, event, time) {
  if (!TIMER_EVENTS.includes(event)) {
    throw new TypeError(`timerStep(state, event, time): event is ${describeValue(event)}. Use ${TIMER_EVENTS.join(', ')}.`);
  }
  const same = { state, timeout: false };
  if (state.phase === 'calm') return same;
  switch (event) {
    case 'calm-on':
      return { state: { ...state, phase: 'calm', deadline: null }, timeout: false };
    case 'calibrated': {
      const calibrated = { ...state, calibrated: true };
      return { state: state.phase === 'waiting' ? begin(calibrated, time) : calibrated, timeout: false };
    }
    case 'scene-loaded':
      return state.phase === 'ended' && state.calibrated ? { state: begin(state, time), timeout: false } : same;
    case 'ended':
      if (state.phase !== 'running') return same;
      return { state: { ...state, phase: 'ended', deadline: null, remaining: Math.max(0, state.deadline - time) }, timeout: false };
    default: {
      if (state.phase !== 'running') return same;
      const remaining = Math.max(0, state.deadline - time);
      if (remaining > 0) return { state: { ...state, remaining }, timeout: false };
      return { state: { ...state, phase: 'ended', deadline: null, remaining: 0 }, timeout: true };
    }
  }
}

/**
 * The whole seconds left, rounded up, or null when the countdown isn't running.
 * @param {TimerState} state
 * @param {number} time  Now, in milliseconds.
 * @returns {number | null}
 */
export function secondsLeft(state, time) {
  if (state.phase !== 'running') return null;
  return Math.ceil(Math.max(0, state.deadline - time) / 1000);
}

/**
 * True when little time is left, for the warning style.
 * @param {TimerState} state
 * @returns {boolean}
 */
export function isLow(state) {
  return state.phase === 'running' && state.remaining <= LOW_MS;
}

/**
 * Formats the time left as minutes and seconds, rounding up, so it shows
 * 0:00 only when time has run out. 61 000 ms → "1:01".
 * @param {number} ms
 * @returns {string}
 */
export function formatClock(ms) {
  const total = Math.max(0, Math.ceil((Number.isFinite(ms) ? ms : 0) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
