// Moving the player on the floor: heading vectors, bounds with walls, the
// walker that turns steps and button or key input into a position, and the
// rules for the keys and for which controls are on. Pure: no browser APIs,
// and time comes in as each frame's length.
//
// Positions are { x, z } in metres. After calibration, -Z is forward and +X
// is to the right, as in Three.js.

/**
 * A point on the floor, in metres.
 * @typedef {object} Point
 * @property {number} x
 * @property {number} z
 */

/**
 * A rectangle on the floor, in metres.
 * @typedef {object} Rect
 * @property {number} minX
 * @property {number} maxX
 * @property {number} minZ
 * @property {number} maxZ
 */

/**
 * Where the player may walk: inside `area`, and never into a wall.
 * @typedef {object} Bounds
 * @property {Rect} [area]  The rectangle the player stays inside.
 * @property {Rect[]} [walls]  Rectangles the player can't enter.
 */

/**
 * Bounds after checkBounds: copied, with every edge a number.
 * @typedef {object} CheckedBounds
 * @property {Rect | null} area
 * @property {Rect[]} walls
 */

/**
 * The way the player faces. Heading 0 is the calibrated forward (-Z), and a
 * positive heading is turned to the left, as a Three.js rotation about +Y.
 * @param {number} heading  Yaw in radians.
 * @returns {Point}  A vector 1 m long.
 */
export function forwardOf(heading) {
  return { x: -Math.sin(heading), z: -Math.cos(heading) };
}

/**
 * The direction to the player's right.
 * @param {number} heading  Yaw in radians.
 * @returns {Point}  A vector 1 m long.
 */
export function rightOf(heading) {
  return { x: Math.cos(heading), z: -Math.sin(heading) };
}

/** Shows a bad value in an error message. */
export function shown(value) {
  if (typeof value === 'string') return `"${value}"`;
  if (value !== null && typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return 'an object';
    }
  }
  return String(value);
}

/** A number, or 0 for anything else, so bad input never moves the player. */
export const finite = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

const EDGES = ['minX', 'maxX', 'minZ', 'maxZ'];
const EXAMPLE = '{ minX: -2, maxX: 2, minZ: -3, maxZ: 3 }';

/** Checks one rectangle, and copies it. `path` names it in errors, such as bounds.walls[2]. */
function checkRect(rect, path) {
  if (rect === null || typeof rect !== 'object' || Array.isArray(rect)) {
    throw new Error(`${path} must be a rectangle in metres, such as ${EXAMPLE}, but it's ${shown(rect)}.`);
  }
  for (const edge of EDGES) {
    const value = rect[edge];
    if (value === undefined) {
      throw new Error(`${path}.${edge} is missing. Give each rectangle minX, maxX, minZ and maxZ in metres, such as ${EXAMPLE}.`);
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`${path}.${edge} must be a number of metres, but it's ${shown(value)}.`);
    }
  }
  for (const axis of ['X', 'Z']) {
    const min = rect[`min${axis}`];
    const max = rect[`max${axis}`];
    if (max < min) throw new Error(`${path}.max${axis} (${max}) is smaller than ${path}.min${axis} (${min}). Swap the two values.`);
  }
  return { minX: rect.minX, maxX: rect.maxX, minZ: rect.minZ, maxZ: rect.maxZ };
}

/**
 * Checks bounds and copies them. Errors name the field, such as
 * bounds.walls[2].maxX, and say how to fix it.
 * @param {Bounds} [bounds]  Leave it out for no limits.
 * @returns {CheckedBounds}
 */
export function checkBounds(bounds) {
  if (bounds === undefined || bounds === null) return { area: null, walls: [] };
  if (typeof bounds !== 'object' || Array.isArray(bounds)) {
    throw new Error(`bounds must be an object such as { area: ${EXAMPLE}, walls: [] }, but it's ${shown(bounds)}.`);
  }
  const area = bounds.area === undefined ? null : checkRect(bounds.area, 'bounds.area');
  if (bounds.walls !== undefined && !Array.isArray(bounds.walls)) {
    throw new Error(`bounds.walls must be a list of rectangles, such as [${EXAMPLE}], but it's ${shown(bounds.walls)}.`);
  }
  const walls = (bounds.walls ?? []).map((wall, k) => checkRect(wall, `bounds.walls[${k}]`));
  return { area, walls };
}

/**
 * Moves along one axis and stops at the first wall edge the move would
 * cross. A wall only blocks a move that starts outside it, so a player
 * inside a wall can walk out.
 */
function sweep(start, delta, across, walls, radius, axis, other) {
  let end = start + delta;
  for (const wall of walls) {
    if (across <= wall[`min${other}`] - radius || across >= wall[`max${other}`] + radius) continue;
    const near = wall[`min${axis}`] - radius;
    const far = wall[`max${axis}`] + radius;
    if (delta > 0 && start <= near && end > near) end = near;
    if (delta < 0 && start >= far && end < far) end = far;
  }
  return end;
}

/** Keeps one coordinate inside the area, `radius` from its edges. */
function keepInside(value, area, radius, axis) {
  if (!area) return value;
  const low = area[`min${axis}`] + radius;
  const high = area[`max${axis}`] - radius;
  if (low > high) return (low + high) / 2;
  return Math.min(high, Math.max(low, value));
}

/**
 * Moves a point by (dx, dz) without entering a wall or leaving the area.
 * It moves along x, then along z, so a move at an angle slides along a wall.
 * Each part stops at the first wall in its way, so no move passes through a
 * wall, however long it is.
 * @param {Point} from
 * @param {number} dx  Metres along x.
 * @param {number} dz  Metres along z.
 * @param {CheckedBounds} bounds  From checkBounds.
 * @param {number} radius  How close the player may come to an edge, in metres.
 * @returns {Point}  A new point.
 */
export function moveWithin(from, dx, dz, bounds, radius) {
  const x = keepInside(sweep(from.x, finite(dx), from.z, bounds.walls, radius, 'X', 'Z'), bounds.area, radius, 'X');
  const z = keepInside(sweep(from.z, finite(dz), x, bounds.walls, radius, 'Z', 'X'), bounds.area, radius, 'Z');
  return { x, z };
}

/**
 * What the hold-to-walk button and the keys ask for.
 * @typedef {object} WalkInput
 * @property {number} forward  -1 (back) to 1 (forward).
 * @property {number} right  -1 (left) to 1 (right).
 * @property {'button' | 'keys' | null} source  What's walking, for steps:taken.
 */

/** No walking input. */
export const NO_INPUT = Object.freeze({ forward: 0, right: 0, source: null });

/** The walk keys, by event.code, so every keyboard layout uses the same keys: [forward, right]. */
const WALK_KEYS = Object.freeze({ KeyW: [1, 0], KeyS: [-1, 0], KeyA: [0, -1], KeyD: [0, 1] });

const clampUnit = (value) => Math.min(1, Math.max(-1, value));

/**
 * Turns the held WASD keys and the hold-to-walk button into walking input.
 * The source is 'keys' while a walk key is held, and 'button' otherwise.
 * @param {Iterable<string>} pressed  The event.code of each walk key held down.
 * @param {boolean} holding  True while the hold-to-walk button is held.
 * @returns {WalkInput}
 */
export function inputFromKeys(pressed, holding) {
  let forward = holding ? 1 : 0;
  let right = 0;
  let keys = false;
  for (const code of pressed) {
    if (!Object.hasOwn(WALK_KEYS, code)) continue;
    forward += WALK_KEYS[code][0];
    right += WALK_KEYS[code][1];
    keys = true;
  }
  const source = keys ? 'keys' : holding ? 'button' : null;
  return { forward: clampUnit(forward), right: clampUnit(right), source };
}

const TEXT_FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * The walk key a key event is for, or null when it shouldn't walk: it isn't
 * W, A, S or D, Ctrl, Alt or Meta is held, or it's going to a text field.
 * @param {{ code?: string, ctrlKey?: boolean, altKey?: boolean, metaKey?: boolean,
 *   target?: { tagName?: string, isContentEditable?: boolean } | null }} event  A KeyboardEvent, or the same fields.
 * @returns {string | null}  The event.code, such as 'KeyW'.
 */
export function walkKeyOf(event) {
  if (!Object.hasOwn(WALK_KEYS, event.code)) return null;
  if (event.ctrlKey || event.altKey || event.metaKey) return null;
  const target = event.target;
  if (target && (target.isContentEditable === true || TEXT_FIELDS.has(String(target.tagName).toUpperCase()))) return null;
  return event.code;
}

/**
 * Decides which controls are on.
 * @param {{ realSteps: boolean, seated: boolean, sensorsMissing: boolean }} state
 *   realSteps: walking by real steps is on (options.realSteps). seated: the
 *   player chose seated play. sensorsMissing: no motion reading arrived in time.
 * @returns {{ listen: boolean, button: boolean }}  Whether to listen to
 *   devicemotion, and whether to show the hold-to-walk button.
 */
export function controlsFor({ realSteps, seated, sensorsMissing }) {
  const listen = Boolean(realSteps) && !seated;
  return { listen, button: !listen || Boolean(sensorsMissing) };
}

/** Movement settings, each one an option of createMovement. */
export const WALK_DEFAULTS = Object.freeze({
  stepLength: 0.6,
  stepSeconds: 0.3,
  walkSpeed: 1.2,
  radius: 0.3,
});

/** The longest frame the walker moves for, so a tab switch can't throw the player across the room. */
export const MAX_FRAME_SECONDS = 0.1;

/** Merges movement settings with the defaults, and checks them. */
function walkSettings(options) {
  const settings = { ...WALK_DEFAULTS };
  const units = { stepLength: 'metres', stepSeconds: 'seconds', walkSpeed: 'metres a second', radius: 'metres' };
  for (const name of Object.keys(WALK_DEFAULTS)) {
    const value = options[name];
    if (value === undefined) continue;
    const zeroOk = name === 'stepSeconds' || name === 'radius';
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (value === 0 && !zeroOk)) {
      throw new Error(`${name} must be a ${zeroOk ? 'number of' : 'positive number of'} ${units[name]}, but it's ${shown(value)}.`);
    }
    settings[name] = value;
  }
  return settings;
}

/** Checks a start position. */
function checkPosition(position) {
  if (position === undefined) return { x: 0, z: 0 };
  const ok = position !== null && typeof position === 'object'
    && [position.x, position.z].every((value) => typeof value === 'number' && Number.isFinite(value));
  if (!ok) throw new Error(`position must be a point in metres, such as { x: 0, z: 0 }, but it's ${shown(position)}.`);
  return { x: position.x, z: position.z };
}

/**
 * Creates a walker, which keeps the player's position. Real steps glide the
 * player forward one step length each, and the button and keys walk them at
 * walkSpeed. Bounds apply to both.
 * @param {object} [options]
 * @param {Point} [options.position]  Where the player starts. Default: the centre, { x: 0, z: 0 }.
 * @param {Bounds} [options.bounds]
 * @param {number} [options.stepLength]  Metres per step. Default 0.6.
 * @param {number} [options.stepSeconds]  How long one step's glide takes. Default 0.3.
 * @param {number} [options.walkSpeed]  Metres a second with the button and keys. Default 1.2.
 * @param {number} [options.radius]  How close the player may come to a wall. Default 0.3.
 * @returns {{
 *   addStep: (heading: number) => void,
 *   update: (seconds: number, heading: number, input?: WalkInput) => number,
 *   getPosition: () => Point,
 *   setBounds: (bounds?: Bounds) => void,
 *   setPosition: (point: Point) => void,
 * }}
 *   addStep adds a real step along a heading. update moves the player on by
 *   one frame, and returns how many more step lengths the button and keys
 *   covered, measured on the distance actually moved. setBounds changes
 *   where the player may walk, as when another scene loads, and keeps the
 *   player inside. setPosition puts the player at a point, inside the bounds,
 *   and drops any step still gliding.
 */
export function createWalker(options = {}) {
  const { stepLength, stepSeconds, walkSpeed, radius } = walkSettings(options);
  let bounds = checkBounds(options.bounds);
  let position = moveWithin(checkPosition(options.position), 0, 0, bounds, radius);
  let glide = { x: 0, z: 0 };
  let walked = 0;

  return {
    addStep(heading) {
      const ahead = forwardOf(finite(heading));
      glide = { x: glide.x + ahead.x * stepLength, z: glide.z + ahead.z * stepLength };
    },
    update(seconds, heading, input = NO_INPUT) {
      const dt = Math.min(Math.max(finite(seconds), 0), MAX_FRAME_SECONDS);
      const left = Math.hypot(glide.x, glide.z);
      if (left > 0) {
        const share = stepSeconds > 0 ? Math.min(1, (stepLength / stepSeconds) * dt / left) : 1;
        position = moveWithin(position, glide.x * share, glide.z * share, bounds, radius);
        glide = share >= 1 ? { x: 0, z: 0 } : { x: glide.x * (1 - share), z: glide.z * (1 - share) };
      }
      let forward = finite(input.forward);
      let right = finite(input.right);
      const size = Math.hypot(forward, right);
      if (size === 0 || dt === 0) return 0;
      if (size > 1) {
        forward /= size;
        right /= size;
      }
      const ahead = forwardOf(finite(heading));
      const side = rightOf(finite(heading));
      const distance = walkSpeed * dt;
      const before = position;
      position = moveWithin(
        position,
        (ahead.x * forward + side.x * right) * distance,
        (ahead.z * forward + side.z * right) * distance,
        bounds,
        radius,
      );
      walked += Math.hypot(position.x - before.x, position.z - before.z);
      // The small allowance keeps rounding from losing a step at exactly one step length.
      const steps = Math.floor((walked + 1e-9) / stepLength);
      walked -= steps * stepLength;
      return steps;
    },
    getPosition() {
      return { x: position.x, z: position.z };
    },
    setBounds(next) {
      bounds = checkBounds(next);
      position = moveWithin(position, 0, 0, bounds, radius);
    },
    setPosition(point) {
      position = moveWithin(checkPosition(point), 0, 0, bounds, radius);
      glide = { x: 0, z: 0 };
      walked = 0;
    },
  };
}
