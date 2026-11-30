// Rule helpers for an app's main.js, such as
// on('object:accepted', 'lock', () => open('door')). The actions themselves
// come from the space component, through options.actions. Pure: no browser APIs.

import { describeValue } from './describe.js';

/** The actions an app can call, in the order the docs list them. */
export const ACTION_NAMES = ['show', 'hide', 'open', 'setText', 'endGame'];

/** The results an app can end the game with. The timer ends it with 'timeout'. */
export const GAME_RESULTS = ['win', 'lose'];

/**
 * @typedef {object} Actions  What each action does, provided by the space component.
 * @property {(id: string) => void} [show]  Shows an object.
 * @property {(id: string) => void} [hide]  Hides an object.
 * @property {(id: string) => void} [open]  Opens an object, such as a door.
 * @property {(id: string, text: string) => void} [setText]  Changes an object's text.
 * @property {(result: 'win' | 'lose') => void} [endGame]  Ends the game.
 */

/**
 * @typedef {object} Rules
 * @property {(name: string, idOrAction: string | ((detail: object) => void), action?: (detail: object) => void) => () => void} on
 *   Runs the action for each `name` event, only for the object with that id
 *   when an id is given. Returns a function that removes the rule.
 * @property {(id: string) => void} show
 * @property {(id: string) => void} hide
 * @property {(id: string) => void} open
 * @property {(id: string, text: string) => void} setText
 * @property {(result: 'win' | 'lose') => void} endGame
 *   Ends the game, once per scene: calls after the game ended are ignored
 *   until the next scene:loaded.
 * @property {() => void} stop  Removes every rule and listener these helpers added.
 */

function checkId(action, id) {
  if (typeof id !== 'string' || id === '') {
    throw new TypeError(`${action}(id): id is ${describeValue(id)}. Pass the id of an object in scene.js, such as "door".`);
  }
}

/**
 * Creates the rule helpers an app's main.js uses.
 * @param {{ events: import('./bus.js').Events, actions: Actions }} options
 * @returns {Rules}
 */
export function createRules({ events, actions } = /** @type {any} */ ({})) {
  if (!events || typeof events.on !== 'function') {
    throw new TypeError(`createRules({ events, actions }): events is ${describeValue(events)}, not an events bus. Pass the bus that createEvents() returns.`);
  }
  if (!actions || typeof actions !== 'object') {
    throw new TypeError(`createRules({ events, actions }): actions is ${describeValue(actions)}, not an object. Pass an object with the actions: ${ACTION_NAMES.join(', ')}.`);
  }

  const removers = new Set();
  let ended = false;

  /** Keeps a remover so stop() can call it, and returns one that also forgets it. */
  function track(remove) {
    const forget = () => {
      removers.delete(forget);
      remove();
    };
    removers.add(forget);
    return forget;
  }

  track(events.on('game:ended', () => {
    ended = true;
  }));
  track(events.on('scene:loaded', () => {
    ended = false;
  }));

  function on(name, idOrAction, action) {
    if (typeof idOrAction === 'function' && action === undefined) {
      return track(events.on(name, idOrAction));
    }
    if (typeof idOrAction !== 'string' || idOrAction === '') {
      throw new TypeError(`on("${name}", id, action): id is ${describeValue(idOrAction)}. Pass the id of an object in scene.js, such as "lock", or leave it out to hear every "${name}" event.`);
    }
    if (typeof action !== 'function') {
      throw new TypeError(`on("${name}", "${idOrAction}", action): action is ${describeValue(action)}, not a function. Pass the function to run, such as () => open('door').`);
    }
    const id = idOrAction;
    return track(events.on(name, (detail) => {
      if (detail.id === id) action(detail);
    }));
  }

  function call(name, args) {
    const fn = actions[name];
    if (typeof fn !== 'function') {
      throw new TypeError(`${name}(): there's no ${name} action. Add ${name} to options.actions in createRules({ events, actions }).`);
    }
    fn(...args);
  }

  return {
    on,
    show(id) {
      checkId('show', id);
      call('show', [id]);
    },
    hide(id) {
      checkId('hide', id);
      call('hide', [id]);
    },
    open(id) {
      checkId('open', id);
      call('open', [id]);
    },
    setText(id, text) {
      checkId('setText', id);
      if (typeof text !== 'string') {
        throw new TypeError(`setText("${id}", text): text is ${describeValue(text)}, not a string. Pass the text to show.`);
      }
      call('setText', [id, text]);
    },
    endGame(result) {
      if (!GAME_RESULTS.includes(result)) {
        throw new TypeError(`endGame(result): result is ${describeValue(result)}. Use "win" or "lose".`);
      }
      if (ended) return;
      call('endGame', [result]);
      ended = true;
    },
    stop() {
      for (const remove of [...removers]) remove();
    },
  };
}
