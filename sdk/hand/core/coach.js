// The gesture coach: a short practice that teaches the gestures. Its steps,
// what ticks each one, and what is saved about it. Pure: no storage or
// screen here, so tests can run a whole practice in Node.

/**
 * @typedef {object} CoachStep
 * @property {string} id
 * @property {string} label  What the player does, such as 'Pinch quickly'.
 * @property {string} event  The gesture event that ticks it, or '' for the hand being in view.
 */

/**
 * The practice with the camera hand: show the hand, pinch, hold, twist.
 * @type {readonly CoachStep[]}
 */
export const HAND_STEPS = Object.freeze([
  Object.freeze({ id: 'show', label: 'Show your hand to the camera', event: '' }),
  Object.freeze({ id: 'pinch', label: 'Pinch your thumb and finger quickly', event: 'hand:tapped' }),
  Object.freeze({ id: 'hold', label: 'Pinch and keep holding', event: 'hand:held' }),
  Object.freeze({ id: 'twist', label: 'While holding, turn your wrist', event: 'hand:used' }),
]);

/**
 * The practice with touch or mouse: tap, hold, drag.
 * @type {readonly CoachStep[]}
 */
export const TOUCH_STEPS = Object.freeze([
  Object.freeze({ id: 'tap', label: 'Tap the view', event: 'hand:tapped' }),
  Object.freeze({ id: 'hold', label: 'Press and hold', event: 'hand:held' }),
  Object.freeze({ id: 'drag', label: 'Press and drag', event: 'hand:dragged' }),
]);

/** The gesture events a practice listens to. */
export const COACH_EVENTS = Object.freeze(['hand:tapped', 'hand:held', 'hand:used', 'hand:dragged']);

/** The title of each practice. */
export const COACH_TITLES = Object.freeze({ hand: 'Practice your hand gestures', touch: 'Practice the touch gestures' });

/** Said when every step is done. */
export const COACH_DONE_TEXT = 'Well done. You are ready.';

/**
 * A practice in progress.
 * @param {'hand' | 'touch'} mode
 * @returns {{
 *   steps: () => { id: string, label: string, done: boolean }[],
 *   handleEvent: (name: string) => string[],
 *   setHandVisible: (visible: boolean) => string[],
 *   next: () => { id: string, label: string } | null,
 *   isDone: () => boolean,
 * }}  The two methods that tick steps return the ids of the steps they ticked, in order.
 */
export function createCoach(mode) {
  const list = mode === 'hand' ? HAND_STEPS : TOUCH_STEPS;
  const done = new Set();
  const tick = (step) => {
    if (done.has(step.id)) return [];
    done.add(step.id);
    return [step.id];
  };
  return {
    steps: () => list.map(({ id, label }) => ({ id, label, done: done.has(id) })),
    /**
     * A gesture happened.
     * @param {string} name  Such as 'hand:tapped'.
     */
    handleEvent: (name) => list.filter((step) => step.event === name).flatMap(tick),
    /**
     * The camera sees the hand, or not. Seeing it ticks "show your hand", and losing it later doesn't untick it.
     * @param {boolean} visible
     */
    setHandVisible: (visible) => (visible ? list.filter((step) => step.id === 'show').flatMap(tick) : []),
    /** The first step not done yet, for the prompt. */
    next() {
      const step = list.find(({ id }) => !done.has(id));
      return step ? { id: step.id, label: step.label } : null;
    },
    isDone: () => done.size === list.length,
  };
}

/**
 * Which practices the player has seen on this device, for one app.
 * @typedef {{ hand: boolean, touch: boolean }} CoachSeen
 */

/**
 * Where an app saves what the coach has shown, next to its settings.
 * @param {string} settingsKey  The app's settings key, from settingsKey(location.pathname).
 * @returns {string}
 */
export function coachKey(settingsKey) {
  return `${settingsKey}:coach`;
}

/**
 * Reads what was saved. Anything missing, broken or not true counts as not seen.
 * @param {string | null} text  What localStorage holds, or null.
 * @returns {CoachSeen}
 */
export function parseSeen(text) {
  let saved = null;
  try {
    saved = JSON.parse(text ?? 'null');
  } catch {
    saved = null;
  }
  const object = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  return { hand: object.hand === true, touch: object.touch === true };
}

/**
 * The text to save.
 * @param {CoachSeen} seen
 * @returns {string}
 */
export function serializeSeen(seen) {
  return JSON.stringify({ hand: seen.hand === true, touch: seen.touch === true });
}
