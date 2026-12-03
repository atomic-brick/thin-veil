// The particle simulation: dust, embers, smoke and spray on typed arrays.
// Pure: time comes from the caller's step, and every random number is seeded.

import { createRandom } from './flicker.js';

/** The most particles one emitter may have. */
export const MAX_PARTICLES = 300;

/** How many particles stay, and don't move, with reduce motion on. */
export const STATIC_PARTICLES = 6;

/** How likely, a second, a particle that isn't alive is to be born while emitting. */
const BIRTH_RATE = 6;

export const PARTICLE_KINDS = Object.freeze(['dust', 'embers', 'smoke', 'spray']);

/**
 * How each kind looks and moves. Speeds are in metres a second.
 * `drift` is a random sideways speed, `rise` the up speed (min, max), `gravity` pulls down,
 * `size` is the point size in metres, `alpha` the strongest opacity, `color` the default color,
 * and `additive` says whether particles glow on top of what's behind.
 */
export const PROFILES = Object.freeze({
  dust: { drift: 0.03, rise: [-0.01, 0.015], gravity: 0, size: 0.02, alpha: 0.55, color: '#e8dcc4', additive: false },
  embers: { drift: 0.08, rise: [0.12, 0.35], gravity: 0, size: 0.03, alpha: 0.95, color: '#ff9a3c', additive: true },
  smoke: { drift: 0.06, rise: [0.1, 0.22], gravity: 0, size: 0.16, alpha: 0.22, color: '#8a8a8a', additive: false },
  spray: { drift: 0.5, rise: [0.5, 1.1], gravity: 1.6, size: 0.04, alpha: 0.75, color: '#f4f8ff', additive: true },
});

/**
 * @typedef {object} ParticleState
 * @property {string} kind
 * @property {number} count  How many particles there are.
 * @property {Float32Array} positions  x, y, z for each.
 * @property {Float32Array} velocities  x, y, z for each.
 * @property {Float32Array} ages  Seconds since each was born. Below 0 means not born yet.
 * @property {Float32Array} lives  How long each lives.
 * @property {{ min: number[], max: number[] }} area  Where particles are born.
 * @property {number} life  Seconds an average particle lives: count / rate.
 * @property {() => number} random
 */

/** A random point in the area. */
function spawn(state, k) {
  const { min, max } = state.area;
  const r = state.random;
  for (let axis = 0; axis < 3; axis++) state.positions[k * 3 + axis] = min[axis] + (max[axis] - min[axis]) * r();
  const profile = PROFILES[state.kind];
  const angle = r() * Math.PI * 2;
  const sideways = profile.drift * (0.3 + 0.7 * r());
  state.velocities[k * 3] = Math.cos(angle) * sideways;
  state.velocities[k * 3 + 1] = profile.rise[0] + (profile.rise[1] - profile.rise[0]) * r();
  state.velocities[k * 3 + 2] = Math.sin(angle) * sideways;
  state.ages[k] = 0;
  state.lives[k] = state.life * (0.7 + 0.6 * r());
}

/**
 * Makes an emitter's particles. A continuous emitter starts with its particles
 * spread through their lives. One that emits only on demand starts empty.
 * @param {object} options
 * @param {'dust' | 'embers' | 'smoke' | 'spray'} options.kind
 * @param {number} options.count  1 to 300.
 * @param {{ min: number[], max: number[] }} options.area
 * @param {number} [options.rate]  New particles a second. Default count / 4, so a particle lives about 4 seconds.
 * @param {number} [options.seed]
 * @param {boolean} [options.onDemand]  Starts with no particles alive.
 * @returns {ParticleState}
 */
export function createParticles({ kind, count, area, rate, seed = 1, onDemand = false }) {
  const n = Math.max(1, Math.min(MAX_PARTICLES, Math.floor(count)));
  const perSecond = rate > 0 ? rate : n / 4;
  /** @type {ParticleState} */
  const state = {
    kind,
    count: n,
    positions: new Float32Array(n * 3),
    velocities: new Float32Array(n * 3),
    ages: new Float32Array(n),
    lives: new Float32Array(n),
    area,
    life: n / perSecond,
    random: createRandom(seed),
  };
  for (let k = 0; k < n; k++) {
    spawn(state, k);
    if (onDemand) state.ages[k] = -1;
    else state.ages[k] = state.lives[k] * state.random();
  }
  return state;
}

/**
 * Moves the particles on by `dt` seconds. A particle that has lived its life
 * is born again, only while `emitting`. With reduce motion, nothing moves.
 * @param {ParticleState} state
 * @param {number} dt  Seconds, from the caller.
 * @param {{ emitting?: boolean, reduceMotion?: boolean }} [options]
 */
export function stepParticles(state, dt, { emitting = true, reduceMotion = false } = {}) {
  if (reduceMotion || !(dt > 0)) return;
  const gravity = PROFILES[state.kind].gravity;
  for (let k = 0; k < state.count; k++) {
    if (state.ages[k] < 0) {
      // Births are spread over about a fifth of a second, so a burst doesn't start all at once.
      if (emitting && state.random() < Math.min(1, dt * BIRTH_RATE)) spawn(state, k);
      continue;
    }
    state.ages[k] += dt;
    if (state.ages[k] >= state.lives[k]) {
      if (emitting) spawn(state, k);
      else state.ages[k] = -1;
      continue;
    }
    state.velocities[k * 3 + 1] -= gravity * dt;
    for (let axis = 0; axis < 3; axis++) state.positions[k * 3 + axis] += state.velocities[k * 3 + axis] * dt;
  }
}

/**
 * How visible a particle is, from 0 to 1: it fades in, then out.
 * @param {ParticleState} state
 * @param {number} k  The particle's index.
 * @returns {number}
 */
export function alphaOf(state, k) {
  const age = state.ages[k];
  if (age < 0) return 0;
  const t = Math.min(1, age / state.lives[k]);
  return Math.sin(Math.PI * t);
}

/**
 * How many particles to show: all of them, or a few with reduce motion, and
 * half when the scene is turned down for speed.
 * @param {number} count
 * @param {{ reduceMotion?: boolean, halved?: boolean }} [options]
 * @returns {number}
 */
export function visibleCount(count, { reduceMotion = false, halved = false } = {}) {
  if (reduceMotion) return Math.min(count, STATIC_PARTICLES);
  return halved ? Math.max(1, Math.ceil(count / 2)) : count;
}
