// The aiming label: a few words near the aiming ring that name the target
// and say what to do with it, built from its abilities. Pure.

import { abilitiesOf } from './abilities.js';

/**
 * 'hand': the camera hand, with pinches. 'touch': touch and mouse, with taps and presses.
 * @typedef {'hand' | 'touch'} LabelMode
 */

/**
 * A readable name from an id: 'music-box' becomes 'Music box'.
 * @param {string} id
 * @returns {string}
 */
export function humanize(id) {
  const words = String(id).replace(/-+/g, ' ').trim();
  return words === '' ? '' : words[0].toUpperCase() + words.slice(1);
}

const lower = (id) => humanize(id).toLowerCase();

/** What to do for each ability, in the words of each input. */
const WORDS = {
  hand: {
    pull: 'pinch and pull toward you',
    pickUp: 'pinch and hold to pick up',
    open: 'pinch to open',
    twist: 'pinch and twist',
    clue: 'pinch to read',
    give: (item) => `pinch to give the ${item}`,
    use: (item) => `keep pinching to use the ${item}`,
  },
  touch: {
    pull: 'press and drag down to pull',
    pickUp: 'press and hold to pick up',
    open: 'tap to open',
    twist: 'tap to turn, or press and drag sideways to twist',
    clue: 'tap to read',
    give: (item) => `tap to give the ${item}`,
    use: (item) => `press and hold to use the ${item}`,
  },
};

/**
 * What the player can do to an object now, in a few words, such as
 * 'pinch and twist', or '' when the object has nothing to say.
 * @param {import('./abilities.js').AbilityState} state
 * @param {string} id
 * @param {LabelMode} [mode]
 * @returns {string}
 */
export function gesturePhrase(state, id, mode = 'hand') {
  const words = WORDS[mode] ?? WORDS.hand;
  const object = state.objects.get(id);
  if (!object) return '';
  const { pickUp, accept, use, turn, open, clue, pull } = abilitiesOf(state, id);
  const held = state.held;
  if (held !== null) {
    if (accept?.accepts.includes(held) && !object.accepted.includes(held)) return words.give(lower(held));
    if (use?.items.includes(held) && !object.done) return words.use(lower(held));
  }
  if (pull && !object.pulled && !object.locked) return words.pull;
  if (pickUp) return words.pickUp;
  // A locked door that takes a key says so, instead of offering to open it.
  if (open && !object.open && object.locked && accept) {
    const needed = accept.accepts.filter((item) => !object.accepted.includes(item));
    if (needed.length > 0) return `locked, needs the ${needed.map(lower).join(' or the ')}`;
  }
  if (open && !object.open) return words.open;
  if (turn) return words.twist;
  if (clue) return words.clue;
  const wanted = accept ? accept.accepts.filter((item) => !object.accepted.includes(item)) : [];
  if (wanted.length > 0) return `takes the ${wanted.map(lower).join(' or ')}`;
  if (use && !object.done) return `needs the ${use.items.map(lower).join(' or ')}`;
  return '';
}

/**
 * The label for a target: its name, then what to do, such as 'Music box: pinch and twist'.
 * @param {import('./abilities.js').AbilityState} state
 * @param {string | null} id  The target, or null for no label.
 * @param {LabelMode} [mode]
 * @returns {string}  '' when there's no target.
 */
export function gestureLabel(state, id, mode = 'hand') {
  if (id === null || !state.objects.has(id)) return '';
  const phrase = gesturePhrase(state, id, mode);
  return phrase === '' ? humanize(id) : `${humanize(id)}: ${phrase}`;
}
