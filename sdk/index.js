// ThinVeil: the only file apps import. startApp() joins the SDK's components
// into one experience: the start screen, motion permission, calibration, the
// space, play, and the end screen with the session report.
//
//   import { startApp, on, open } from '../../sdk/index.js';
//   import { scene } from './scene.js';
//
//   on('object:accepted', 'lock', () => open('door'));
//   startApp({ scene });
//
// Browser code. Each component does its own work. This file only creates
// them, passes each one what it needs, and runs the flow.

import { createEvents, createRules, createSessionReport } from './events/index.js';
import { createUi, loadSettings, endingFor, optionalSettingsOf, settingsKey } from './ui/index.js';
import { createOrientation } from './orientation/index.js';
import { createCalibration } from './calibration/index.js';
import { createMovement } from './steps/index.js';
import { createSpace, validateScene, formatProblems, walkingArea } from './space/index.js';
import { checkWatcherSettings } from './addons/watcher/core.js';

/**
 * The addons that exist, each loaded only when scene.js switches it on. A
 * literal import() per addon lets the imports check follow it.
 */
const ADDONS = {
  timer: () => import('./addons/timer/index.js'),
  watcher: () => import('./addons/watcher/index.js'),
};

/** A press shorter than this is a tap, and one kept this long is a hold, in milliseconds. */
const HOLD_MS = 400;

/** A press that moves this far, in CSS pixels, is a drag to look, not a tap or a hold. */
const DRAG_PX = 8;

/**
 * The helpers a rules function gets, and that sdk/index.js exports.
 * @typedef {object} RuleHelpers
 * @property {(name: string, idOrAction: string | ((detail: object) => void), action?: (detail: object) => void) => () => void} on
 * @property {(id: string) => void} show
 * @property {(id: string) => void} hide
 * @property {(id: string) => void} open
 * @property {(id: string, text: string) => void} setText
 * @property {(result: 'win' | 'lose') => void} endGame
 * @property {(id: string) => void} playSound
 * @property {(id: string) => void} stopSound
 */

/**
 * @typedef {object} AppOptions
 * @property {import('./space/core/scene-format.js').SceneFile} scene  What the app's scene.js exports as `scene`.
 * @property {(helpers: RuleHelpers & { events: object, settings: object }) => void} [rules]
 *   The app's rules, called once when the app starts, such as
 *   ({ on, open }) => on('object:accepted', 'lock', () => open('door')).
 * @property {HTMLElement} [container]  Where the space goes. Default document.body, where it fills the window.
 */

/**
 * The running app. Apps rarely need it. The test page uses it to check the flow.
 * @typedef {object} App
 * @property {object} events  The events bus.
 * @property {object} settings  The player's settings, changed in place by the ui.
 * @property {object} ui
 * @property {object} report  The session report.
 * @property {object} orientation
 * @property {object} calibration
 * @property {object | null} movement  Null unless scene.walking is true.
 * @property {object} space
 * @property {object} hand  Today the touch and mouse fallback. Later the hand component.
 * @property {Record<string, object>} addons  Each started addon, by name.
 * @property {() => void} stop  Stops everything and removes the space.
 */

/** The running app, for the rule helpers. */
let active = null;

/** Rules added with on() before startApp(), added when the app starts. */
const pending = [];

/**
 * Runs an action for each `name` event, only for the object with that id
 * when an id is given, such as on('object:accepted', 'lock', () => open('door')).
 * It can be called before startApp(): the rule is added when the app starts.
 * @param {string} name  An event, such as 'object:accepted'.
 * @param {string | ((detail: object) => void)} idOrAction  An object's id, or the action for every such event.
 * @param {(detail: object) => void} [action]
 * @returns {() => void}  Removes the rule.
 */
export function on(name, idOrAction, action) {
  if (active) return active.rules.on(name, idOrAction, action);
  const entry = { args: [name, idOrAction, action], remove: null, removed: false };
  pending.push(entry);
  return () => {
    entry.removed = true;
    entry.remove?.();
  };
}

/** An action that goes to the running app's space. */
function action(name) {
  return (...args) => {
    if (!active) {
      throw new Error(`${name}(): the app hasn't started. Call startApp({ scene }) first, and call ${name}() from a rule, such as on('object:accepted', 'lock', () => ${name}(...)).`);
    }
    return active.helpers[name](...args);
  };
}

/** Shows a hidden object. @type {(id: string) => void} */
export const show = action('show');
/** Hides an object. @type {(id: string) => void} */
export const hide = action('hide');
/** Unlocks and opens an object with the open ability. @type {(id: string) => void} */
export const open = action('open');
/** Changes a clue's text. @type {(id: string, text: string) => void} */
export const setText = action('setText');
/** Ends the game with 'win' or 'lose', once per scene. @type {(result: 'win' | 'lose') => void} */
export const endGame = action('endGame');
/** Plays one of the current scene's sounds, with its caption. @type {(id: string) => void} */
export const playSound = action('playSound');
/** Stops a sound. @type {(id: string) => void} */
export const stopSound = action('stopSound');

/**
 * The touch and mouse fallback for hand gestures, on the space: a short
 * press is hand:tapped, and a press kept HOLD_MS is hand:held. A press that
 * moves DRAG_PX is a drag to look, which orientation handles. The space ends
 * a hold by itself when the pointer lifts.
 * @param {{ element: HTMLElement, events: { emit: (name: string, detail?: object) => void } }} options
 */
function createPointerGestures({ element, events }) {
  let press = null;
  let pinch = 0;

  const end = (event) => {
    if (!press || event.pointerId !== press.id) return null;
    const ended = press;
    clearTimeout(ended.timer);
    press = null;
    pinch = 0;
    return ended;
  };
  const onDown = (event) => {
    if (press || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const started = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, moved: false, held: false, timer: 0 };
    started.timer = setTimeout(() => {
      if (press !== started || started.moved) return;
      started.held = true;
      pinch = 1;
      events.emit('hand:held', {});
    }, HOLD_MS);
    press = started;
  };
  const onMove = (event) => {
    if (!press || event.pointerId !== press.id || press.moved) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < DRAG_PX) return;
    press.moved = true;
    clearTimeout(press.timer);
  };
  const onUp = (event) => {
    const ended = end(event);
    if (!ended || ended.moved || ended.held) return;
    // How long the press lasted comes from the events' own times, not from
    // when the page got round to them, so a slow frame can't turn a tap into
    // a hold, or a long press into a tap.
    events.emit(event.timeStamp - ended.at < HOLD_MS ? 'hand:tapped' : 'hand:held', {});
  };
  const onCancel = (event) => {
    end(event);
  };

  element.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  return {
    getState: () => ({ visible: false, pinch, point: { x: 0.5, y: 0.5 }, wristTurn: 0 }),
    stop() {
      if (press) clearTimeout(press.timer);
      press = null;
      element.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    },
  };
}

/** Makes the element the space draws into: it fills the container, or the window. */
function createHost(container) {
  const host = document.createElement('div');
  host.className = 'tv-space';
  const style = host.style;
  if (container === document.body) {
    style.position = 'fixed';
    style.top = '0';
    style.right = '0';
    style.bottom = '0';
    style.left = '0';
  } else {
    style.position = 'relative';
    style.width = '100%';
    style.height = '100%';
  }
  style.overflow = 'hidden';
  container.append(host);
  return host;
}

/** Loads and starts each addon scene.js switches on. */
async function startAddons(scene, sdk) {
  const started = {};
  for (const [name, settings] of Object.entries(scene.addons ?? {})) {
    const load = Object.hasOwn(ADDONS, name) ? ADDONS[name] : null;
    if (!load) {
      throw new Error(`scene.js switches on the "${name}" addon in scene.addons, but it isn't built yet: sdk/addons/${name}/ has no index.js. Remove "${name}" from scene.addons for now. Addons that exist: ${Object.keys(ADDONS).join(', ')}.`);
    }
    const addon = await load();
    try {
      started[name] = await addon.start(sdk, settings);
    } catch (error) {
      throw new Error(`The "${name}" addon couldn't start with the settings in scene.addons.${name}: ${error instanceof Error ? error.message : error}`, { cause: error });
    }
  }
  return started;
}

/**
 * Starts an app: checks scene.js, shows the start screen, and runs the
 * experience from there. Start asks for motion permission when the browser
 * needs it, Calibrate records forward and level and starts the space, and an
 * app with several scenes shows the scenario menu after calibrating. The end
 * screen shows the session report.
 *
 * If the browser can't run ThinVeil, sdk/support.js has already said why,
 * and this resolves to null. If scene.js is invalid, or something fails to
 * start, the error screen says what's wrong and the promise rejects.
 * @param {AppOptions} options
 * @returns {Promise<App | null>}  Resolves once the start screen shows.
 */
export async function startApp(options) {
  const { scene, rules: appRules = null, container = document.body } = options ?? /** @type {any} */ ({});
  if (active) throw new Error('startApp() was called twice. Call it once per page.');
  if (window.ThinVeilSupport?.ok === false) return null;
  if (!(container instanceof HTMLElement)) {
    throw new TypeError('startApp({ scene, container }): container must be an element, such as document.body, or left out.');
  }
  if (appRules !== null && typeof appRules !== 'function') {
    throw new TypeError('startApp({ scene, rules }): rules must be a function, such as ({ on, open }) => on(\'object:accepted\', \'lock\', () => open(\'door\')), or left out.');
  }

  const events = createEvents();

  /** Shows an error that comes before the app's own screens exist, and passes the error on. */
  const failEarly = (error) => {
    createUi({ events, settings: loadSettings() }).showError(error.message);
    return error;
  };

  const problems = validateScene(scene);
  if (problems.length > 0) {
    const error = new Error(formatProblems(problems));
    error.name = 'SceneError';
    Object.assign(error, { problems });
    throw failEarly(error);
  }

  // An addon whose settings have `optional` gets a toggle on the start screen, and its value comes
  // from this app's own settings: the key has the app's folder in it, so two apps don't share them.
  let extraSettings;
  try {
    extraSettings = optionalSettingsOf(scene.addons);
  } catch (error) {
    throw failEarly(error);
  }
  const storageKey = settingsKey(window.location.pathname);
  const settings = loadSettings({ key: storageKey, extra: extraSettings });
  // An app that doesn't offer calm mode has no calm toggle, and calm mode is off, whatever was saved.
  if (scene.calmMode !== true) settings.calm = false;

  const entries = scene.scenes;
  const scenarios = entries.length > 1 ? entries.map(({ id, title }) => ({ id, title })) : [];
  let calibrated = false;
  let spaceStarted = false;
  let sceneShown = false;
  const cleanups = [];
  const listen = (name, fn) => cleanups.push(events.on(name, fn));

  const report = createSessionReport({ events });
  const host = createHost(container);
  const orientation = createOrientation({ events, settings, element: host });
  const calibration = createCalibration({ orientation, events });
  const movement = scene.walking === true
    ? createMovement({
      events,
      getHeading: orientation.getHeading,
      settings,
      bounds: { area: walkingArea(entries[0].room) },
      container,
    })
    : null;

  // ─── Hand input plugs in here ────────────────────────────────────────────
  // Until the hand component is merged, a touch and mouse fallback turns
  // presses on the space into hand:tapped and hand:held. When it arrives,
  // create it here instead, such as
  //   const hand = createHand({ events, settings, ui, element: host });
  // and drop createPointerGestures. The space reads hand.getState() and hears
  // the hand:* events, so nothing else changes.
  const hand = createPointerGestures({ element: host, events });
  // ─────────────────────────────────────────────────────────────────────────

  const space = createSpace({ scene, events, settings, container: host, orientation, movement, hand });
  const rules = createRules({
    events,
    actions: { show: space.show, hide: space.hide, open: space.open, setText: space.setText, endGame: space.endGame },
  });
  const helpers = {
    on: rules.on,
    show: rules.show,
    hide: rules.hide,
    open: rules.open,
    setText: rules.setText,
    endGame: rules.endGame,
    playSound: space.playSound,
    stopSound: space.stopSound,
  };

  let ui = null;

  /** The watcher's approach when time runs out, { seconds }, or null when the app has no watcher or its approach is off. */
  function watcherApproach() {
    if (!scene.addons?.watcher) return null;
    try {
      return checkWatcherSettings(scene.addons.watcher).approach;
    } catch {
      // startAddons reports invalid watcher settings, so there's nothing to wait for.
      return null;
    }
  }

  function showFailure(error) {
    console.error(error);
    ui?.hideLoading();
    ui?.showError(error instanceof Error ? error.message : String(error));
  }

  /** Shows the loading indicator until the scene is in, and the error screen if it fails. */
  function whileLoading(promise) {
    ui.showLoading('Loading the space');
    promise.then(() => ui.hideLoading(), showFailure);
  }

  /** Starts the space with a scene, inside a tap, so its sound can start. */
  function startSpace(id) {
    spaceStarted = true;
    whileLoading(space.start(id));
  }

  /** Runs inside the Start tap. The ui closes the start screen right after, so the next screen opens once it has. */
  function onStart() {
    // iOS shows its motion prompt only for a request made in a tap. Other browsers answer at once.
    orientation.requestPermission();
    queueMicrotask(async () => {
      try {
        await ui.askCalibration();
        if (scenarios.length > 0) ui.showMenu();
      } catch (error) {
        showFailure(error);
      }
    });
  }

  /** Runs inside the Calibrate and Recalibrate taps. */
  function calibrate() {
    // calibrate() asks for permission first, so it must come before anything else in the tap.
    calibration.calibrate().catch(showFailure);
    if (scenarios.length === 0 && !spaceStarted) startSpace();
  }

  /** Runs inside the tap on a scenario in the menu. */
  function onScenario(id) {
    if (!spaceStarted) startSpace(id);
    else whileLoading(space.loadScene(id));
  }

  listen('calibration:completed', () => {
    calibrated = true;
    if (sceneShown) movement?.start();
  });
  listen('scene:loaded', () => {
    sceneShown = true;
    if (!movement) return;
    // Each scene has its own walking area, and the player starts at its centre.
    const area = space.getBounds();
    movement.setBounds(area ? { area } : undefined);
    movement.setPosition({ x: 0, z: 0 });
    if (calibrated) movement.start();
  });
  listen('game:ended', () => movement?.stop());

  ui = createUi({
    events,
    settings,
    report,
    title: scene.title ?? 'ThinVeil',
    contentNotice: scene.notice ?? '',
    offerCalm: scene.calmMode === true,
    extraSettings,
    storageKey,
    scenarios,
    onStart,
    calibrate,
    onScenario,
    // The scene's own endings come before the app's, for the scene the game ended in.
    getEnding: (result) => {
      const ending = endingFor(scene.endings, entries.find((entry) => entry.id === space.getSceneId())?.endings, result);
      const approach = result === 'timeout' && !settings.calm ? watcherApproach() : null;
      // The watcher's reveal comes first: the end screen waits for it, or for a little longer than it takes.
      return approach ? { ...ending, waitFor: { event: 'watcher:approached', timeoutSeconds: approach.seconds + 1 } } : ending;
    },
  });
  listen('sound:played', (detail) => {
    if (typeof detail?.caption === 'string') ui.showCaption(detail.caption);
  });

  let addons = {};
  function stop() {
    for (const remove of cleanups.splice(0)) remove();
    for (const addon of Object.values(addons)) addon?.stop?.();
    hand.stop();
    movement?.stop();
    calibration.stop();
    orientation.stop();
    space.stop();
    rules.stop();
    report.stop();
    ui.stop();
    host.remove();
    if (active === app) active = null;
  }

  const app = { events, settings, ui, report, orientation, calibration, movement, space, hand, addons, stop, rules, helpers };
  active = app;
  try {
    // The report listens before any rule. A rule's action can end the game
    // while an event is still being sent, and the report must hear that
    // event first, or it counts it as coming after the end.
    await report.start();
    for (const entry of pending.splice(0)) {
      if (!entry.removed) entry.remove = rules.on(...entry.args);
    }
    appRules?.({ ...helpers, events, settings });
    await orientation.start();
    await calibration.start();
    // The watcher asks the space for its figure, which the space can add before it starts.
    addons = await startAddons(scene, { events, settings, scene, movement, space: { addActor: space.addActor }, ...helpers });
    app.addons = addons;
    await ui.start();
  } catch (error) {
    showFailure(error);
    throw error;
  }
  return app;
}
