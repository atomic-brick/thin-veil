// The watcher's stages: where she is, and whether she is there at all, as time runs
// down. Pure: time comes in as a parameter, in milliseconds.
//
//   stages: [
//     { at: 240, position: 'mirror' },                 // 4:00 left: only in the mirror
//     { at: 180, position: 'corner' },                 // 3:00: in her corner
//     { at: 90,  position: [0.9, 0, 0.9], calm: false },
//     { at: 30,  position: 'behind', calm: false },    // behind the player
//   ]

/** How far behind the player 'behind' is, in metres. */
export const BEHIND_DISTANCE = 1.2;

/** The names a stage's position can use besides a point and the names in `places`. */
export const STAGE_NAMES = Object.freeze(['hidden', 'mirror', 'corner', 'behind']);

const STAGE_FIELDS = ['at', 'position', 'calm'];

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isVec3 = (value) => Array.isArray(value) && value.length === 3 && value.every(isNumber);

const shown = (value) => {
  if (value === undefined) return 'nothing';
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 40 ? `${text.slice(0, 37)}...` : text;
};

/**
 * Every problem with `places`: named spots a stage can use, such as `{ doorway: [0.9, 0, -1.6] }`.
 * @param {unknown} places
 * @returns {{ where: string, message: string }[]}
 */
export function placesProblems(places) {
  if (places === undefined) return [];
  if (!isObject(places)) return [{ where: 'places', message: `must be an object of names and places, such as { doorway: [0.9, 0, -1.6] }. Got ${shown(places)}.` }];
  const problems = [];
  for (const [name, place] of Object.entries(places)) {
    if (STAGE_NAMES.includes(name)) problems.push({ where: `places.${name}`, message: `"${name}" already means something in a stage. Use another name, such as "doorway".` });
    if (!isVec3(place)) problems.push({ where: `places.${name}`, message: `must be [x, y, z] in metres, such as [0.9, 0, -1.6]. Got ${shown(place)}.` });
  }
  return problems;
}

/**
 * Every problem with a watcher's stages.
 * @param {unknown} stages
 * @param {{ places?: Record<string, unknown>, hasMirror?: boolean }} [context]  What a stage can name: `places`, and 'mirror' only when the watcher has a mirror.
 * @returns {{ where: string, message: string }[]}
 */
export function stagesProblems(stages, { places, hasMirror = false } = {}) {
  if (stages === undefined) return [];
  const example = "[{ at: 240, position: 'mirror' }, { at: 180, position: 'corner' }, { at: 30, position: 'behind' }]";
  if (!Array.isArray(stages) || stages.length === 0) {
    return [{ where: 'stages', message: `must be a list of at least one stage, such as ${example}. Got ${shown(stages)}.` }];
  }
  const problems = [];
  const report = (where, message) => problems.push({ where, message });
  const names = isObject(places) ? Object.keys(places) : [];
  const seen = new Set();
  stages.forEach((stage, k) => {
    const base = `stages[${k}]`;
    if (!isObject(stage)) {
      report(base, `must be an object, such as { at: 180, position: 'corner' }. Got ${shown(stage)}.`);
      return;
    }
    for (const key of Object.keys(stage)) {
      if (!STAGE_FIELDS.includes(key)) report(`${base}.${key}`, `"${key}" isn't a field here. Fields here: ${STAGE_FIELDS.join(', ')}.`);
    }
    if (!(isNumber(stage.at) && stage.at >= 0)) {
      report(`${base}.at`, `is needed: the seconds left on the timer when she gets there, 0 or more, such as 180 for 3:00. Got ${shown(stage.at)}.`);
    } else if (seen.has(stage.at)) {
      report(`${base}.at`, `is ${stage.at}, like another stage. Each stage needs its own time.`);
    } else {
      seen.add(stage.at);
    }
    const { position } = stage;
    if (typeof position === 'string') {
      const known = [...STAGE_NAMES, ...names];
      if (!known.includes(position)) {
        report(`${base}.position`, `"${position}" isn't a place. Use [x, y, z], ${STAGE_NAMES.map((name) => `'${name}'`).join(', ')}${names.length > 0 ? `, or a name from places: ${names.join(', ')}` : ', or add the name to places'}.`);
      } else if (position === 'mirror' && !hasMirror) {
        report(`${base}.position`, "is 'mirror', and the watcher has no mirror. Add mirror: { position, facing, size } to the settings, or use another place.");
      }
    } else if (!isVec3(position)) {
      report(`${base}.position`, `is needed: [x, y, z] in metres, or one of ${STAGE_NAMES.map((name) => `'${name}'`).join(', ')}. Got ${shown(position)}.`);
    }
    if (stage.calm !== undefined && typeof stage.calm !== 'boolean') {
      report(`${base}.calm`, `must be true or false: whether the stage happens in calm mode. Default true. Got ${shown(stage.calm)}.`);
    }
  });
  return problems;
}

/**
 * The stages, latest time first, with their defaults.
 * @param {{ at: number, position: any, calm?: boolean }[]} stages  Valid stages.
 * @returns {{ at: number, position: any, calm: boolean }[]}
 */
export function sortStages(stages) {
  return stages.map((stage) => ({ at: stage.at, position: stage.position, calm: stage.calm !== false })).sort((a, b) => b.at - a.at);
}

/**
 * A countdown from `total` seconds, started by the first calibration and stopped when the game ends.
 * @typedef {object} Countdown
 * @property {number} total  Seconds.
 * @property {number | null} startedAt  Milliseconds, or null before it starts.
 * @property {number | null} stoppedAt  Milliseconds, or null while it runs.
 */

/**
 * @param {number} total
 * @returns {Countdown}
 */
export const createCountdown = (total) => ({ total, startedAt: null, stoppedAt: null });

/** Starts the countdown from now, again if it already ran. */
export function startCountdown(countdown, now) {
  countdown.startedAt = now;
  countdown.stoppedAt = null;
}

/** Stops it where it is. */
export function stopCountdown(countdown, now) {
  if (countdown.startedAt !== null && countdown.stoppedAt === null) countdown.stoppedAt = now;
}

/**
 * Seconds left: the whole total before it starts, and never below 0.
 * @param {Countdown} countdown
 * @param {number} now  Milliseconds.
 * @returns {number}
 */
export function secondsLeft(countdown, now) {
  if (countdown.startedAt === null) return countdown.total;
  const until = countdown.stoppedAt ?? now;
  return Math.max(0, countdown.total - Math.max(0, until - countdown.startedAt) / 1000);
}

/**
 * The stage she is at, as an index into the sorted stages: the last stage whose time has come, skipping those that don't happen in calm mode.
 * -1 before the first.
 * @param {{ at: number, calm: boolean }[]} sorted  From sortStages().
 * @param {number} left  Seconds left.
 * @param {boolean} calm
 * @returns {number}
 */
export function stageAt(sorted, left, calm) {
  let index = -1;
  sorted.forEach((stage, k) => {
    if (left <= stage.at && (!calm || stage.calm)) index = k;
  });
  return index;
}

/**
 * Where a stage puts her.
 * @param {{ position: any }} stage
 * @param {{ home: [number, number, number], places?: Record<string, [number, number, number]>, player: { x: number, z: number }, forward: [number, number] | null }} context
 *   `forward` is the direction the player looks along the floor, or null when it isn't known.
 * @returns {{ kind: 'hidden' | 'mirror' | 'place', position: [number, number, number] | null }}
 */
export function resolveStage(stage, { home, places = {}, player, forward }) {
  const { position } = stage;
  if (position === 'hidden') return { kind: 'hidden', position: null };
  if (position === 'mirror') return { kind: 'mirror', position: null };
  if (position === 'corner') return { kind: 'place', position: [...home] };
  if (position === 'behind') {
    // Behind is the way the player isn't looking. With no view, they look along -z, as at the start.
    const [fx, fz] = forward ?? [0, -1];
    return { kind: 'place', position: [player.x - fx * BEHIND_DISTANCE, 0, player.z - fz * BEHIND_DISTANCE] };
  }
  if (typeof position === 'string') return { kind: 'place', position: [...places[position]] };
  return { kind: 'place', position: [position[0], position[1], position[2]] };
}
