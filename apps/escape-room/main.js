// The Silent Study: starts the SDK with scene.js and adds the puzzle chain.
// Winding the music box opens the desk drawer, which shows the brass key.
// The door accepting the key opens it, and that wins. The timer addon ends
// the game with a timeout, and the ghost is the watcher addon, both set in scene.js.
// This file also plays the sounds that scene.js lists, at the right moments.

import { startApp } from '../../sdk/index.js';
import { scene } from './scene.js';

/** The line of story on the start screen. */
const STORY = 'The candle was lit before you came, and she has been waiting a long time for it to burn down.';
/** The cut-out photo of the ghost, if the app has one, and how tall she is in it, in metres. */
const GHOST_PHOTO = 'assets/ghost.png';
const GHOST_HEIGHT = 1.65;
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
function rules({ on, open, show, hide, endGame, playSound, stopSound, settings }) {
  // When time runs out she leaves her corner to glide to the player, and her glow stays behind, so it goes.
  // In calm mode she stays in her corner, and so does the glow.
  on('game:ended', ({ result } = {}) => {
    if (result === 'timeout' && !settings.calm) hide('ghost-halo');
  });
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

/** True when the app has a file at `path` that is an image. */
async function hasImage(path) {
  try {
    const response = await fetch(path, { method: 'HEAD', cache: 'no-store' });
    return response.ok && (response.headers.get('content-type') ?? '').startsWith('image/');
  } catch {
    return false;
  }
}

// The photo ghost is used only when assets/ghost.png is there. Until then, the shape ghost in scene.js stays.
// scene.js is plain data and can't look for a file, so this is checked here, before the SDK starts.
if (await hasImage(GHOST_PHOTO)) scene.addons.watcher.figure = { image: GHOST_PHOTO, height: GHOST_HEIGHT };

const app = await startApp({ scene, rules });

// The ghost flickers while the player looks straight at her, so she needs the player's view.
app?.addons.watcher?.setOrientation(app.orientation);

/** Adds the line of story under the start screen's title. The screen has no field for one. */
function addStory(dialog) {
  const title = dialog.querySelector('h2');
  if (!title || dialog.querySelector('.study-story')) return;
  const story = document.createElement('p');
  story.className = 'study-story';
  story.id = 'study-story';
  story.textContent = STORY;
  title.after(story);
  // Screen readers read the story with the rest of the screen's description.
  dialog.setAttribute('aria-describedby', `study-story ${dialog.getAttribute('aria-describedby') ?? ''}`.trim());
}

if (app) {
  const existing = document.querySelector('.tv-ui-start');
  if (existing) {
    addStory(existing);
  } else {
    const waiting = new MutationObserver(() => {
      const start = document.querySelector('.tv-ui-start');
      if (!start) return;
      waiting.disconnect();
      addStory(start);
    });
    waiting.observe(document.body, { childList: true, subtree: true });
  }
}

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
    // The timer is a candle: its wax burns down with the time left (see style.css).
    if (typeof left === 'number') {
      document.querySelector('.tv-timer')?.style.setProperty('--study-candle', String(Math.min(1, left / scene.addons.timer.seconds)));
    }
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
