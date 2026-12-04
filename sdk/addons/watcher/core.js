// The watcher addon's logic: the settings check, turning toward the player,
// and the approach when time runs out. Pure: time comes in as a parameter,
// in milliseconds.

import { viewAngle, isInView, groundForward, EYE_HEIGHT, CHEST_HEIGHT } from './core/view.js';
import { createWalk, stepWalk, tiltAt } from './core/motion.js';
import {
  stagesProblems, placesProblems, sortStages, createCountdown, startCountdown, stopCountdown, secondsLeft, stageAt, resolveStage,
} from './core/stages.js';

import { mirrorProblems, normalizeMirror, reflectPoint, seenInGlass, yawFrom, REFLECTION_OPACITY } from './core/mirror.js';

export {
  GLASS_INSET, REFLECTION_HEIGHTS, REFLECTION_OPACITY, mirrorProblems, normalizeMirror, reflectPoint, seenInGlass, yawFrom,
} from './core/mirror.js';

export {
  BEHIND_DISTANCE, STAGE_NAMES, stagesProblems, placesProblems, sortStages, createCountdown, startCountdown, stopCountdown, secondsLeft, stageAt, resolveStage,
} from './core/stages.js';

export {
  WALK_SPEED, SNAP_MIN_SECONDS, SNAP_MAX_SECONDS, SNAP_MIN_STEP, SNAP_MAX_STEP, TILT_MAX, snapInterval, snapStep, tiltAt,
} from './core/motion.js';

/** The fastest the watcher turns: 30° per second, in radians. */
export const MAX_TURN_RATE = Math.PI / 6;
/** How close the approach comes, in metres. */
export const STOP_DISTANCE = 0.8;
export const DEFAULT_APPROACH_SECONDS = 2;
/** A longer frame counts as this long, so the watcher never jumps after a tab switch. */
export const MAX_FRAME_MS = 100;
/** How fast opacity comes back to 1 when an approach stops part way, per second. */
const RECOVER_RATE = 1;

const SHAPES = ['box', 'cylinder', 'sphere', 'plane'];
const FIELDS = ['position', 'parts', 'model', 'turnToPlayer', 'approach', 'opacity', 'glow', 'bob', 'flickerWhenSeen', 'figure', 'moveWhenUnseen', 'jerkyMotion', 'stages', 'places', 'mirror'];
const FIGURE_FIELDS = ['image', 'height'];

/** The tallest a photo figure may be, in metres. */
export const MAX_FIGURE_HEIGHT = 3;
/**
 * What the watcher asks the space to do with a photo figure, besides its image and height: a slight cold tint
 * (a color that multiplies the photo), no lighting but the scene's fog, and an alpha test, which cuts the
 * photo's edge clean instead of blending it. The space draws it as a plane that faces the player.
 */
export const FIGURE_TINT = '#c3d3f2';
export const FIGURE_ALPHA_TEST = 0.5;
const PART_FIELDS = ['shape', 'size', 'color', 'position', 'rotation'];
const APPROACH_FIELDS = ['seconds'];
const GLOW_FIELDS = ['color', 'size'];
const BOB_FIELDS = ['height', 'speed'];

/** The most a bob may rise and fall in total, in metres, and its most cycles a second. A float is slow. */
export const MAX_BOB_HEIGHT = 0.5;
export const MAX_BOB_SPEED = 1;
export const DEFAULT_BOB_SPEED = 0.2;
/** The widest glow, in metres. */
export const MAX_GLOW_SIZE = 5;
/** She counts as seen while the player looks within this angle of her, in radians (12°). */
export const SEEN_ANGLE = (12 * Math.PI) / 180;
/** How fast she fades into and out of being seen, per second, so the flicker never starts with a pop. */
const SEEN_RATE = 3;
/** The flicker dims her to this share of her opacity at most, and takes this many new levels a second: under 3, so nothing flashes. */
export const FLICKER_LOW = 0.4;
export const FLICKER_SPEED = 2.5;
/** How often the distance to the player is reported, in milliseconds: four times a second. */
export const DISTANCE_EVERY_MS = 250;
/** The height of a figure made of a model, which glow can't measure, in metres. */
const MODEL_HEIGHT = 1.7;
export { VIEW_ANGLE, forwardOf, groundForward, viewAngle, isInView } from './core/view.js';

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {{ x: number, z: number }} Ground  A position on the floor, as movement.getPosition() returns it. */

/**
 * One built-in shape of the watcher's figure.
 * @typedef {object} WatcherPart
 * @property {'box' | 'cylinder' | 'sphere' | 'plane'} shape
 * @property {Vec3} size  [x, y, z] in metres. A plane has exactly one 0.
 * @property {string} [color]  '#rrggbb'.
 * @property {Vec3} position  The part's center, in metres from the figure's feet, with +z its front.
 * @property {Vec3} [rotation]  Degrees around x, y and z.
 */

/**
 * The watcher's settings in scene.js, under addons.watcher.
 * @typedef {object} WatcherSettings
 * @property {Vec3} position  Where the figure's feet are, in metres from the calibration spot.
 * @property {WatcherPart[]} [parts]  The figure, made of built-in shapes.
 * @property {string} [model]  Or a model, such as 'assets/ghost.glb', facing +z.
 * @property {boolean} [turnToPlayer]  Slowly turn to face the player. Default false.
 * @property {{ seconds: number } | false} [approach]  When time runs out, glide to the player over this many seconds. Default { seconds: 2 }; false for none.
 * @property {number} [opacity]  How solid she is, above 0 up to 1. Default 1. About 0.5 makes a ghost.
 * @property {{ color: string, size?: number }} [glow]  A soft halo around her, such as { color: '#6f8fd6', size: 1.1 }: its width in metres, default 1. Only with `parts`.
 * @property {{ height?: number, speed?: number }} [bob]  A slow float up and down: `height` in metres in total (up to 0.5), `speed` in cycles a second (up to 1, default 0.2). Still with reduce motion.
 * @property {boolean} [flickerWhenSeen]  Her opacity flickers while the player looks straight at her. Needs the player's view (see start in web.js). Steady with reduce motion and calm mode.
 * @property {boolean} [moveWhenUnseen]  She moves only while she is out of the player's view (more than 50° off the look direction). In view she freezes, facing the player. Needs the player's view (see start in web.js). Default false.
 * @property {{ at: number, position: Vec3 | string, calm?: boolean }[]} [stages]  Where she is as time runs down, `at` in seconds left on the timer addon. She is hidden until the first. `position` is a point, 'behind' (1.2 m behind the player), 'corner' (her `position`), 'mirror' (only in the mirror), 'hidden', or a name in `places`. She gets to a new place when it, and where she was, are out of view. `calm: false` skips a stage in calm mode.
 * @property {Record<string, Vec3>} [places]  Named places for stages, such as `{ doorway: [0.9, 0, -1.6] }`.
 * @property {{ position: Vec3, facing: [number, number], size: [number, number], stands?: Vec3 }} [mirror]  A mirror that may show her reflection: the middle of the glass, the way it faces along the floor as [x, z], the glass's width and height, and where her reflection stands when she is only in the mirror (default her `position`). See the mirror in the README.
 * @property {boolean} [jerkyMotion]  When she walks from one place to another in view, she moves in sudden small snaps, one every 0.3 to 0.8 s, with a slow head tilt, instead of gliding. With reduce motion she doesn't move in view at all. Default false.
 * @property {{ image: string, height: number }} [figure]  A cut-out photo instead of shapes: `image` is a .png or .webp in the app's assets/ folder, such as 'assets/ghost.png', and `height` is how tall she is in metres, up to 3. It turns to face the player, around the vertical axis, all the time. `parts` can go with it, as what to show when the space can't show a photo.
 */

/**
 * @typedef {object} CheckedSettings
 * @property {Vec3} position
 * @property {WatcherPart[] | null} parts
 * @property {string | null} model
 * @property {boolean} turnToPlayer
 * @property {{ seconds: number } | null} approach
 * @property {number} opacity
 * @property {{ color: string, size: number } | null} glow
 * @property {{ height: number, speed: number } | null} bob
 * @property {boolean} flickerWhenSeen
 * @property {{ image: string, height: number } | null} figure
 * @property {boolean} moveWhenUnseen
 * @property {boolean} jerkyMotion
 * @property {{ at: number, position: Vec3 | string, calm: boolean }[] | null} stages  Latest time first.
 * @property {Record<string, Vec3>} places
 * @property {import('./core/mirror.js').Mirror | null} mirror
 */

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isVec3 = (value) => Array.isArray(value) && value.length === 3 && value.every(isNumber);
const shown = (value) => {
  if (value === undefined) return 'nothing';
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 40 ? `${text.slice(0, 37)}...` : text;
};

function editDistance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, k) => k);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let k = 1; k <= b.length; k++) {
      current[k] = Math.min(previous[k] + 1, current[k - 1] + 1, previous[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

function suggest(name, candidates) {
  const lower = String(name).toLowerCase();
  const best = candidates.map((c) => [c, editDistance(lower, c.toLowerCase())]).sort((a, b) => a[1] - b[1])[0];
  return best && best[1] <= Math.max(1, Math.min(2, Math.floor(lower.length / 3))) ? ` Did you mean "${best[0]}"?` : '';
}

/**
 * Every problem with the watcher's settings. An empty list means they're valid.
 * @param {unknown} settings
 * @returns {{ where: string, message: string }[]}
 */
export function watcherProblems(settings) {
  const problems = [];
  const report = (where, message) => problems.push({ where, message });
  if (!isObject(settings)) {
    report('settings', `must be an object, such as { position: [1.5, 0, -1.8], parts: [...] }. Got ${shown(settings)}.`);
    return problems;
  }
  const unknown = (value, allowed, base) => {
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) report(base ? `${base}.${key}` : key, `"${key}" isn't a field here.${suggest(key, allowed)} Fields here: ${allowed.join(', ')}.`);
    }
  };
  unknown(settings, FIELDS, '');

  if (!isVec3(settings.position)) {
    report('position', `is needed: [x, y, z] in metres from the calibration spot, where the figure's feet are, such as [1.5, 0, -1.8]. Got ${shown(settings.position)}.`);
  }

  const { parts, model, figure } = settings;
  if (parts !== undefined && model !== undefined) {
    report('model', 'is set, and so is parts. Use one: parts made of built-in shapes, or a .glb model.');
  } else if (parts === undefined && model === undefined && figure === undefined) {
    report('parts', "is needed, or a model, or a figure: the figure, such as parts: [{ shape: 'cylinder', size: [0.5, 1, 0.45], position: [0, 0.5, 0], color: '#6f6f73' }].");
  } else if (parts !== undefined) {
    if (!Array.isArray(parts) || parts.length === 0) {
      report('parts', `must be a list of at least one shape. Got ${shown(parts)}.`);
    } else {
      parts.forEach((part, k) => {
        const base = `parts[${k}]`;
        if (!isObject(part)) {
          report(base, `must be an object, such as { shape: 'sphere', size: [0.2, 0.24, 0.21], position: [0, 1.6, 0] }. Got ${shown(part)}.`);
          return;
        }
        unknown(part, PART_FIELDS, base);
        if (!SHAPES.includes(part.shape)) {
          report(`${base}.shape`, `${typeof part.shape === 'string' ? `"${part.shape}" isn't a shape.${suggest(part.shape, SHAPES)}` : `is needed. Got ${shown(part.shape)}.`} Shapes are box, cylinder, sphere and plane.`);
        } else if (!isVec3(part.size)) {
          report(`${base}.size`, `is needed: [x, y, z] in metres, such as [0.2, 0.24, 0.21]. Got ${shown(part.size)}.`);
        } else if (part.shape === 'plane') {
          if (part.size.filter((n) => n === 0).length !== 1 || part.size.some((n) => n < 0)) {
            report(`${base}.size`, `must have exactly one 0, across the plane's flat side, and two sizes above 0, such as [0.3, 0.4, 0]. Got ${shown(part.size)}.`);
          }
        } else if (!part.size.every((n) => n > 0)) {
          report(`${base}.size`, `must have three sizes above 0. A flat shape is a plane. Got ${shown(part.size)}.`);
        }
        if (part.color !== undefined && !(typeof part.color === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(part.color))) {
          report(`${base}.color`, `must be a color such as '#e9e4dc'. Got ${shown(part.color)}.`);
        }
        if (!isVec3(part.position)) {
          report(`${base}.position`, `is needed: the part's center in metres from the figure's feet, such as [0, 1.6, 0] for a head. Got ${shown(part.position)}.`);
        }
        if (part.rotation !== undefined && !isVec3(part.rotation)) {
          report(`${base}.rotation`, `must be [x, y, z] in degrees, such as [0, 0, 10]. Got ${shown(part.rotation)}.`);
        }
      });
    }
  } else if (model !== undefined && (typeof model !== 'string' || !/^assets\/([a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*\.glb$/.test(model) || model.split('/').includes('..'))) {
    report('model', `must be a .glb file in the app's assets/ folder, with lowercase letters, digits and hyphens, such as 'assets/ghost.glb'. Got ${shown(model)}.`);
  }
  if (figure !== undefined) {
    if (!isObject(figure)) {
      report('figure', `must be an object, such as { image: 'assets/ghost.png', height: 1.65 }. Got ${shown(figure)}.`);
    } else {
      unknown(figure, FIGURE_FIELDS, 'figure');
      const { image, height } = figure;
      if (typeof image !== 'string' || !/^assets\/([a-z0-9][a-z0-9._-]*\/)*[a-z0-9][a-z0-9._-]*\.(png|webp)$/.test(image) || image.split('/').includes('..')) {
        report('figure.image', `must be a .png or .webp file in the app's assets/ folder, with lowercase letters, digits, hyphens and underscores, such as 'assets/ghost.png'. Use .png for a photo with a see-through background. Got ${shown(image)}.`);
      }
      if (!(isNumber(height) && height > 0 && height <= MAX_FIGURE_HEIGHT)) {
        report('figure.height', `is needed: how tall the figure is, in metres, above 0 and up to ${MAX_FIGURE_HEIGHT}, such as 1.65. Got ${shown(height)}.`);
      }
    }
    if (model !== undefined) {
      report('figure', 'is set, and so is model. A photo figure can have parts to fall back on, but not a model.');
    }
  }

  if (settings.turnToPlayer !== undefined && typeof settings.turnToPlayer !== 'boolean') {
    report('turnToPlayer', `must be true or false. Got ${shown(settings.turnToPlayer)}.`);
  }
  const { approach } = settings;
  if (approach !== undefined && approach !== false) {
    if (!isObject(approach)) {
      report('approach', `must be { seconds: 2 }, or false for no approach. Got ${shown(approach)}.`);
    } else {
      unknown(approach, APPROACH_FIELDS, 'approach');
      if (approach.seconds !== undefined && !(isNumber(approach.seconds) && approach.seconds > 0)) {
        report('approach.seconds', `must be how long the glide takes, above 0, such as 2. Got ${shown(approach.seconds)}.`);
      }
    }
  }

  if (settings.opacity !== undefined && !(isNumber(settings.opacity) && settings.opacity > 0 && settings.opacity <= 1)) {
    report('opacity', `must be above 0 and at most 1, such as 0.5 for a ghost. Got ${shown(settings.opacity)}.`);
  }
  const { glow } = settings;
  if (glow !== undefined) {
    if (!isObject(glow)) {
      report('glow', `must be an object, such as { color: '#6f8fd6', size: 1.1 }. Got ${shown(glow)}.`);
    } else {
      unknown(glow, GLOW_FIELDS, 'glow');
      if (!(typeof glow.color === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(glow.color))) {
        report('glow.color', `is needed: the halo's color, such as '#6f8fd6'. Got ${shown(glow.color)}.`);
      }
      if (glow.size !== undefined && !(isNumber(glow.size) && glow.size > 0 && glow.size <= MAX_GLOW_SIZE)) {
        report('glow.size', `must be the halo's width in metres, above 0 and up to ${MAX_GLOW_SIZE}, such as 1.1. Got ${shown(glow.size)}.`);
      }
      if (settings.parts === undefined) {
        report('glow', 'works with parts, not with a model or a photo figure: the halo is made of shapes around the figure. Use parts, or remove glow.');
      }
    }
  }
  const { bob } = settings;
  if (bob !== undefined) {
    if (!isObject(bob)) {
      report('bob', `must be an object, such as { height: 0.08, speed: 0.2 }. Got ${shown(bob)}.`);
    } else {
      unknown(bob, BOB_FIELDS, 'bob');
      if (!(isNumber(bob.height) && bob.height > 0 && bob.height <= MAX_BOB_HEIGHT)) {
        report('bob.height', `is needed: how far she floats up and down in total, in metres, above 0 and up to ${MAX_BOB_HEIGHT}, such as 0.08. Got ${shown(bob.height)}.`);
      }
      if (bob.speed !== undefined && !(isNumber(bob.speed) && bob.speed > 0 && bob.speed <= MAX_BOB_SPEED)) {
        report('bob.speed', `must be cycles a second, above 0 and up to ${MAX_BOB_SPEED}, so the float stays slow. Such as 0.2. Got ${shown(bob.speed)}.`);
      }
    }
  }
  if (settings.flickerWhenSeen !== undefined && typeof settings.flickerWhenSeen !== 'boolean') {
    report('flickerWhenSeen', `must be true or false. Got ${shown(settings.flickerWhenSeen)}.`);
  }
  problems.push(...mirrorProblems(settings.mirror));
  problems.push(...placesProblems(settings.places));
  problems.push(...stagesProblems(settings.stages, { places: settings.places, hasMirror: settings.mirror !== undefined }));
  for (const name of ['moveWhenUnseen', 'jerkyMotion']) {
    if (settings[name] !== undefined && typeof settings[name] !== 'boolean') report(name, `must be true or false. Got ${shown(settings[name])}.`);
  }
  return problems;
}

/**
 * How tall a figure made of parts is, in metres: the top of its highest part.
 * A model's height can't be measured here, so it counts as 1.7 m.
 * @param {{ parts: WatcherPart[] | null, figure?: { height: number } | null }} settings
 * @returns {number}
 */
export function figureHeight(settings) {
  if (!settings.parts) return settings.figure ? settings.figure.height : MODEL_HEIGHT;
  return Math.max(0.3, ...settings.parts.map((part) => part.position[1] + part.size[1] / 2));
}

/** A color from '#rgb' or '#rrggbb', scaled toward black by `share` (0 to 1), as '#rrggbb'. */
function dim(color, share) {
  const hex = color.length === 4 ? `#${[...color.slice(1)].map((c) => c + c).join('')}` : color;
  const channel = (offset) => Math.round(parseInt(hex.slice(offset, offset + 2), 16) * share).toString(16).padStart(2, '0');
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

/**
 * The halo's shapes: three nested translucent ellipsoids around the figure, the outer ones dimmer, so on a
 * dark room they read as a soft glow. They fade with the figure, since it has one opacity.
 * @param {{ color: string, size: number }} glow  `size` is the outer halo's width in metres.
 * @param {number} height  The figure's height in metres.
 * @returns {WatcherPart[]}
 */
export function glowShells(glow, height) {
  return [
    { share: 0.3, across: 1, tall: 1.3 },
    { share: 0.55, across: 0.8, tall: 1.15 },
    { share: 0.9, across: 0.62, tall: 1.03 },
  ].map(({ share, across, tall }) => ({
    shape: 'sphere',
    size: [glow.size * across, height * tall, glow.size * across],
    color: dim(glow.color, share),
    position: [0, height / 2, 0],
  }));
}

/**
 * The angle between where the player looks and the watcher's chest, in radians, or null when it can't be told.
 * @param {{ x: number, y: number, z: number, w: number } | null | undefined} rotation  The view's quaternion, with −Z forward and +Y up, as orientation.getRotation() returns it.
 * @param {Ground | null} player  Where the player stands. null counts as the calibration spot.
 * @param {Vec3} position  Where her feet are.
 * @returns {number | null}
 */
export function gazeAngle(rotation, player, position) {
  const from = player && isNumber(player.x) && isNumber(player.z) ? player : ORIGIN;
  return viewAngle(rotation, [from.x, EYE_HEIGHT, from.z], [position[0], position[1] + CHEST_HEIGHT, position[2]]);
}

/** A steady pseudo-random number from 0 up to 1 for a whole number, so a recorded walk replays the same. */
const hash = (n) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * How much of her opacity is left while the flicker runs, from FLICKER_LOW to 1: smooth noise that picks a new
 * level FLICKER_SPEED times a second, under 3, so nothing flashes.
 * @param {number} seconds  Time since the watcher started.
 * @returns {number}
 */
export function flickerLevel(seconds) {
  const at = Math.max(0, seconds) * FLICKER_SPEED;
  const index = Math.floor(at);
  const level = hash(index) + (hash(index + 1) - hash(index)) * smoothstep(at - index);
  return FLICKER_LOW + (1 - FLICKER_LOW) * level;
}

/**
 * Checks the settings and fills in the defaults.
 * @param {unknown} settings
 * @returns {CheckedSettings}
 */
export function checkWatcherSettings(settings) {
  const problems = watcherProblems(settings);
  if (problems.length > 0) {
    throw new TypeError(`Watcher addon: the settings in scene.js (addons.watcher) have ${problems.length === 1 ? '1 problem' : `${problems.length} problems`}:\n${problems.map(({ where, message }) => `- ${where}: ${message}`).join('\n')}`);
  }
  const s = /** @type {WatcherSettings} */ (settings);
  return {
    position: [s.position[0], s.position[1], s.position[2]],
    parts: s.parts ? s.parts.map((part) => ({ ...part })) : null,
    model: s.model ?? null,
    turnToPlayer: s.turnToPlayer === true,
    approach: s.approach === false ? null : { seconds: s.approach?.seconds ?? DEFAULT_APPROACH_SECONDS },
    opacity: s.opacity ?? 1,
    glow: s.glow ? { color: s.glow.color, size: s.glow.size ?? 1 } : null,
    bob: s.bob ? { height: s.bob.height, speed: s.bob.speed ?? DEFAULT_BOB_SPEED } : null,
    flickerWhenSeen: s.flickerWhenSeen === true,
    figure: s.figure ? { image: s.figure.image, height: s.figure.height } : null,
    moveWhenUnseen: s.moveWhenUnseen === true,
    jerkyMotion: s.jerkyMotion === true,
    mirror: s.mirror ? normalizeMirror(s.mirror, s.position) : null,
    stages: s.stages ? sortStages(s.stages) : null,
    places: s.places ? Object.fromEntries(Object.entries(s.places).map(([name, place]) => [name, [...place]])) : {},
  };
}

/**
 * An angle in (−π, π].
 * @param {number} angle
 */
export function wrapAngle(angle) {
  const turned = angle - 2 * Math.PI * Math.floor((angle + Math.PI) / (2 * Math.PI));
  return turned === -Math.PI ? Math.PI : turned;
}

/**
 * The yaw that faces from one point to another on the floor: 0 faces +z, and
 * a positive yaw turns toward +x, as a rotation about +y does. null when the
 * points are the same.
 * @param {Vec3} from
 * @param {Ground} to
 * @returns {number | null}
 */
export function yawToward(from, to) {
  const dx = to.x - from[0];
  const dz = to.z - from[2];
  if (Math.hypot(dx, dz) < 1e-6) return null;
  return Math.atan2(dx, dz);
}

/**
 * Turns toward a yaw along the shorter way round, by at most `rate × seconds`.
 * @param {number} yaw
 * @param {number} target
 * @param {number} seconds
 * @param {number} [rate]  Radians per second.
 */
export function turnToward(yaw, target, seconds, rate = MAX_TURN_RATE) {
  const difference = wrapAngle(target - yaw);
  const step = Math.max(0, rate * seconds);
  if (Math.abs(difference) <= step) return wrapAngle(target);
  return wrapAngle(yaw + Math.sign(difference) * step);
}

/**
 * Starts and stops with speed 0: 3t² − 2t³, clamped to 0 to 1.
 * @param {number} t
 */
export function smoothstep(t) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/**
 * @typedef {object} ApproachPlan
 * @property {Vec3} from
 * @property {Vec3} to  STOP_DISTANCE from the player, on the line between them, or `from` when already that close.
 * @property {number | null} faceYaw  The yaw that faces the player from `to`.
 * @property {number} durationMs
 */

/**
 * Where the approach goes.
 * @param {Vec3} from
 * @param {Ground} player
 * @param {number} seconds
 * @returns {ApproachPlan}
 */
export function planApproach(from, player, seconds) {
  const dx = player.x - from[0];
  const dz = player.z - from[2];
  const distance = Math.hypot(dx, dz);
  /** @type {Vec3} */
  let to = [from[0], from[1], from[2]];
  if (distance > STOP_DISTANCE) {
    const share = 1 - STOP_DISTANCE / distance;
    to = [from[0] + dx * share, from[1], from[2] + dz * share];
  }
  return { from: [from[0], from[1], from[2]], to, faceYaw: yawToward(to, player), durationMs: seconds * 1000 };
}

/**
 * Where the watcher is during the approach. Normally it glides, starting and
 * stopping slowly. With reduce motion it never moves while it can be seen: it
 * fades out in its place over the first third, then fades in at the stop point.
 * @param {ApproachPlan} plan
 * @param {number} elapsedMs
 * @param {boolean} reduceMotion
 * @returns {{ position: Vec3, opacity: number, atStop: boolean, done: boolean }}
 */
export function approachPose(plan, elapsedMs, reduceMotion) {
  const t = plan.durationMs > 0 ? Math.min(1, Math.max(0, elapsedMs / plan.durationMs)) : 1;
  const { from, to } = plan;
  if (!reduceMotion) {
    const k = smoothstep(t);
    return { position: [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k], opacity: 1, atStop: t >= 1, done: t >= 1 };
  }
  if (t < 1 / 3) return { position: [...from], opacity: 1 - smoothstep(t * 3), atStop: false, done: false };
  return { position: [...to], opacity: smoothstep((t - 1 / 3) * 1.5), atStop: true, done: t >= 1 };
}

/**
 * @typedef {object} WatcherState
 * @property {CheckedSettings} settings
 * @property {boolean} calm
 * @property {boolean} reduceMotion
 * @property {Vec3} position
 * @property {number} yaw
 * @property {number} opacity  The fade of the approach, from 0 to 1. The setting `opacity` and the flicker multiply it in the pose.
 * @property {number} clock  Seconds the watcher has run, for the bob and the flicker.
 * @property {number} seen  How much she is being looked at, 0 to 1, eased.
 * @property {'watching' | 'approaching' | 'arrived' | 'stopped'} phase  stopped: calm mode stopped an approach part way.
 * @property {{ plan: ApproachPlan | null, elapsed: number, reduce: boolean } | null} approach
 * @property {number | null} last  The last frame time.
 * @property {import('./core/motion.js').Walk} walk
 * @property {import('./core/stages.js').Countdown | null} countdown  Her own count of the seconds left, for the stages. null without stages.
 * @property {{ index: number, mode: 'room' | 'mirror' | 'hidden' }} stage  The stage she is at (-1 before the first), and where she is: in the room, only in the mirror, or nowhere. Without stages she is always in the room.
 */

const ORIGIN = Object.freeze({ x: 0, z: 0 });

/**
 * The watcher in its place, facing the calibration spot. With stages she is hidden until the first one.
 * @param {CheckedSettings} settings
 * @param {{ calm?: boolean, reduceMotion?: boolean, totalSeconds?: number }} [modes]  `totalSeconds` is what the stages count down from, the timer addon's seconds. Stages need it.
 * @returns {WatcherState}
 */
export function createWatcher(settings, { calm = false, reduceMotion = false, totalSeconds } = {}) {
  if (settings.stages && !(isNumber(totalSeconds) && totalSeconds > 0)) {
    throw new TypeError('Watcher addon: stages count down from the timer addon, so scene.js needs addons.timer with seconds, such as timer: { seconds: 300 }.');
  }
  return {
    settings,
    calm,
    reduceMotion,
    position: [...settings.position],
    yaw: yawToward(settings.position, ORIGIN) ?? 0,
    opacity: 1,
    clock: 0,
    seen: 0,
    walk: createWalk(),
    sinceDistance: 0,
    phase: 'watching',
    approach: null,
    last: null,
    countdown: settings.stages ? createCountdown(totalSeconds) : null,
    stage: { index: -1, mode: settings.stages ? 'hidden' : 'room' },
  };
}

/**
 * Sends her walking to a place on the floor. She glides there, or, with jerkyMotion and in view, moves in snaps. With
 * moveWhenUnseen she doesn't walk while she is in view, and with reduce motion she doesn't walk in view either.
 * Nothing happens during or after the approach.
 * @param {WatcherState} state  Changed in place.
 * @param {Vec3} position  [x, y, z] in metres.
 * @returns {boolean}  Whether she is going.
 */
export function watcherGoTo(state, position) {
  if (state.phase !== 'watching' || !isVec3(position)) return false;
  state.walk.goal = [position[0], position[1], position[2]];
  return true;
}

/**
 * Applies an event to the watcher.
 * @param {WatcherState} state  Changed in place.
 * @param {'game:ended' | 'scene:loaded' | 'calibrated' | 'calm' | 'reduceMotion'} name  calibrated is calibration:completed. calm and reduceMotion come from ui:setting-changed.
 * @param {any} [detail]  For game:ended, its detail. For calm and reduceMotion, the new value. For calibrated, game:ended and scene:loaded, `{ now }`, the time in milliseconds, which her count needs.
 * @returns {{ approached: { arrived: boolean } | null }}  What to emit as watcher:approached, if anything.
 */
export function watcherEvent(state, name, detail) {
  switch (name) {
    case 'calibrated':
      // The timer starts at the first calibration, and so does her count.
      if (state.countdown && state.countdown.startedAt === null) startCountdown(state.countdown, detail?.now ?? state.last ?? 0);
      return { approached: null };
    case 'game:ended':
      if (state.countdown) stopCountdown(state.countdown, detail?.now ?? state.last ?? 0);
      if (detail?.result === 'timeout' && state.phase === 'watching' && state.settings.approach && !state.calm && state.stage.mode === 'room') {
        state.phase = 'approaching';
        state.approach = { plan: null, elapsed: 0, reduce: state.reduceMotion };
      }
      return { approached: null };
    case 'scene:loaded': {
      // The timer starts its count again in full at a new scene, and so does she: back in her first place.
      const started = state.countdown?.startedAt !== null && state.countdown !== null;
      Object.assign(state, createWatcher(state.settings, { calm: state.calm, reduceMotion: state.reduceMotion, totalSeconds: state.countdown?.total }), { last: state.last });
      if (started) startCountdown(state.countdown, detail?.now ?? state.last ?? 0);
      return { approached: null };
    }
    case 'calm':
      state.calm = detail === true;
      if (state.calm && state.phase === 'approaching') {
        state.phase = 'stopped';
        state.approach = null;
        return { approached: { arrived: false } };
      }
      return { approached: null };
    case 'reduceMotion':
      state.reduceMotion = detail === true;
      return { approached: null };
    default:
      throw new TypeError(`watcherEvent(state, name): name is ${shown(name)}. Use game:ended, scene:loaded, calibrated, calm or reduceMotion.`);
  }
}

/**
 * Her reflection for this frame: a second figure at the image of where she is, across the mirror's plane, seen only while the
 * line from the player's eyes to it crosses the glass. In the room she is mirrored where she stands. Only in the mirror, she
 * stands where `mirror.stands` says. Hidden, there is no reflection. It looks at the player. Not a real reflection: the space
 * draws it over the scene.
 * @param {WatcherState} state
 * @param {Ground} player
 * @param {Vec3} position  Where she is, with her bob.
 * @param {number} opacity  How solid she is, before the mirror takes some off.
 * @returns {{ position: Vec3, yaw: number, opacity: number } | null}  null when the watcher has no mirror, or she is nowhere.
 */
function reflectionOf(state, player, position, opacity) {
  const { mirror } = state.settings;
  if (!mirror || state.stage.mode === 'hidden') return null;
  const inRoom = state.stage.mode === 'room';
  const image = reflectPoint(inRoom ? position : mirror.stands, mirror);
  const seen = seenInGlass(mirror, [player.x, EYE_HEIGHT, player.z], image);
  // Only in the mirror she doesn't flicker, since nobody looks at her in the room.
  const solid = inRoom ? opacity : state.opacity * state.settings.opacity;
  return { position: image, yaw: yawFrom(image, player), opacity: seen ? solid * REFLECTION_OPACITY : 0 };
}

/**
 * Puts her at the next stage when it has come and she can get there unseen: the spot she goes to, and the spot she leaves,
 * both more than 50° off the look direction. Without moveWhenUnseen and without reduce motion, she walks there instead (and
 * vanishes into a mirror at once). A stage never goes back, and a stage that is skipped (calm mode) is passed over. If calm
 * mode comes on after she is past the last stage it allows, she goes back to that stage.
 * @param {WatcherState} state  Changed in place.
 * @param {{ now: number, player: Ground, rotation: import('./core/view.js').Quaternion | null, inView: boolean }} frame
 */
function updateStage(state, { now, player, rotation, inView }) {
  const stages = state.settings.stages;
  const wanted = stageAt(stages, secondsLeft(state.countdown, now), state.calm);
  // A stage never goes back, except when calm mode is turned on after she has gone past the last stage that calm mode
  // allows: she goes back to that one, so she never stays inside the room or behind the player.
  const retreat = state.calm && wanted >= 0 && wanted < state.stage.index;
  if (wanted <= state.stage.index && !retreat) return;
  const target = resolveStage(stages[wanted], { home: state.settings.position, places: state.settings.places, player, forward: groundForward(rotation) });
  const here = state.stage.mode === 'room';
  const careful = state.settings.moveWhenUnseen || state.reduceMotion;
  const arrive = () => {
    state.stage.index = wanted;
  };
  if (target.kind !== 'place') {
    // She leaves the room. Careful, she waits until she is out of view, so she doesn't vanish in front of the player.
    if (here && careful && inView) return;
    state.stage.mode = target.kind;
    state.walk.goal = null;
    arrive();
    return;
  }
  const targetSeen = isInView(gazeAngle(rotation, player, target.position));
  if (!here) {
    // She comes from nowhere: only where the player isn't looking.
    if (targetSeen) return;
    state.position = target.position;
    state.stage.mode = 'room';
    arrive();
  } else if (careful) {
    if (inView || targetSeen) return;
    state.position = target.position;
    state.walk.goal = null;
    arrive();
  } else {
    state.walk.goal = target.position;
    arrive();
  }
}

/**
 * Moves the watcher on by one frame.
 * @param {WatcherState} state  Changed in place.
 * @param {{ now: number, player?: Ground | null, gaze?: number | null, rotation?: import('./core/view.js').Quaternion | null }} input
 *   The frame time, the player's position (or null for the calibration spot), and where the player looks: the angle between the view and her (see gazeAngle), or the view's quaternion. With neither, it can't be told, and she counts as out of view.
 * @returns {{ position: Vec3, yaw: number, opacity: number, approached: { arrived: boolean } | null, inView: boolean, tilt: number, snapped: boolean, stage: number, mode: 'room' | 'mirror' | 'hidden', reflection: { position: Vec3, yaw: number, opacity: number } | null }}
 *   `position` includes the bob, and `opacity` the setting and the flicker, and is 0 when she isn't in the room. `inView` is whether she is in the room and within 50° of the look direction.
 *   `tilt` is her head tilt in radians, and `snapped` is whether she moved in a snap this frame. `stage` is the stage she is at, and `mode` where she is.
 */
export function watcherFrame(state, { now, player = null, gaze = null, rotation = null }) {
  const dt = state.last === null ? 0 : Math.min(Math.max(now - state.last, 0), MAX_FRAME_MS);
  state.last = now;
  const seconds = dt / 1000;
  const target = player && isNumber(player.x) && isNumber(player.z) ? player : ORIGIN;
  const face = () => {
    const wanted = yawToward(state.position, target);
    if (wanted !== null) state.yaw = turnToward(state.yaw, wanted, seconds);
  };
  let approached = null;
  // The angle between the player's view and her, from the caller or from the view's quaternion.
  const lookAngle = isNumber(gaze) ? gaze : rotation ? gazeAngle(rotation, player, state.position) : null;
  // She can only be seen where she is: in the room.
  const inView = state.stage.mode === 'room' && isInView(lookAngle);
  // With moveWhenUnseen she doesn't move while she can be seen: whatever she was doing waits.
  const frozen = state.settings.moveWhenUnseen && inView;

  if (state.settings.stages && state.phase === 'watching') updateStage(state, { now, player: target, rotation, inView });

  // A walk to a place. With reduce motion she never moves while she can be seen, like moveWhenUnseen.
  const step = stepWalk(state.walk, state.position, {
    seconds,
    inView,
    frozen: inView && (state.settings.moveWhenUnseen || state.reduceMotion),
    jerky: state.settings.jerkyMotion && !state.reduceMotion,
  });
  if (state.phase === 'watching') state.position = step.position;

  if (state.phase === 'approaching' && state.approach) {
    const approach = state.approach;
    if (approach.plan === null) approach.plan = planApproach(state.position, target, state.settings.approach.seconds);
    else if (!frozen) approach.elapsed += dt;
    const pose = approachPose(approach.plan, approach.elapsed, approach.reduce);
    state.position = pose.position;
    state.opacity = pose.opacity;
    if (!approach.reduce) face();
    else if (pose.atStop && approach.plan.faceYaw !== null) state.yaw = approach.plan.faceYaw;
    if (pose.done) {
      state.phase = 'arrived';
      state.approach = null;
      state.opacity = 1;
      approached = { arrived: true };
    }
  } else {
    const turning = !state.calm && !state.reduceMotion && (state.phase === 'arrived' || (state.phase === 'watching' && state.settings.turnToPlayer));
    if (turning) face();
    state.opacity = Math.min(1, state.opacity + RECOVER_RATE * seconds);
  }

  // A photo is flat: it always faces the player, around the vertical axis, so it is never seen edge-on.
  // That's not a turn the player sees as motion, so calm mode and reduce motion don't change it.
  // With moveWhenUnseen she faces the player too: in view she is frozen, looking at them, and out of view nobody sees.
  if (state.settings.figure || state.settings.moveWhenUnseen) {
    const wanted = yawToward(state.position, target);
    if (wanted !== null) state.yaw = wanted;
  }

  const { bob, flickerWhenSeen, opacity: base } = state.settings;
  state.clock += seconds;
  // How much she is looked at eases in and out, so the flicker never starts or stops with a pop.
  const looked = isNumber(lookAngle) && lookAngle <= SEEN_ANGLE ? 1 : 0;
  state.seen += Math.sign(looked - state.seen) * Math.min(Math.abs(looked - state.seen), SEEN_RATE * seconds);
  const flickers = flickerWhenSeen && !state.reduceMotion && !state.calm;
  const flicker = flickers ? 1 - state.seen * (1 - flickerLevel(state.clock)) : 1;
  const bobbing = bob && !state.reduceMotion ? (bob.height / 2) * Math.sin(2 * Math.PI * bob.speed * state.clock) : 0;
  const position = [state.position[0], state.position[1] + bobbing, state.position[2]];
  // Hidden, or only in the mirror, she isn't in the room at all.
  const appears = state.stage.mode === 'room' ? 1 : 0;
  // How far she is from the player, a few times a second, while she is in the room.
  state.sinceDistance += dt;
  let distance = null;
  if (state.sinceDistance >= DISTANCE_EVERY_MS) {
    state.sinceDistance = 0;
    if (appears) distance = Math.round(Math.hypot(state.position[0] - target.x, state.position[2] - target.z) * 100) / 100;
  }
  return {
    distance,
    reflection: reflectionOf(state, target, position, state.opacity * base * flicker),
    position,
    yaw: state.yaw,
    opacity: state.opacity * base * flicker * appears,
    approached,
    inView,
    tilt: tiltAt(state.clock, state.walk.tilt),
    snapped: step.snapped,
    stage: state.stage.index,
    mode: state.stage.mode,
  };
}
