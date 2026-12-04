// The Silent Study: starts the SDK with scene.js and adds the puzzle chain.
// Winding the music box opens the desk drawer, which shows the brass key.
// The door accepting the key opens it, and that wins. The timer addon ends
// the game with a timeout, and the ghost is the watcher addon, both set in scene.js.
// This file also plays the sounds that scene.js lists, at the right moments, and does the
// haunting: the candle dims and the heartbeat quickens as she nears, odd things happen by
// themselves, and when time runs out she catches the player. haunt.js decides what and when.

import { startApp } from '../../sdk/index.js';
import { scene } from './scene.js';
import {
  candleFor, heartbeatFast, breathing, whisperDue, nextDelay, pickEvent, caughtPlan, BEAT_MS, HEARTBEAT_SECONDS,
} from './haunt.js';

/** The line of story on the start screen. */
const STORY = 'The candle was lit before you came, and she has been waiting a long time for it to burn down.';
/** The cut-out photo of the ghost, if the app has one, and how tall she is in it, in metres. */
const GHOST_PHOTO = 'assets/ghost.png';
const GHOST_HEIGHT = 1.7;
/** The music box tune is about 10 seconds long. A new step doesn't restart it before it ends. */
const TUNE_MS = 10_000;
/** How often the time left is checked. */
const WATCH_MS = 250;
/** The phone pulses on each beat: a thump, a pause and a softer thump, in milliseconds. */
const PULSE = Object.freeze({ slow: [30, 190, 20], fast: [30, 110, 20] });

/** What is going on, for the haunting. */
const state = {
  ended: false,
  /** 'off', 'slow' or 'fast': which heartbeat loop plays. */
  beat: 'off',
  beatTimer: null,
  breath: false,
  whispered: false,
  dimmed: false,
  bookFallen: false,
  randomTimer: null,
  photo: false,
};

/** True when the player turned reduce motion on, or their device has it on. */
const reducedMotion = (settings) => settings.reduceMotion === true || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** A full-screen layer for the caught ending, above the room and below the screens. */
function overlay(name) {
  const layer = document.createElement('div');
  layer.className = name;
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  return layer;
}

/**
 * The puzzle rules and the haunting, called once when the app starts.
 * @param {import('../../sdk/index.js').RuleHelpers & { settings: object }} sdk
 */
function rules({ on, open, show, hide, endGame, playSound, stopSound, setLight, settings }) {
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

  // The heartbeat: slow in the last minute, and fast when she is near. The phone pulses to it, unless
  // vibration is off, or reduce motion is on (the SDK's Vibration setting, and reduce motion over it).
  const pulse = () => {
    if (typeof navigator.vibrate !== 'function' || settings.vibration === false || reducedMotion(settings)) return;
    navigator.vibrate(PULSE[state.beat] ?? PULSE.slow);
  };
  function setBeat(mode) {
    if (mode === state.beat) return;
    const was = state.beat;
    state.beat = mode;
    clearInterval(state.beatTimer);
    state.beatTimer = null;
    if (was !== 'off') stopSound(was === 'fast' ? 'heartbeat-fast' : 'heartbeat');
    if (mode === 'slow') playSound('heartbeat');
    if (mode === 'fast') playSound('heartbeat-fast');
    if (mode !== 'off') {
      pulse();
      state.beatTimer = setInterval(pulse, BEAT_MS[mode]);
    }
  }
  state.setBeat = setBeat;

  // As she nears: the candle dims and flickers harder, her breath starts, the heartbeat quickens, and when she is
  // close she whispers, once. She only comes near outside calm mode, and calm mode has none of it anyway.
  on('watcher:distance', ({ metres } = {}) => {
    if (settings.calm || state.ended || typeof metres !== 'number') return;
    const candle = candleFor(metres);
    if (candle) {
      setLight('candle', candle);
      state.dimmed = true;
    } else if (state.dimmed) {
      setLight('candle', {});
      state.dimmed = false;
    }
    const breathNow = breathing(metres, state.breath);
    if (breathNow !== state.breath) {
      state.breath = breathNow;
      if (breathNow) playSound('breath');
      else stopSound('breath');
    }
    if (whisperDue(metres, state.whispered)) {
      state.whispered = true;
      playSound('whisper');
    }
    if (state.beat !== 'off') setBeat(heartbeatFast(metres, state.beat === 'fast') ? 'fast' : 'slow');
  });

  // Odd things, now and then, once she is in the room: the music box plays three notes by itself, or a book falls.
  const schedule = () => {
    if (state.randomTimer !== null || state.ended || settings.calm) return;
    state.randomTimer = setTimeout(() => {
      state.randomTimer = null;
      if (state.ended) return;
      if (pickEvent(Math.random, state.bookFallen) === 'book-fall') {
        state.bookFallen = true;
        show('fallen-book');
        open('fallen-book');
      } else {
        playSound('music-box-notes');
      }
      schedule();
    }, nextDelay(Math.random));
  };
  on('object:opened', 'fallen-book', () => playSound('book-thud'));
  // Her glow is in her corner, so it shows while she stands there and goes when she moves on.
  on('watcher:stage', ({ stage, mode } = {}) => {
    if (mode === 'room' && stage === 1) show('ghost-halo');
    else hide('ghost-halo');
    if (mode === 'room' && stage >= 1) schedule();
  });

  on('game:ended', ({ result } = {}) => {
    state.ended = true;
    clearTimeout(state.randomTimer);
    setBeat('off');
    stopSound('breath');
    if (result === 'timeout') caught();
  });

  /**
   * Time ran out: the candle goes out, the view goes black for a second, her face fills it for a second and a half with a
   * whisper, and then the end screen shows (the scene's endings.delaySeconds). With calm mode or reduce motion: the candle
   * goes out and the view fades slowly to black, with nothing sudden.
   */
  function caught() {
    const calm = settings.calm === true;
    const still = reducedMotion(settings);
    const plan = caughtPlan({ calm, reduceMotion: still });
    // The end screen comes after the face. style.css dresses it from these classes: black, "YOU DIED" in blood red
    // with drips, or, in calm mode, the plain screen with only a gentle line. With reduce motion the drips don't grow.
    document.body.classList.add(calm ? 'study-caught-calm' : 'study-caught');
    if (still) document.body.classList.add('study-caught-still');
    if (calm) softenEnding();
    const dark = overlay('study-dark');
    let face = null;
    const actions = {
      'candle-out': () => {
        hide('candle-flame');
        hide('ghost-halo');
        setLight('candle', { intensity: 0, flicker: false });
      },
      black: () => dark.classList.add('study-dark-on'),
      fade: () => {
        dark.classList.add('study-dark-slow');
        void dark.offsetWidth; // so the fade starts from clear
        dark.classList.add('study-dark-on');
      },
      face: () => {
        face = overlay('study-face');
        if (state.photo) {
          face.classList.add('study-face-photo');
          face.style.setProperty('--study-face-photo', `url("${GHOST_PHOTO}")`);
        }
        void face.offsetWidth;
        face.classList.add('study-face-on');
      },
      whisper: () => playSound('caught-whisper'),
    };
    for (const step of plan.steps) {
      if (step.at === 0) actions[step.do]();
      else setTimeout(actions[step.do], step.at);
    }
    // The face goes when the end screen comes. The black stays behind the screen.
    setTimeout(() => face?.remove(), plan.end);
  }
}

/**
 * Calm mode's ending has no "YOU DIED". The scene's ending is that for everyone, so when the end screen opens, its
 * title becomes "The candle burned out." and the second line goes. The screen keeps the normal font and look.
 */
function softenEnding() {
  const watch = new MutationObserver(() => {
    const screen = document.querySelector('.tv-ui-end');
    if (!screen) return;
    watch.disconnect();
    const title = screen.querySelector('h2');
    if (title) title.textContent = 'The candle burned out.';
    screen.querySelector('h2 ~ p')?.remove();
  });
  watch.observe(document.body, { childList: true, subtree: true });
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
state.photo = scene.addons.watcher.figure !== undefined;

// The caught ending's font (Creepster, in style.css) is small, from this site, and loads now, so it is ready when the
// end screen opens and doesn't show in another font first. If it can't load, the screen uses Georgia.
document.fonts?.load('48px Creepster').catch(() => {});

const app = await startApp({ scene, rules });

// The ghost flickers while the player looks straight at her, and only moves when they don't, so she needs the player's view.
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
  const { timer } = app.addons;
  const watch = setInterval(() => {
    const left = timer?.getRemaining();
    // The timer is a candle: its wax burns down with the time left (see style.css).
    if (typeof left === 'number') {
      document.querySelector('.tv-timer')?.style.setProperty('--study-candle', String(Math.min(1, left / scene.addons.timer.seconds)));
    }
    // The heartbeat starts for the last minute. There's no timer in calm mode, so no heartbeat.
    if (!state.ended && state.beat === 'off' && typeof left === 'number' && left <= HEARTBEAT_SECONDS) state.setBeat('slow');
  }, WATCH_MS);
  app.events.on('game:ended', () => setTimeout(() => clearInterval(watch), 1000));
}
