// The Silent Study: starts the SDK with scene.js and adds the puzzle chain.
// Winding the music box opens the desk drawer, which shows the brass key.
// The door accepting the key opens it, and that wins. The timer addon ends
// the game with a timeout, and the ghost is the watcher addon, both set in scene.js.
// This file also plays the sounds that scene.js lists, at the right moments.

import { startApp } from '../../sdk/index.js';
import { scene } from './scene.js';

/** The ghost counts as close at this distance from the player, in metres. */
const WHISPER_DISTANCE = 1.5;
/** The heartbeat starts when this many seconds are left. */
const HEARTBEAT_SECONDS = 60;
/** The music box tune is about 10 seconds long. A new step doesn't restart it before it ends. */
const TUNE_MS = 10_000;
/** How often the ghost's distance and the time left are checked. */
const WATCH_MS = 250;

/**
 * The puzzle rules, called once when the app starts.
 * @param {import('../../sdk/index.js').RuleHelpers} sdk
 */
function rules({ on, open, show, endGame, playSound, stopSound }) {
  let tuneEnds = 0;
  // The tune plays while the box is wound: a step doesn't restart it while it still plays.
  on('object:turned', 'music-box', () => {
    if (performance.now() < tuneEnds) return;
    tuneEnds = performance.now() + TUNE_MS;
    playSound('music-box');
  });
  // One full turn of the music box (4 steps, back to value 0) opens the drawer, only the first time.
  const stopWinding = on('object:turned', 'music-box', ({ value }) => {
    if (value !== 0) return;
    stopWinding();
    open('desk-drawer');
  });
  on('object:opened', 'desk-drawer', () => {
    playSound('drawer-creak');
    show('brass-key');
  });
  on('object:picked', 'brass-key', () => playSound('key-clink'));
  on('object:accepted', 'study-door', () => {
    playSound('door-unlock');
    open('study-door');
  });
  on('object:opened', 'study-door', () => endGame('win'));
  on('game:ended', () => stopSound('heartbeat'));
}

const app = await startApp({ scene, rules });

// The ghost flickers while the player looks straight at her, so she needs the player's view.
app?.addons.watcher?.setOrientation(app.orientation);

if (app) {
  const { watcher, timer } = app.addons;
  let whispered = false;
  let beating = false;
  let ended = false;
  const watch = setInterval(() => {
    // She whispers once, when she comes close. That can be when time runs out and she glides to
    // the player. The player stands still at the calibration spot.
    if (!whispered && watcher) {
      const [x, , z] = watcher.getPose().position;
      if (Math.hypot(x, z) <= WHISPER_DISTANCE) {
        whispered = true;
        app.space.playSound('whisper');
      }
    }
    // The heartbeat loops for the last minute. There's no timer in calm mode, so no heartbeat.
    const left = timer?.getRemaining();
    if (!ended && !beating && typeof left === 'number' && left <= HEARTBEAT_SECONDS) {
      beating = true;
      app.space.playSound('heartbeat');
    }
  }, WATCH_MS);
  // After the game ends, keep watching a few seconds more, for the whisper during the ghost's approach.
  app.events.on('game:ended', () => {
    ended = true;
    setTimeout(() => clearInterval(watch), 6000);
  });
}
