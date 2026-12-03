// The ability state machine. Gestures, holds, use progress and the app's
// actions go in. Events to emit and effects for the browser code to show
// come out. Pure: frame times come in as parameters.

/** @typedef {import('./scene-format.js').SceneEntry} SceneEntry */
/** @typedef {import('./scene-format.js').SceneObject} SceneObject */

/** A hold ends when the reported pinch falls below HOLD_PINCH_OFF after rising above HOLD_PINCH_ON. */
export const HOLD_PINCH_ON = 0.6;
export const HOLD_PINCH_OFF = 0.4;
/** Sweeping means the wrist turned by at least SWEEP_STEP radians within the last SWEEP_WINDOW_MS. */
export const SWEEP_STEP = 0.05;
export const SWEEP_WINDOW_MS = 400;
/** object:used goes out at most once per USE_EVENT_MS, so at most 10 times a second. */
export const USE_EVENT_MS = 100;
/** A longer frame counts as this long, so a tab switch can't complete a use. */
export const MAX_FRAME_MS = 100;

/**
 * @typedef {object} ObjectState
 * @property {boolean} visible
 * @property {boolean} open
 * @property {boolean} locked
 * @property {number} turns  Steps turned so far. The turn value is turns % steps.
 * @property {string | undefined} text  The clue's current text.
 * @property {number} progress  Use progress, 0 to 1.
 * @property {boolean} done  True once the use is complete.
 * @property {string[]} accepted  The objects this one has accepted.
 * @property {boolean} pulled  True once the player has pulled it.
 */

/**
 * @typedef {object} AbilityState
 * @property {string} sceneId
 * @property {Map<string, SceneObject>} defs  The scene.js objects, by id.
 * @property {Map<string, ObjectState>} objects
 * @property {string | null} held  The object the player holds.
 * @property {{ pinchSeen: boolean } | null} hold  The hold in progress: from hand:held until it ends.
 * @property {import('./manipulation.js').Drag | null} drag  The twist or pull in progress, which manipulation.js runs.
 * @property {boolean} ended  True after game:ended. Gestures do nothing then.
 * @property {{ last: number | null, sweepRef: number | null, sweepAt: number, lastEmit: number }} timing
 */

/**
 * @typedef {object} Effect  Something the browser code shows.
 * @property {'pick' | 'return' | 'consume' | 'open' | 'turn' | 'show' | 'hide' | 'twist' | 'pulling' | 'pull' | 'unpull'} type
 *   pick: move to the held view. return: back to its place. consume: used up, hidden.
 *   twist: follow the wrist live, at `turns`. pulling: follow the hand live, at `progress`.
 *   pull: pulled all the way. unpull: spring back from `from`.
 * @property {string} id
 * @property {number} [from]  For turn: steps turned before, which can be a fraction after a live twist. For open: how open it already is, from 0 to 1, default 0. For unpull: the progress it springs back from.
 * @property {number} [to]  For turn: steps turned after.
 * @property {number} [turns]  For twist: steps turned so far, a fraction while twisting.
 * @property {number} [progress]  For pulling: 0 to 1.
 */

/**
 * @typedef {object} Result
 * @property {{ name: string, detail: object }[]} events  Events to emit, in order.
 * @property {Effect[]} effects  Effects to show, in order.
 */

/**
 * The starting state of a scene's objects.
 * @param {SceneEntry} entry  A valid scene from scene.js.
 * @returns {AbilityState}
 */
export function createAbilityState(entry) {
  const defs = new Map();
  const objects = new Map();
  for (const def of entry.objects ?? []) {
    const abilities = def.abilities ?? {};
    defs.set(def.id, def);
    objects.set(def.id, {
      visible: def.hidden !== true,
      open: false,
      locked: abilities.open?.locked === true,
      turns: 0,
      text: abilities.clue?.text,
      progress: 0,
      done: false,
      accepted: [],
      pulled: false,
    });
  }
  return { sceneId: entry.id, defs, objects, held: null, hold: null, drag: null, ended: false, timing: { last: null, sweepRef: null, sweepAt: -Infinity, lastEmit: -Infinity } };
}

/**
 * An object's abilities, or {} when it has none.
 * @param {AbilityState} state
 * @param {string} id
 */
export const abilitiesOf = (state, id) => state.defs.get(id)?.abilities ?? {};
/** An empty result, for code that builds one. @returns {Result} */
export const newResult = () => ({ events: [], effects: [] });
/** Adds an event to a result. */
export const emit = (result, name, detail) => result.events.push({ name, detail });

/**
 * True when the player can target the object: it's visible, not held, and has
 * an ability that can still act.
 * @param {AbilityState} state
 * @param {string} id
 */
export function isTargetable(state, id) {
  const object = state.objects.get(id);
  if (!object || !object.visible || state.held === id) return false;
  const { pickUp, accept, use, turn, open, clue, pull } = abilitiesOf(state, id);
  if (pickUp || turn || clue) return true;
  if (pull && !object.pulled) return true;
  if (open && !object.open) return true;
  if (accept && accept.accepts.some((item) => !object.accepted.includes(item))) return true;
  return Boolean(use && !object.done);
}

/**
 * The ids of every targetable object, in scene order.
 * @param {AbilityState} state
 * @returns {string[]}
 */
export function targetableIds(state) {
  return [...state.objects.keys()].filter((id) => isTargetable(state, id));
}

function putBack(state, result) {
  if (state.held === null) return;
  result.effects.push({ type: 'return', id: state.held });
  state.held = null;
}

function pick(state, id, result) {
  putBack(state, result);
  state.held = id;
  result.effects.push({ type: 'pick', id });
  emit(result, 'object:picked', { id });
}

function openObject(state, id, result) {
  const object = state.objects.get(id);
  object.open = true;
  object.locked = false;
  // An object that opens needs no pulling any more.
  if (abilitiesOf(state, id).pull) object.pulled = true;
  result.effects.push({ type: 'open', id });
  emit(result, 'object:opened', { id });
}

function turnObject(state, id, result) {
  const { steps } = abilitiesOf(state, id).turn;
  const object = state.objects.get(id);
  object.turns += 1;
  result.effects.push({ type: 'turn', id, from: object.turns - 1, to: object.turns });
  // A twist the other way can leave the count below 0, so the value wraps upward.
  emit(result, 'object:turned', { id, value: ((object.turns % steps) + steps) % steps });
}

/** The tap order for a target: open while closed, then turn, then clue. */
function tap(state, id, result) {
  const { open, turn, clue, pull } = abilitiesOf(state, id);
  const object = state.objects.get(id);
  if (open && !object.open) {
    if (object.locked) emit(result, 'hint:shown', { id, text: open.hint, kind: 'locked' });
    else if (pull && !object.pulled) emit(result, 'hint:shown', { id, text: pull.hint, kind: 'pull' });
    else openObject(state, id, result);
  } else if (pull && !object.pulled) {
    emit(result, 'hint:shown', { id, text: pull.hint, kind: 'pull' });
  } else if (turn) {
    turnObject(state, id, result);
  } else if (clue) {
    emit(result, 'hint:shown', { id, text: object.text, kind: 'clue' });
  }
}

/**
 * The held object meets a target that has accept or use.
 * @returns {'accepted' | 'rejected' | 'uses' | null}  null when there's nothing to offer.
 */
function offer(state, id, gesture, result) {
  const item = state.held;
  const { accept, use } = abilitiesOf(state, id);
  if (item === null || (!accept && !use)) return null;
  if (accept && accept.accepts.includes(item)) {
    const object = state.objects.get(id);
    if (!object.accepted.includes(item)) object.accepted.push(item);
    const held = state.objects.get(item);
    held.visible = false;
    state.held = null;
    result.effects.push({ type: 'consume', id: item });
    emit(result, 'object:accepted', { id, item });
    return 'accepted';
  }
  if (use && use.items.includes(item)) return 'uses';
  const hint = (gesture === 'held' && use) || !accept ? use.wrongHint : accept.hint;
  emit(result, 'object:rejected', { id, item, hint });
  emit(result, 'hint:shown', { id, text: hint, kind: 'rejected' });
  return 'rejected';
}

/**
 * Handles one gesture on the current target.
 * @param {AbilityState} state
 * @param {'tapped' | 'held' | 'used' | 'released' | 'lost' | 'lifted'} gesture
 *   A hand:* event without its prefix, or 'lifted' when a pressed pointer is lifted.
 * @param {string | null} targetId  The current target. Anything that isn't targetable counts as no target.
 * @returns {Result}
 */
export function handleGesture(state, gesture, targetId) {
  const result = newResult();
  if (state.ended) return result;
  const target = targetId !== null && isTargetable(state, targetId) ? targetId : null;
  switch (gesture) {
    case 'lost':
    case 'lifted':
      state.hold = null;
      break;
    case 'released': {
      state.hold = null;
      const item = state.held;
      if (item === null) break;
      if (target !== null) offer(state, target, gesture, result);
      if (state.held === item) putBack(state, result);
      break;
    }
    case 'tapped': {
      state.hold = null;
      if (target === null) break;
      const outcome = offer(state, target, gesture, result);
      if (outcome === null || outcome === 'uses') tap(state, target, result);
      break;
    }
    case 'held': {
      state.hold = { pinchSeen: false };
      if (target === null) break;
      const { pickUp, accept, use } = abilitiesOf(state, target);
      const listed = state.held !== null && Boolean(accept?.accepts.includes(state.held) || use?.items.includes(state.held));
      if (pickUp && !listed) {
        pick(state, target, result);
        break;
      }
      if (offer(state, target, gesture, result) === null) tap(state, target, result);
      break;
    }
    case 'used': {
      if (target === null) break;
      if (offer(state, target, gesture, result) !== null) break;
      if (abilitiesOf(state, target).turn) turnObject(state, target, result);
      else tap(state, target, result);
      break;
    }
    default:
      throw new Error(`Unknown gesture "${gesture}". Gestures are tapped, held, used, released, lost and lifted.`);
  }
  return result;
}

/**
 * Grows use progress while a hold is in progress, and ends a hold when the
 * pinch relaxes. Call it once per frame, before or after gestures.
 * @param {AbilityState} state
 * @param {object} input
 * @param {number} input.now  The frame time in milliseconds.
 * @param {string | null} input.targetId  The current target.
 * @param {{ visible: boolean, pinch: number, wristTurn: number } | null} [input.hand]  hand.getState(), or null without a hand component.
 * @returns {Result}
 */
export function updateUse(state, { now, targetId, hand = null }) {
  const result = newResult();
  const timing = state.timing;
  const dt = timing.last === null ? 0 : Math.min(Math.max(now - timing.last, 0), MAX_FRAME_MS);
  timing.last = now;

  if (state.hold && hand && Number.isFinite(hand.pinch)) {
    if (hand.pinch >= HOLD_PINCH_ON) state.hold.pinchSeen = true;
    else if (state.hold.pinchSeen && hand.pinch < HOLD_PINCH_OFF) state.hold = null;
  }

  const seen = Boolean(hand && hand.visible && Number.isFinite(hand.wristTurn));
  if (!seen) {
    timing.sweepRef = null;
  } else if (timing.sweepRef === null) {
    timing.sweepRef = hand.wristTurn;
  } else if (Math.abs(hand.wristTurn - timing.sweepRef) >= SWEEP_STEP) {
    timing.sweepRef = hand.wristTurn;
    timing.sweepAt = now;
  }

  if (state.ended || !state.hold || state.held === null || targetId === null || dt === 0) return result;
  const use = abilitiesOf(state, targetId).use;
  const object = state.objects.get(targetId);
  if (!use || !object.visible || object.done || !use.items.includes(state.held)) return result;
  if (use.sweep && seen && now - timing.sweepAt > SWEEP_WINDOW_MS) return result;

  const item = state.held;
  object.progress = Math.min(1, object.progress + dt / (use.seconds * 1000));
  const due = now - timing.lastEmit >= USE_EVENT_MS;
  if (object.progress >= 1) {
    object.done = true;
    if (due) emit(result, 'object:used', { id: targetId, item, progress: 1 });
    emit(result, 'object:completed', { id: targetId, item });
    timing.lastEmit = now;
  } else if (due) {
    emit(result, 'object:used', { id: targetId, item, progress: object.progress });
    timing.lastEmit = now;
  }
  return result;
}

const describeIds = (state) => {
  const ids = [...state.objects.keys()];
  return ids.length > 0 ? `Objects in it: ${ids.join(', ')}.` : 'It has no objects.';
};

/**
 * Applies an action from the app (main.js). Actions work after the game has ended.
 * @param {AbilityState} state
 * @param {'show' | 'hide' | 'open' | 'setText'} action
 * @param {string} id
 * @param {string} [text]  For setText.
 * @returns {Result}
 */
export function applyAction(state, action, id, text) {
  const result = newResult();
  const object = state.objects.get(id);
  if (!object) {
    throw new Error(`${action}(${JSON.stringify(id)}): there's no object ${JSON.stringify(id)} in scene "${state.sceneId}". ${describeIds(state)}`);
  }
  const abilities = abilitiesOf(state, id);
  switch (action) {
    case 'show':
      if (!object.visible) {
        object.visible = true;
        result.effects.push({ type: 'show', id });
      }
      break;
    case 'hide':
      if (state.held === id) putBack(state, result);
      if (object.visible) {
        object.visible = false;
        result.effects.push({ type: 'hide', id });
      }
      break;
    case 'open':
      if (!abilities.open) {
        throw new Error(`open("${id}"): object "${id}" in scene "${state.sceneId}" can't be opened. Add abilities: { open: {} } to it in scene.js.`);
      }
      if (!object.open) openObject(state, id, result);
      break;
    case 'setText':
      if (!abilities.clue) {
        throw new Error(`setText("${id}", text): object "${id}" in scene "${state.sceneId}" has no clue. Add abilities: { clue: { text: '...' } } to it in scene.js.`);
      }
      if (typeof text !== 'string' || text.trim() === '') {
        throw new Error(`setText("${id}", text): text must be some text, such as 'The code is 4 1 7'. Got ${JSON.stringify(text) ?? 'nothing'}.`);
      }
      object.text = text;
      break;
    default:
      throw new Error(`Unknown action "${action}". Actions are show, hide, open and setText.`);
  }
  return result;
}

/**
 * Ends the game from the app, once.
 * @param {AbilityState} state
 * @param {'win' | 'lose'} outcome
 * @returns {Result}  game:ended, or nothing when the game had already ended.
 */
export function endGame(state, outcome) {
  if (outcome !== 'win' && outcome !== 'lose') {
    throw new Error(`endGame(result): result must be 'win' or 'lose'. Got ${JSON.stringify(outcome) ?? 'nothing'}.`);
  }
  const result = newResult();
  if (state.ended) return result;
  markEnded(state);
  emit(result, 'game:ended', { result: outcome });
  return result;
}

/**
 * Records that the game ended, such as on game:ended from the timer.
 * @param {AbilityState} state
 */
export function markEnded(state) {
  state.ended = true;
  state.hold = null;
  state.drag = null;
}
