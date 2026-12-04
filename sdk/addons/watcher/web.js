// The watcher addon in the browser: puts the figure in the scene through the
// space's addActor, turns it toward the player and, when time runs out,
// brings it to the player. It plays no sound and draws nothing itself.

import {
  checkWatcherSettings, createWatcher, watcherFrame, watcherEvent, glowShells, figureHeight, FIGURE_TINT, FIGURE_ALPHA_TEST,
} from './core.js';

/**
 * A figure in the scene, from sdk.space.addActor(look).
 * @typedef {object} Actor
 * @property {(pose: { position: [number, number, number], yaw: number, opacity: number }) => void} setPose
 *   yaw in radians about +y, where 0 faces +z. opacity from 0 to 1.
 * @property {() => void} remove
 */

/**
 * @typedef {object} Watcher
 * @property {() => void} stop  Removes the figure, its listeners and its frame loop.
 * @property {() => { position: [number, number, number], yaw: number, opacity: number }} getPose  Where she is, without the bob, and her fade without the opacity setting or the flicker.
 * @property {(source: { getRotation: () => { x: number, y: number, z: number, w: number } } | null) => void} setOrientation
 *   Tells her where the player looks, for `flickerWhenSeen`. It's the SDK's orientation, whose getRotation() has −Z forward and +Y up.
 *   Used when `sdk.orientation` isn't passed to start().
 */

/**
 * Asks the space for the figure: the photo when there is one, else the model, else the parts with their halo.
 * If the space can't show a photo, and there are parts to fall back on, the watcher uses them and says so in
 * the console. `config.figure` is then cleared, so the watcher stops turning the figure like a photo.
 * @param {(look: object) => object | Promise<object>} addActor
 * @param {import('./core.js').CheckedSettings} config  Changed when the photo can't be shown.
 */
async function makeActor(addActor, config, extra = {}) {
  if (config.figure) {
    try {
      return await addActor({
        image: config.figure.image,
        height: config.figure.height,
        tint: FIGURE_TINT,
        unlit: true,
        alphaTest: FIGURE_ALPHA_TEST,
        billboard: true,
        ...extra,
      });
    } catch (error) {
      if (!config.parts) throw error;
      console.warn(`Watcher addon: couldn't show the photo figure "${config.figure.image}" (${error instanceof Error ? error.message : error}). Showing the shapes in addons.watcher.parts instead.`);
      config.figure = null;
    }
  }
  if (config.model) return addActor({ model: config.model, ...extra });
  // The halo goes first, so the figure is drawn over it.
  const halo = config.glow ? glowShells(config.glow, figureHeight(config)) : [];
  return addActor({ parts: [...halo, ...config.parts], ...extra });
}

/**
 * Starts the watcher addon.
 * @param {{
 *   events: { on: (name: string, fn: (detail: any) => void) => () => void, emit: (name: string, detail?: object) => void },
 *   space: { addActor: (look: { parts?: object[], model?: string }) => Actor | Promise<Actor> },
 *   movement?: { getPosition: () => { x: number, z: number } },
 *   settings?: { calm?: boolean, reduceMotion?: boolean },
 *   orientation?: { getRotation: () => { x: number, y: number, z: number, w: number } },
 *   scene?: { addons?: { timer?: { seconds?: number } } },
 * }} sdk  The SDK's public API. `orientation` is optional: `flickerWhenSeen`, `moveWhenUnseen` and the stages use it. `scene` is where the stages read the timer's seconds from.
 * @param {import('./core.js').WatcherSettings} settings  The watcher's settings from scene.js.
 * @returns {Promise<Watcher>}
 */
export async function start(sdk, settings) {
  const config = checkWatcherSettings(settings);
  const events = sdk?.events;
  if (!events || typeof events.on !== 'function' || typeof events.emit !== 'function') {
    throw new TypeError('Watcher addon: start(sdk, settings) needs sdk.events, the events bus. sdk/index.js passes the SDK\'s public API as sdk.');
  }
  if (typeof sdk.space?.addActor !== 'function') {
    throw new TypeError('Watcher addon: start(sdk, settings) needs sdk.space.addActor(look), which puts the figure in the scene. It comes from the space component; see .kiro/specs/watcher/integration-notes.md.');
  }
  const reduceMotion = sdk.settings?.reduceMotion ?? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  // The stages count down from the timer addon's seconds, in her own count, which the same events start and stop.
  const state = createWatcher(config, { calm: sdk.settings?.calm === true, reduceMotion, totalSeconds: sdk.scene?.addons?.timer?.seconds });
  // Her id is 'watcher', so a sound with `at: 'watcher'` comes from her, wherever she is.
  const actor = await makeActor(sdk.space.addActor, config, { id: 'watcher' });
  if (typeof actor?.setPose !== 'function' || typeof actor.remove !== 'function') {
    throw new TypeError('Watcher addon: sdk.space.addActor(look) must return { setPose(pose), remove() }.');
  }

  // Her reflection is a second figure, with the same look, drawn over the scene (see core's reflectionOf).
  // It follows the first, so if the first fell back on the shapes, so does this.
  let reflection = null;
  if (config.mirror) {
    try {
      reflection = await makeActor(sdk.space.addActor, config, { overlay: true });
    } catch (error) {
      actor.remove();
      throw error;
    }
  }

  const player = () => {
    const position = sdk.movement?.getPosition?.();
    return position && Number.isFinite(position.x) && Number.isFinite(position.z) ? position : null;
  };
  const tell = ({ approached }) => {
    if (approached) events.emit('watcher:approached', approached);
  };
  const show = (pose) => {
    actor.setPose({ position: pose.position, yaw: pose.yaw, opacity: pose.opacity, tilt: pose.tilt ?? 0 });
    if (reflection && pose.reflection) {
      reflection.setPose({ position: pose.reflection.position, yaw: pose.reflection.yaw, opacity: pose.reflection.opacity, tilt: pose.tilt ?? 0 });
    }
  };

  let view = sdk.orientation ?? null;
  /** Where the player looks, as a quaternion, or null when there's no view. It drives the flicker and moveWhenUnseen. */
  const rotation = () => (typeof view?.getRotation === 'function' ? view.getRotation() : null);

  /** The stage and place she was last at, so a change is told once. Without stages she is in the room from the start. */
  let shownStage = { stage: -1, mode: config.stages ? 'hidden' : 'room' };
  let frameId = 0;
  let running = true;
  const frame = (now) => {
    if (!running) return;
    const pose = watcherFrame(state, { now, player: player(), rotation: rotation() });
    show(pose);
    tell(pose);
    if (pose.distance !== null) events.emit('watcher:distance', { metres: pose.distance });
    // Where she is changed: a new stage, or she came into the room or left it.
    if (pose.stage !== shownStage.stage || pose.mode !== shownStage.mode) {
      shownStage = { stage: pose.stage, mode: pose.mode };
      events.emit('watcher:stage', { ...shownStage });
    }
    frameId = requestAnimationFrame(frame);
  };

  const removers = [
    events.on('calibration:completed', () => tell(watcherEvent(state, 'calibrated', { now: performance.now() }))),
    events.on('game:ended', (detail) => tell(watcherEvent(state, 'game:ended', { ...detail, now: performance.now() }))),
    events.on('scene:loaded', () => tell(watcherEvent(state, 'scene:loaded', { now: performance.now() }))),
    events.on('ui:setting-changed', ({ name, value } = {}) => {
      if (name === 'calm' || name === 'reduceMotion') tell(watcherEvent(state, name, value));
    }),
  ];
  show({ ...state, opacity: state.opacity * config.opacity });
  frameId = requestAnimationFrame(frame);

  return {
    stop() {
      running = false;
      cancelAnimationFrame(frameId);
      for (const remove of removers.splice(0)) remove?.();
      actor.remove();
      reflection?.remove();
    },
    getPose: () => ({ position: [...state.position], yaw: state.yaw, opacity: state.opacity }),
    setOrientation(source) {
      view = source;
    },
  };
}
