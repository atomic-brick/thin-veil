// The watcher addon in the browser: puts the figure in the scene through the
// space's addActor, turns it toward the player and, when time runs out,
// brings it to the player. It plays no sound and draws nothing itself.

import { checkWatcherSettings, createWatcher, watcherFrame, watcherEvent } from './core.js';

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
 * @property {() => { position: [number, number, number], yaw: number, opacity: number }} getPose
 */

/**
 * Starts the watcher addon.
 * @param {{
 *   events: { on: (name: string, fn: (detail: any) => void) => () => void, emit: (name: string, detail?: object) => void },
 *   space: { addActor: (look: { parts?: object[], model?: string }) => Actor | Promise<Actor> },
 *   movement?: { getPosition: () => { x: number, z: number } },
 *   settings?: { calm?: boolean, reduceMotion?: boolean },
 * }} sdk  The SDK's public API.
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
  const state = createWatcher(config, { calm: sdk.settings?.calm === true, reduceMotion });
  const actor = await sdk.space.addActor(config.model ? { model: config.model } : { parts: config.parts });
  if (typeof actor?.setPose !== 'function' || typeof actor.remove !== 'function') {
    throw new TypeError('Watcher addon: sdk.space.addActor(look) must return { setPose(pose), remove() }.');
  }

  const player = () => {
    const position = sdk.movement?.getPosition?.();
    return position && Number.isFinite(position.x) && Number.isFinite(position.z) ? position : null;
  };
  const tell = ({ approached }) => {
    if (approached) events.emit('watcher:approached', approached);
  };
  const show = (pose) => actor.setPose({ position: pose.position, yaw: pose.yaw, opacity: pose.opacity });

  let frameId = 0;
  let running = true;
  const frame = (now) => {
    if (!running) return;
    const pose = watcherFrame(state, { now, player: player() });
    show(pose);
    tell(pose);
    frameId = requestAnimationFrame(frame);
  };

  const removers = [
    events.on('game:ended', (detail) => tell(watcherEvent(state, 'game:ended', detail))),
    events.on('scene:loaded', () => tell(watcherEvent(state, 'scene:loaded'))),
    events.on('ui:setting-changed', ({ name, value } = {}) => {
      if (name === 'calm' || name === 'reduceMotion') tell(watcherEvent(state, name, value));
    }),
  ];
  show(state);
  frameId = requestAnimationFrame(frame);

  return {
    stop() {
      running = false;
      cancelAnimationFrame(frameId);
      for (const remove of removers.splice(0)) remove?.();
      actor.remove();
    },
    getPose: () => ({ position: [...state.position], yaw: state.yaw, opacity: state.opacity }),
  };
}
