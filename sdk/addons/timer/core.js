// The timer addon's logic: the settings check, the countdown and its m:ss
// display. Pure: time comes in as a parameter, in milliseconds.

/** Under this much time left, the timer shows its warning style. */
export const LOW_MS = 60_000;

/** The events the countdown reacts to. */
export const TIMER_EVENTS = ['calibrated', 'scene-loaded', 'ended', 'calm-on', 'switched-on', 'switched-off', 'tick'];

/**
 * The name of the timer's toggle on the start screen, when its settings have `optional`.
 * sdk/index.js names each addon's toggle after the addon, and the ui announces a change as
 * ui:setting-changed { name: 'timer', value }.
 */
export const SETTING_NAME = 'timer';

/**
 * @typedef {object} TimerState
 * @property {number} total  The time limit, in milliseconds.
 * @property {'waiting' | 'running' | 'ended' | 'calm' | 'off'} phase
 *   waiting: not calibrated yet. calm: calm mode is on, so the countdown never runs.
 *   off: the player's optional toggle is off, so the countdown doesn't run until it's switched on.
 * @property {boolean} calibrated  True once the player has calibrated.
 * @property {number | null} deadline  When time runs out, from the same clock as `time`, while running.
 * @property {number} remaining  Milliseconds left at the last step.
 * @property {boolean} over  While off: true when the game ended and no new scene has loaded since.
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
 * Checks the timer's settings from scene.js. `optional` makes the countdown the
 * player's choice: the start screen shows a toggle with its label, and the
 * countdown runs only while the toggle is on.
 * @param {unknown} settings
 * @returns {{ seconds: number, optional?: { label: string, default: boolean } }}
 */
export function checkTimerSettings(settings) {
  const seconds = /** @type {any} */ (settings)?.seconds;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    throw new TypeError(`Timer addon: settings.seconds is ${describeValue(seconds)}. In scene.js, set it to the time limit in seconds, a positive number such as 600.`);
  }
  const optional = /** @type {any} */ (settings).optional;
  if (optional === undefined) return { seconds };
  if (optional === null || typeof optional !== 'object' || Array.isArray(optional)) {
    throw new TypeError(`Timer addon: settings.optional is ${describeValue(optional)}. In scene.js, set it to { label: 'Pressure mode', default: false }, or leave it out to always run the timer.`);
  }
  for (const key of Object.keys(optional)) {
    if (key !== 'label' && key !== 'default') {
      throw new TypeError(`Timer addon: settings.optional.${key} isn't a field. In scene.js, optional has label and default: { label: 'Pressure mode', default: false }.`);
    }
  }
  if (typeof optional.label !== 'string' || optional.label.trim() === '') {
    throw new TypeError(`Timer addon: settings.optional.label is ${describeValue(optional.label)}. In scene.js, set it to the toggle's text on the start screen, such as 'Pressure mode'.`);
  }
  if (optional.default !== undefined && typeof optional.default !== 'boolean') {
    throw new TypeError(`Timer addon: settings.optional.default is ${describeValue(optional.default)}. In scene.js, set it to true to start with the timer on, or false.`);
  }
  return { seconds, optional: { label: optional.label, default: optional.default === true } };
}

/**
 * A countdown that waits for the player to calibrate.
 * @param {number} seconds  The time limit.
 * @param {{ calm?: boolean, enabled?: boolean }} [options]  calm: calm mode is on, so the countdown never runs.
 *   enabled: false starts with the optional toggle off.
 * @returns {TimerState}
 */
export function createTimerState(seconds, { calm = false, enabled = true } = {}) {
  const total = seconds * 1000;
  const phase = calm ? 'calm' : enabled ? 'waiting' : 'off';
  return { total, phase, calibrated: false, deadline: null, remaining: total, over: false };
}

const begin = (state, time) => ({ ...state, phase: 'running', deadline: time + state.total, remaining: state.total });

/**
 * Moves the countdown on by one event.
 * @param {TimerState} state  Not changed.
 * @param {'calibrated' | 'scene-loaded' | 'ended' | 'calm-on' | 'switched-on' | 'switched-off' | 'tick'} event
 *   switched-on and switched-off are the player turning the optional toggle on or off.
 *   Off, the countdown stops and hides, and only notes that the player calibrated and that the game
 *   ended. Switched on again, it starts a full countdown if the player has calibrated and the game
 *   hasn't ended, and otherwise waits for the next calibration or scene.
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
      if (state.phase === 'off') return { state: { ...state, over: false }, timeout: false };
      return state.phase === 'ended' && state.calibrated ? { state: begin(state, time), timeout: false } : same;
    case 'switched-off':
      if (state.phase === 'off') return same;
      return { state: { ...state, phase: 'off', deadline: null, over: state.phase === 'ended' }, timeout: false };
    case 'switched-on': {
      if (state.phase !== 'off') return same;
      const on = { ...state, over: false };
      // After the game ended, the next scene starts the countdown, as it does when the timer was never off.
      if (state.over) return { state: { ...on, phase: 'ended' }, timeout: false };
      return { state: state.calibrated ? begin(on, time) : { ...on, phase: 'waiting' }, timeout: false };
    }
    case 'ended':
      if (state.phase === 'off') return { state: { ...state, over: true }, timeout: false };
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
