// How the watcher walks from one place to another: a steady glide, or, in view
// with jerkyMotion, sudden small snaps with a slow head tilt. Pure: time comes in as
// a parameter, and the snaps come from a seeded sequence, so a walk replays exactly.

/** How fast she glides, in metres a second. */
export const WALK_SPEED = 0.8;

/** A snap comes every 0.3 to 0.8 seconds, and moves her 0.25 to 0.4 m. */
export const SNAP_MIN_SECONDS = 0.3;
export const SNAP_MAX_SECONDS = 0.8;
export const SNAP_MIN_STEP = 0.25;
export const SNAP_MAX_STEP = 0.4;

/** The most she tilts while she moves in snaps, in radians (10°), and how long a tilt takes, in cycles a second. */
export const TILT_MAX = (10 * Math.PI) / 180;
export const TILT_SPEED = 0.2;
/** How fast the tilt comes and goes, per second, so it never starts with a pop. */
const TILT_RATE = 3;

/** A steady pseudo-random number from 0 up to 1 for a number, so a walk replays the same. */
const hash = (n) => {
  const x = Math.sin(n * 78.233 + 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * How long to wait before snap number `count`, from SNAP_MIN_SECONDS to SNAP_MAX_SECONDS.
 * @param {number} count
 * @returns {number}
 */
export const snapInterval = (count) => SNAP_MIN_SECONDS + (SNAP_MAX_SECONDS - SNAP_MIN_SECONDS) * hash(count + 1.7);

/**
 * How far snap number `count` goes, in metres.
 * @param {number} count
 * @returns {number}
 */
export const snapStep = (count) => SNAP_MIN_STEP + (SNAP_MAX_STEP - SNAP_MIN_STEP) * hash(count * 3.1 + 0.4);

/**
 * The tilt at a moment, in radians: a slow swing, at most TILT_MAX, scaled by how much she is tilting.
 * @param {number} clock  Seconds since the watcher started.
 * @param {number} amount  0 to 1.
 * @returns {number}
 */
export const tiltAt = (clock, amount) => (amount === 0 ? 0 : amount * TILT_MAX * Math.sin(2 * Math.PI * TILT_SPEED * clock));

/** @typedef {[number, number, number]} Vec3 */

/**
 * The walk's own state: where she is going, the count and wait of the snaps, and how much she tilts.
 * @typedef {object} Walk
 * @property {Vec3 | null} goal
 * @property {number} snaps  Snaps made so far.
 * @property {number} wait  Seconds since the last snap.
 * @property {number} tilt  0 to 1: how much she tilts.
 */

/** @returns {Walk} */
export const createWalk = () => ({ goal: null, snaps: 0, wait: 0, tilt: 0 });

/** Moves `from` toward `to` by `distance`, and says whether it got there. */
function toward(from, to, distance) {
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  const left = Math.hypot(dx, dz);
  if (left <= distance || left < 1e-9) return { position: [to[0], from[1], to[2]], arrived: true };
  const k = distance / left;
  return { position: [from[0] + dx * k, from[1], from[2] + dz * k], arrived: false };
}

/**
 * Walks her toward her goal for one frame.
 * - Out of view she glides at WALK_SPEED. In view with `jerky` she snaps, and tilts. In view otherwise she glides.
 * - With `frozen` (moveWhenUnseen, or reduce motion, and in view) she doesn't move at all.
 * @param {Walk} walk  Changed in place.
 * @param {Vec3} position  Where she is.
 * @param {{ seconds: number, inView: boolean, frozen: boolean, jerky: boolean }} frame
 * @returns {{ position: Vec3, moving: boolean, snapped: boolean }}
 */
export function stepWalk(walk, position, { seconds, inView, frozen, jerky }) {
  const jerking = jerky && inView && !frozen && walk.goal !== null;
  walk.tilt += Math.sign((jerking ? 1 : 0) - walk.tilt) * Math.min(Math.abs((jerking ? 1 : 0) - walk.tilt), TILT_RATE * seconds);
  if (walk.goal === null || frozen) return { position, moving: false, snapped: false };
  if (jerking) {
    walk.wait += seconds;
    if (walk.wait < snapInterval(walk.snaps)) return { position, moving: false, snapped: false };
    const step = toward(position, walk.goal, snapStep(walk.snaps));
    walk.snaps += 1;
    walk.wait = 0;
    if (step.arrived) walk.goal = null;
    return { position: step.position, moving: true, snapped: true };
  }
  const step = toward(position, walk.goal, WALK_SPEED * seconds);
  if (step.arrived) walk.goal = null;
  return { position: step.position, moving: true, snapped: false };
}
