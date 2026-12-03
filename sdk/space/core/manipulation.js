// Twist and pull: gestures that move an object live while the player holds
// it, then settle when the player lets go. The ability state keeps one drag.
// Pure: the hand's values come in as parameters, once per frame.

import { abilitiesOf, newResult, emit } from './abilities.js';

/** Touch and mouse: radians of twist per pixel dragged sideways. */
export const TWIST_RAD_PER_PX = 0.012;
/** The camera hand pulls when it grows by this much in the image (35 percent)... */
export const PULL_GROWTH = 0.35;
/** ...or when its point moves down by this much of the screen height (20 percent). */
export const PULL_DOWN = 0.2;
/** Touch and mouse pull when dragged down this many pixels. */
export const PULL_TOUCH_PX = 120;

/**
 * A twist or a pull in progress.
 * @typedef {object} Drag
 * @property {string} id  The object.
 * @property {'twist' | 'pull'} kind
 * @property {'hand' | 'touch'} source  The camera hand, or touch and mouse.
 * @property {number | null} last  Twist from the hand: the last wrist angle seen.
 * @property {number} total  Twist: radians turned so far, clockwise positive.
 * @property {{ y: number, size: number } | null} ref  Pull from the hand: where the hand was when the pull began.
 * @property {number} progress  Pull: 0 to 1.
 */

/**
 * The hand's values for one frame.
 * @typedef {object} DragInput
 * @property {number | null} [wrist]  hand.getState().wristTurn, in radians.
 * @property {number | null} [size]  hand.getState().size.
 * @property {number | null} [y]  hand.getState().point.y, from 0 at the top to 1 at the bottom.
 * @property {number | null} [dx]  Touch: pixels dragged sideways since the drag began.
 * @property {number | null} [dy]  Touch: pixels dragged down since the drag began.
 */

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const TURN = 2 * Math.PI;
const wrap = (angle) => angle - TURN * Math.round(angle / TURN);
const mod = (value, steps) => ((value % steps) + steps) % steps;

/**
 * What the player can do to an object by holding it: 'pull' while it hasn't
 * been pulled, 'twist' for an object that turns and isn't picked up, or null.
 * A locked object can't be pulled, so a hold on it shows its hint.
 * @param {import('./abilities.js').AbilityState} state
 * @param {string | null} id
 * @returns {'twist' | 'pull' | null}
 */
export function dragKind(state, id) {
  const object = id === null ? undefined : state.objects.get(id);
  if (state.ended || !object || !object.visible || state.held === id) return null;
  const { pickUp, turn, pull, open } = abilitiesOf(state, id);
  if (pull && !object.pulled) return object.locked ? null : 'pull';
  if (turn && !pickUp && !(open && !object.open)) return 'twist';
  return null;
}

/**
 * Starts a twist or a pull on an object.
 * @param {import('./abilities.js').AbilityState} state
 * @param {string | null} id  The object under the hand.
 * @param {'hand' | 'touch'} source
 * @returns {boolean}  False when the object can't be twisted or pulled, and nothing started.
 */
export function beginDrag(state, id, source) {
  const kind = dragKind(state, id);
  if (kind === null) return false;
  state.hold = { pinchSeen: false };
  state.drag = { id, kind, source, last: null, total: 0, ref: null, progress: 0 };
  return true;
}

/**
 * Moves the object with the hand. Call it once per frame while state.drag is set.
 * A pull that goes all the way completes at once: object:pulled, and open for an object that opens.
 * @param {import('./abilities.js').AbilityState} state
 * @param {DragInput} input
 * @returns {import('./abilities.js').Result}
 */
export function updateDrag(state, input) {
  const result = newResult();
  const drag = state.drag;
  if (!drag) return result;
  const object = state.objects.get(drag.id);
  if (state.ended || !object.visible) {
    state.drag = null;
    return result;
  }
  return drag.kind === 'twist' ? updateTwist(state, drag, input, result) : updatePull(state, drag, input, result);
}

function updateTwist(state, drag, input, result) {
  const { steps } = abilitiesOf(state, drag.id).turn;
  if (drag.source === 'touch') {
    if (Number.isFinite(input.dx)) drag.total = input.dx * TWIST_RAD_PER_PX;
  } else if (Number.isFinite(input.wrist)) {
    if (drag.last !== null) drag.total += wrap(input.wrist - drag.last);
    drag.last = input.wrist;
  }
  const turns = state.objects.get(drag.id).turns + (drag.total * steps) / TURN;
  result.effects.push({ type: 'twist', id: drag.id, turns });
  return result;
}

function updatePull(state, drag, input, result) {
  if (drag.source === 'touch') {
    if (Number.isFinite(input.dy)) drag.progress = clamp01(input.dy / PULL_TOUCH_PX);
  } else if (Number.isFinite(input.size) && Number.isFinite(input.y) && input.size > 0) {
    drag.ref ??= { y: input.y, size: input.size };
    const grown = (input.size / drag.ref.size - 1) / PULL_GROWTH;
    const down = (input.y - drag.ref.y) / PULL_DOWN;
    drag.progress = clamp01(Math.max(grown, down));
  }
  // A hair under 1 counts, so rounding in the division can't leave a full pull short.
  if (drag.progress < 1 - 1e-9) {
    result.effects.push({ type: 'pulling', id: drag.id, progress: drag.progress });
    return result;
  }
  const object = state.objects.get(drag.id);
  object.pulled = true;
  state.drag = null;
  result.effects.push({ type: 'pulling', id: drag.id, progress: 1 });
  emit(result, 'object:pulled', { id: drag.id });
  if (abilitiesOf(state, drag.id).open && !object.open) {
    object.open = true;
    object.locked = false;
    result.effects.push({ type: 'open', id: drag.id, from: 1 });
    emit(result, 'object:opened', { id: drag.id });
  } else {
    result.effects.push({ type: 'pull', id: drag.id });
  }
  return result;
}

/**
 * Ends the twist or pull, as when the player lets go. A twist snaps to the
 * nearest step and emits object:turned once for each step passed. A pull that
 * didn't go all the way springs back.
 * @param {import('./abilities.js').AbilityState} state
 * @returns {import('./abilities.js').Result}  Nothing when there was no drag.
 */
export function endDrag(state) {
  const result = newResult();
  const drag = state.drag;
  if (!drag) return result;
  state.drag = null;
  const object = state.objects.get(drag.id);
  if (drag.kind === 'pull') {
    if (drag.progress > 0) result.effects.push({ type: 'unpull', id: drag.id, from: drag.progress });
    return result;
  }
  const { steps } = abilitiesOf(state, drag.id).turn;
  const live = (drag.total * steps) / TURN;
  const passed = Math.round(live);
  const before = object.turns;
  const direction = Math.sign(passed);
  for (let k = 0; k < Math.abs(passed); k++) {
    object.turns += direction;
    emit(result, 'object:turned', { id: drag.id, value: mod(object.turns, steps) });
  }
  if (live !== 0) result.effects.push({ type: 'turn', id: drag.id, from: before + live, to: object.turns });
  return result;
}
