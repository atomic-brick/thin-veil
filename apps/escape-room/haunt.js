// What the haunting does, and when. Plain functions of numbers, with no page and no
// clock, so tests can run them in Node. main.js calls them and does the effects.

/** She is near from this far, and the candle is as dim as it goes from this close, in metres. */
export const NEAR_START = 4;
export const NEAR_FULL = 1.2;

/** The candle at its dimmest, as a share of its own light. */
export const CANDLE_LOWEST = 0.4;

/** The candle's own flicker (scene.js), and how hard it flickers when she is as near as can be. */
export const CANDLE_FLICKER = Object.freeze({ amount: 0.25, speed: 2 });
export const CANDLE_FLICKER_HARDEST = Object.freeze({ amount: 0.4, speed: 3 });

/** The heartbeat speeds up under this distance, and slows again over the other, so it doesn't change back and forth. */
export const FAST_BELOW = 3;
export const SLOW_ABOVE = 3.4;

/** Her breath starts under this distance, and stops over the other. */
export const BREATH_BELOW = 3.5;
export const BREATH_ABOVE = 4.2;

/** She whispers once, when she gets this close. */
export const WHISPER_WITHIN = 1.5;

/** The heartbeat starts when this many seconds are left. */
export const HEARTBEAT_SECONDS = 60;

/** How long the loops take, in milliseconds: the slow heartbeat and the fast one. The phone pulses to them. */
export const BEAT_MS = Object.freeze({ slow: 800, fast: 500 });

/** Something odd happens by itself every so often, this many seconds apart at least and at most. */
export const RANDOM_BETWEEN = Object.freeze([18, 40]);

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/**
 * How near she is, from 0 (4 m or more away) to 1 (1.2 m or less).
 * @param {number} metres
 * @returns {number}
 */
export function nearness(metres) {
  if (!Number.isFinite(metres)) return 0;
  return clamp((NEAR_START - metres) / (NEAR_START - NEAR_FULL), 0, 1);
}

/**
 * What to tell setLight for the candle when she is `metres` away: dimmer, and a harder flicker, as she nears. null when she
 * is far, which means the candle is as scene.js has it.
 * @param {number} metres
 * @returns {{ intensity: number, flicker: { amount: number, speed: number } } | null}
 */
export function candleFor(metres) {
  const near = nearness(metres);
  if (near === 0) return null;
  const mix = (from, to) => from + (to - from) * near;
  return {
    intensity: Math.round(mix(1, CANDLE_LOWEST) * 100) / 100,
    flicker: { amount: Math.round(mix(CANDLE_FLICKER.amount, CANDLE_FLICKER_HARDEST.amount) * 100) / 100, speed: Math.round(mix(CANDLE_FLICKER.speed, CANDLE_FLICKER_HARDEST.speed) * 10) / 10 },
  };
}

/**
 * Whether the heartbeat is the fast one, given that it is or isn't now.
 * @param {number} metres
 * @param {boolean} fast  The heartbeat now.
 * @returns {boolean}
 */
export function heartbeatFast(metres, fast) {
  if (metres < FAST_BELOW) return true;
  if (metres > SLOW_ABOVE) return false;
  return fast;
}

/**
 * Whether her breath is on, given that it is or isn't now.
 * @param {number} metres
 * @param {boolean} on
 * @returns {boolean}
 */
export function breathing(metres, on) {
  if (metres < BREATH_BELOW) return true;
  if (metres > BREATH_ABOVE) return false;
  return on;
}

/**
 * Whether it is time for her whisper: she is close, and she hasn't whispered yet.
 * @param {number} metres
 * @param {boolean} done
 * @returns {boolean}
 */
export const whisperDue = (metres, done) => !done && metres <= WHISPER_WITHIN;

/**
 * How long until the next odd thing, in milliseconds.
 * @param {() => number} random  A number from 0 up to 1.
 * @returns {number}
 */
export function nextDelay(random) {
  const [low, high] = RANDOM_BETWEEN;
  return Math.round((low + (high - low) * random()) * 1000);
}

/**
 * What happens next: the music box plays three notes by itself, or a book falls, which it does once.
 * @param {() => number} random
 * @param {boolean} bookFallen
 * @returns {'music-box-notes' | 'book-fall'}
 */
export function pickEvent(random, bookFallen) {
  if (bookFallen) return 'music-box-notes';
  return random() < 0.5 ? 'music-box-notes' : 'book-fall';
}

/**
 * What happens when time runs out, and when, in milliseconds after the game ends. The end screen comes at `end`.
 * - Normally: the candle goes out, the view is black for 1 s, her face fills it for 1.5 s with a whisper, then the ending.
 * - With calm mode or reduce motion, nothing sudden: the candle goes out and the view fades to black over 1.5 s.
 * @param {{ calm: boolean, reduceMotion: boolean }} modes
 * @returns {{ gentle: boolean, steps: { at: number, do: 'candle-out' | 'black' | 'fade' | 'face' | 'whisper' }[], end: number }}
 */
export function caughtPlan({ calm, reduceMotion }) {
  if (calm || reduceMotion) {
    return { gentle: true, steps: [{ at: 0, do: 'candle-out' }, { at: 0, do: 'fade' }], end: 2500 };
  }
  return {
    gentle: false,
    steps: [{ at: 0, do: 'candle-out' }, { at: 0, do: 'black' }, { at: 1000, do: 'face' }, { at: 1000, do: 'whisper' }],
    end: 2500,
  };
}
