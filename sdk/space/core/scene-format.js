// The scene format: what an app's scene.js exports, its defaults, and
// validateScene(), which reports every problem with where it is and how to
// fix it. Pure, so the scene check can run it in Node.

import { SHAPES } from './shapes.js';
import { checkAtmosphereFields, checkLookExtras, checkRoomMaterials } from './atmosphere-format.js';

/**
 * @typedef {[number, number, number]} Vec3  [x, y, z]: metres for positions and sizes, degrees for rotations.
 */

/**
 * What an app's `scene.js` exports as `scene`.
 * @typedef {object} SceneFile
 * @property {string} [title]  The app's name, for the start screen.
 * @property {string} [notice]  A one-line content notice for the start screen, such as 'Contains a ghost, darkness and a countdown.'
 * @property {boolean} [calmMode]  True when the start screen offers calm mode.
 * @property {boolean} [walking]  True when the player walks, so seated play shows the hold-to-walk button.
 * @property {Record<string, object>} [addons]  Addons to switch on, each with its settings, such as `{ timer: { seconds: 600 } }`. An addon's settings can have `optional: { label, default }`, which adds a toggle to the start screen, such as `{ timer: { seconds: 600, optional: { label: 'Pressure mode', default: false } } }`.
 * @property {Endings} [endings]  The words on the end screen, for every scene. A scene's own `endings` replace these.
 * @property {SceneEntry[]} scenes  At least one. The first one loads first.
 */

/**
 * The words on the end screen, and how long to wait before it shows.
 * @typedef {object} Endings
 * @property {Ending} [win]  When the game ends with endGame('win').
 * @property {Ending} [lose]  When it ends with endGame('lose').
 * @property {Ending} [timeout]  When the timer addon runs out of time.
 * @property {number} [delaySeconds]  Seconds to wait after the game ends before the end screen shows, from 0 to 60. Input is blocked meanwhile. Default 0.
 */

/**
 * @typedef {object} Ending
 * @property {string} [title]  Such as 'You got out'. Default: the end screen's own title for that result.
 * @property {string} [text]  A line under the title, such as 'The door swings open.'
 */

/**
 * One space, such as a room or a Fire Drill scenario.
 * @typedef {object} SceneEntry
 * @property {string} id  kebab-case and unique in the app, such as 'kitchen-fire'.
 * @property {string} title  Shown in the scenario menu, such as 'Kitchen fire'.
 * @property {PlainRoom | ModelRoom} room
 * @property {string} [background]  A color such as '#101018', or a 360° image such as 'assets/sky.jpg' (.jpg, or .webp for transparency). Default '#000000'.
 * @property {Lighting} [lighting]  Default: a soft light from all sides and one from above.
 * @property {import('./atmosphere-format.js').Atmosphere} [atmosphere]  Fog, ambient light, vignette and grain.
 * @property {import('./atmosphere-format.js').PlacedLight[]} [lights]  Point and spot lights that can flicker and cast one shadow. Without `lighting`, they replace the default light.
 * @property {import('./atmosphere-format.js').ParticleEmitter[]} [particles]  Dust, embers, smoke and spray.
 * @property {number} [reach]  How far away, in metres, the player can target objects. Default 3.
 * @property {SceneObject[]} [objects]
 * @property {SceneSound[]} [sounds]
 * @property {Endings} [endings]  This scene's end screen words. For each result, its title and text replace the app's, and what it leaves out comes from the app's. Its delaySeconds replaces the app's.
 */

/**
 * A box-shaped room, centered on the spot where the player calibrates, with the floor at y = 0.
 * @typedef {object} PlainRoom
 * @property {Vec3} size  [width, height, depth] in metres, such as [4, 2.6, 4].
 * @property {string} [wallColor]  '#rrggbb'. Also used for the ceiling.
 * @property {string} [floorColor]  '#rrggbb'.
 * @property {{ walls?: import('./materials.js').MaterialSpec, floor?: import('./materials.js').MaterialSpec, ceiling?: import('./materials.js').MaterialSpec }} [materials]  How the surfaces look, such as `{ walls: { texture: 'wallpaper' }, floor: { texture: 'floorboards' } }`. A surface with a texture ignores wallColor and floorColor.
 * @property {Furniture[]} [furniture]  Things that are part of the room, such as a table or a rug. They can't be targeted.
 */

/**
 * A piece of furniture in a plain room: a built-in shape or a model.
 * @typedef {object} Furniture
 * @property {'box' | 'cylinder' | 'sphere' | 'plane'} [shape]  A built-in shape, centered on its position. See SceneObject.
 * @property {Vec3} [size]  A shape's [x, y, z] in metres.
 * @property {string} [color]  A shape's color, '#rrggbb'. Default grey.
 * @property {string} [model]  Such as 'assets/sofa.glb', instead of a shape.
 * @property {import('./materials.js').MaterialSpec} [material]  A shape's look, instead of `color`: `{ texture: 'wood', roughness: 0.6 }`.
 * @property {import('./atmosphere-format.js').Glow} [glow]  A soft halo, such as `{ color: '#ffb347', size: 0.5 }`.
 * @property {Vec3} position
 * @property {Vec3} [rotation]  Degrees around x, y and z.
 * @property {number | Vec3} [scale]  Models only.
 */

/**
 * A room from a .glb file, such as a phone scan of a real room.
 * @typedef {object} ModelRoom
 * @property {string} model  Such as 'assets/my-room.glb'.
 * @property {[number, number]} bounds  [width, depth] in metres of the floor the player may walk on, centered on the origin.
 * @property {Vec3} [position]  Moves the model, so the calibration spot is at [0, 0, 0] and the floor at y = 0.
 * @property {Vec3} [rotation]  Degrees, so the wall the player faces when calibrating is ahead (−Z).
 * @property {number | Vec3} [scale]
 */

/**
 * @typedef {object} Lighting
 * @property {number} [ambient]  Soft light from all directions. 1 is normal, 0 is none. Default 1.
 * @property {SceneLight[]} [lights]
 */

/**
 * @typedef {object} SceneLight
 * @property {'point' | 'directional'} type  A point light shines from its position in every direction. A directional light shines from its position toward the origin, like the sun.
 * @property {Vec3} position
 * @property {string} [color]  '#rrggbb'. Default white.
 * @property {number} [intensity]  1 is normal, 0.5 dim, 2 bright. Default 1.
 */

/**
 * An object in the space: a model, a built-in shape, or, with neither, a
 * hotspot, which is an invisible box with a small marker.
 * @typedef {object} SceneObject
 * @property {string} id  kebab-case and unique in the scene, such as 'brass-key'.
 * @property {string} [model]  Such as 'assets/brass-key.glb'.
 * @property {'box' | 'cylinder' | 'sphere' | 'plane'} [shape]  A built-in shape instead of a model, so an app works before it has model files. A cylinder stands along y. A plane has one size of 0, across its flat side, and shows from both sides.
 * @property {Vec3} [size]  A shape's or a hotspot's [x, y, z] in metres, such as [0.4, 0.3, 0.2], or [1.2, 0, 0.8] for a plane lying flat. A model's size comes from its file.
 * @property {string} [color]  A shape's color, '#rrggbb'. Default grey.
 * @property {import('./materials.js').MaterialSpec} [material]  A shape's look, instead of `color`: `{ texture: 'wood', roughness: 0.6 }`.
 * @property {import('./atmosphere-format.js').Glow} [glow]  A soft halo at the object's center, such as `{ color: '#ffb347', size: 0.5 }`.
 * @property {Vec3} position  Where the model's origin goes, or the center of the shape or hotspot, in metres from the calibration spot. Shapes and hotspots turn and swing about their center.
 * @property {Vec3} [rotation]  Degrees around x, y and z, such as [0, 90, 0] for a quarter turn to the left.
 * @property {number | Vec3} [scale]  Models and hotspots only.
 * @property {boolean} [hidden]  Starts hidden, until main.js calls show(id).
 * @property {Abilities} [abilities]
 */

/**
 * What the player can do with an object.
 * @typedef {object} Abilities
 * @property {true} [pickUp]  The player can pick it up (hold) and carry it.
 * @property {{ accepts: string[], hint: string }} [accept]  Takes one of these held objects at once, such as a lock taking a key. The hint shows when the player offers anything else.
 * @property {{ items: string[], seconds: number, sweep?: boolean, wrongHint: string }} [use]  Used over time with one of these held objects: the player keeps pinching (or pressing) while aiming at it, for `seconds` in total. With `sweep`, the wrist must also move. The wrongHint shows when the player tries another object.
 * @property {{ steps: number, axis?: 'x' | 'y' | 'z' }} [turn]  Turns one step per tap, through `steps` positions, around its own axis. Default axis 'z'.
 * @property {{ angle?: number, axis?: 'x' | 'y' | 'z', slide?: Vec3, locked?: boolean, hint?: string }} [open]  Opens once: swings by `angle` degrees around its origin (default 90, axis 'y'), or slides by `slide` metres, like a drawer. A locked object shows its hint instead, until main.js calls open(id).
 * @property {{ text: string }} [clue]  Shows its text when tapped. main.js can change it with setText(id, text).
 * @property {{ distance?: number, hint: string }} [pull]  The player pinches it and pulls toward themselves (touch: presses and drags down). It then emits object:pulled and moves `distance` metres toward the player (default 0.3). With `open` too, pulling opens it, and `distance` isn't used. A tap shows the hint.
 */

/**
 * A sound. Every sound has a caption, shown whenever it plays, so apps work with the sound off.
 * @typedef {object} SceneSound
 * @property {string} id  kebab-case and unique in the scene, such as 'lock-click'.
 * @property {string} file  Such as 'assets/lock-click.mp3'. `.mp3`, `.wav` and `.ogg` are accepted. Safari can't play `.ogg`.
 * @property {string} caption  Such as 'A lock clicks'.
 * @property {string} [at]  The id of the object the sound comes from, or 'watcher' when the scene has the watcher addon: the sound then follows her, panned in 3D (HRTF).
 * @property {boolean} [loop]
 * @property {boolean} [autoplay]  Plays when the scene loads.
 * @property {number} [volume]  0 to 1. Default 1.
 */

/**
 * @typedef {object} SceneProblem
 * @property {string} where  The scene, the object or sound, and the field, such as 'scene "kitchen", object "fire", abilities.use.items[0]'.
 * @property {string} message  What's wrong and how to fix it.
 */

/** Values the SDK uses when scene.js leaves a field out. */
export const DEFAULTS = Object.freeze({
  background: '#000000',
  wallColor: '#d9d4ca',
  floorColor: '#7d6e5d',
  reach: 3,
  ambient: 1,
  lightColor: '#ffffff',
  lightIntensity: 1,
  openAngle: 90,
  openAxis: 'y',
  turnAxis: 'z',
  pullDistance: 0.3,
  volume: 1,
  shapeColor: '#9a958c',
});

/** The lights a scene gets when it has no `lighting`. */
export const DEFAULT_LIGHTS = Object.freeze([
  Object.freeze({ type: 'directional', position: Object.freeze([1, 3, 2]), intensity: 1 }),
]);

export const ABILITY_NAMES = Object.freeze(['pickUp', 'accept', 'use', 'turn', 'open', 'clue', 'pull']);

/** The farthest an object may be pulled, in metres. */
export const MAX_PULL_DISTANCE = 2;

/** The results an ending can be written for: how the game ended. The timer addon ends it with 'timeout'. */
export const ENDING_RESULTS = Object.freeze(['win', 'lose', 'timeout']);

/** The longest wait before the end screen, in seconds. */
export const MAX_ENDING_DELAY = 60;

const FIELDS = {
  file: ['title', 'notice', 'calmMode', 'walking', 'addons', 'endings', 'scenes'],
  scene: ['id', 'title', 'room', 'background', 'lighting', 'atmosphere', 'lights', 'particles', 'reach', 'objects', 'sounds', 'endings'],
  endings: ['win', 'lose', 'timeout', 'delaySeconds'],
  ending: ['title', 'text'],
  plainRoom: ['size', 'wallColor', 'floorColor', 'materials', 'furniture'],
  modelRoom: ['model', 'bounds', 'position', 'rotation', 'scale'],
  furniture: ['shape', 'size', 'color', 'material', 'glow', 'model', 'position', 'rotation', 'scale'],
  lighting: ['ambient', 'lights'],
  light: ['type', 'position', 'color', 'intensity'],
  object: ['id', 'model', 'shape', 'size', 'color', 'material', 'glow', 'position', 'rotation', 'scale', 'hidden', 'abilities'],
  accept: ['accepts', 'hint'],
  use: ['items', 'seconds', 'sweep', 'wrongHint'],
  turn: ['steps', 'axis'],
  open: ['angle', 'axis', 'slide', 'locked', 'hint'],
  clue: ['text'],
  pull: ['distance', 'hint'],
  sound: ['id', 'file', 'caption', 'at', 'loop', 'autoplay', 'volume'],
};

const ASSET_TYPES = {
  model: { extensions: ['.glb'], fix: 'Export the model as binary glTF (.glb).' },
  image: { extensions: ['.jpg', '.jpeg', '.webp'], fix: 'Use JPEG, or WebP only when the image needs transparency.' },
  sound: { extensions: ['.mp3', '.wav', '.ogg'], fix: 'Convert the sound to MP3, WAV or OGG. Safari can\'t play OGG, so prefer MP3 or WAV.' },
};

const AXES = ['x', 'y', 'z'];
const PLAYER_RADIUS = 0.3;
const EYE_HEIGHT = 1.5;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/**
 * True for a kebab-case id, such as 'brass-key'.
 * @param {unknown} value
 */
export const isId = (value) => typeof value === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);

/**
 * True for a '#rgb' or '#rrggbb' color.
 * @param {unknown} value
 */
export const isColor = (value) => typeof value === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);

/** A short, readable version of a value for messages. */
function shown(value) {
  if (value === undefined) return 'nothing';
  if (typeof value === 'function') return 'a function';
  let text;
  try {
    text = JSON.stringify(value);
  } catch {
    text = undefined;
  }
  if (text === undefined) return String(value);
  return text.length > 40 ? `${text.slice(0, 37)}...` : text;
}

const at = (base, field) => (base ? `${base}, ${field}` : field);

/** 'a', 'a and b', 'a, b and c'. */
function listWords(words) {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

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

/** ' Did you mean "x"?' for a near miss, or ''. */
function suggest(name, candidates) {
  const lower = String(name).toLowerCase();
  let best = null;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const distance = editDistance(lower, candidate.toLowerCase());
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  const limit = Math.max(1, Math.min(2, Math.floor(lower.length / 3)));
  return best !== null && bestDistance <= limit ? ` Did you mean "${best}"?` : '';
}

/**
 * Checks an app's scene and returns every problem found. An empty list means
 * the scene is valid.
 * @param {unknown} scene  What scene.js exports as `scene`.
 * @param {object} [options]
 * @param {(path: string) => boolean} [options.fileExists]  Says whether a path such as 'assets/key.glb' exists, relative to the app folder. Without it, files aren't looked up.
 * @param {string[]} [options.addonNames]  The addons that exist. Without it, addon names aren't checked.
 * @returns {SceneProblem[]}
 */
export function validateScene(scene, { fileExists, addonNames } = {}) {
  /** @type {SceneProblem[]} */
  const problems = [];
  const report = (where, message) => problems.push({ where, message });

  const unknownFields = (value, allowed, base) => {
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) {
        report(at(base, key), `"${key}" isn't a field here.${suggest(key, allowed)} Fields here: ${allowed.join(', ')}.`);
      }
    }
  };
  const checkBoolean = (value, where) => {
    if (typeof value !== 'boolean') report(where, `must be true or false. Got ${shown(value)}.`);
  };
  const checkText = (value, where, example) => {
    if (!isText(value)) report(where, `must be some text, such as ${example}. Got ${shown(value)}.`);
  };
  const checkColor = (value, where) => {
    if (!isColor(value)) report(where, `must be a color such as '#d9d4ca'. Got ${shown(value)}.`);
  };
  const checkVec3 = (value, where, { example = '[0, 1, -1.5]', unit = 'in metres', positive = false, nonZero = false } = {}) => {
    const numbers = Array.isArray(value) && value.length === 3 && value.every(isNumber);
    if (!numbers) {
      report(where, `must be [x, y, z], three numbers ${unit}, such as ${example}. Got ${shown(value)}.`);
    } else if (positive && !value.every((n) => n > 0)) {
      report(where, `must have three numbers above 0, such as ${example}. Got ${shown(value)}.`);
    } else if (nonZero && value.every((n) => n === 0)) {
      report(where, `must move the object, so at least one number must not be 0, such as ${example}.`);
    }
  };
  const checkScale = (value, where) => {
    if (isNumber(value)) {
      if (value <= 0) report(where, `must be above 0, such as 1 for the model's own size. Got ${shown(value)}.`);
    } else {
      checkVec3(value, where, { example: '[1, 1, 1]', unit: '(one per axis)', positive: true });
    }
  };
  const checkAsset = (value, where, kind) => {
    const { extensions, fix } = ASSET_TYPES[kind];
    const example = `'assets/brass-key${extensions[0]}'`;
    if (typeof value !== 'string' || value === '') {
      report(where, `must be a path in the app's assets/ folder, such as ${example}. Got ${shown(value)}.`);
      return;
    }
    if (!value.startsWith('assets/') || value.includes('\\') || value.split('/').some((part) => part === '..' || part === '.' || part === '')) {
      report(where, `"${value}" must be a path in the app's assets/ folder, such as ${example}, with forward slashes and no ".." in it.`);
      return;
    }
    if (!value.split('/').every((part) => /^[a-z0-9][a-z0-9._-]*$/.test(part))) {
      report(where, `"${value}" may only use lowercase letters, digits, hyphens and dots, such as ${example}, so it loads the same on GitHub Pages as on your computer.`);
      return;
    }
    const dot = value.lastIndexOf('.');
    const extension = dot > value.lastIndexOf('/') ? value.slice(dot) : '';
    if (!extensions.includes(extension)) {
      report(where, `"${value}" must be ${listWords(extensions).replace(' and ', ' or ')}. ${fix}`);
      return;
    }
    if (fileExists && !fileExists(value)) {
      report(where, `"${value}" doesn't exist. Add the file to the app's assets/ folder, or fix the path. File names must match exactly, including capitals.`);
    }
  };
  const listOf = (value, where, example) => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) {
      report(where, `must be a list, such as ${example}. Got ${shown(value)}.`);
      return [];
    }
    return value;
  };
  /** Checks the words on the end screen, for the whole app (base '') or for one scene. */
  const checkEndings = (endings, base) => {
    const example = "{ win: { title: 'You got out', text: 'The door swings open.' }, delaySeconds: 3 }";
    if (!isObject(endings)) {
      report(at(base, 'endings'), `must be an object, such as ${example}. Got ${shown(endings)}.`);
      return;
    }
    unknownFields(endings, FIELDS.endings, at(base, 'endings'));
    for (const result of ENDING_RESULTS) {
      const ending = endings[result];
      if (ending === undefined) continue;
      const where = at(base, `endings.${result}`);
      if (!isObject(ending)) {
        report(where, `must be an object with a title and some text, such as { title: 'You got out', text: 'The door swings open.' }. Got ${shown(ending)}.`);
        continue;
      }
      unknownFields(ending, FIELDS.ending, where);
      if (ending.title === undefined && ending.text === undefined) {
        report(where, "needs a title, some text, or both, such as { title: 'You got out' }. Without one, the end screen uses its own title.");
      }
      if (ending.title !== undefined) checkText(ending.title, at(base, `endings.${result}.title`), "'You got out'");
      if (ending.text !== undefined) checkText(ending.text, at(base, `endings.${result}.text`), "'The door swings open.'");
    }
    const delay = endings.delaySeconds;
    if (delay !== undefined && !(isNumber(delay) && delay >= 0 && delay <= MAX_ENDING_DELAY)) {
      report(at(base, 'endings.delaySeconds'), `must be a number of seconds from 0 to ${MAX_ENDING_DELAY}, such as 3, to wait before the end screen. Got ${shown(delay)}.`);
    }
  };
  const checkShapeSize = (shape, size, where) => {
    const example = shape === 'plane' ? '[1.2, 0, 0.8] for a rug, or [0.6, 0.4, 0] for a picture facing ahead' : '[0.4, 0.3, 0.2]';
    if (!(Array.isArray(size) && size.length === 3 && size.every(isNumber))) {
      report(where, `is needed for a ${shape}: [x, y, z] in metres, such as ${example}. Got ${shown(size)}.`);
    } else if (shape === 'plane') {
      if (size.filter((n) => n === 0).length !== 1 || size.some((n) => n < 0)) {
        report(where, `must have exactly one 0, across the plane's flat side, and two sizes above 0, such as ${example}. Got ${shown(size)}.`);
      }
    } else if (!size.every((n) => n > 0)) {
      report(where, `must have three sizes above 0, such as ${example}. A flat shape is a plane. Got ${shown(size)}.`);
    }
  };
  /**
   * Checks how an object or a piece of furniture looks: a model, a shape, or,
   * for an object, neither, which makes it a hotspot.
   */
  const checkLook = (item, base, furniture) => {
    const { model, shape } = item;
    if (model !== undefined && shape !== undefined) {
      report(at(base, 'shape'), 'is set, and so is model. Use one: a .glb model, or a built-in shape.');
      return;
    }
    if (shape !== undefined) {
      if (typeof shape !== 'string' || !SHAPES.includes(/** @type {any} */ (shape))) {
        report(at(base, 'shape'), `${typeof shape === 'string' ? `"${shape}" isn't a shape.${suggest(shape, SHAPES)}` : `must be a shape name. Got ${shown(shape)}.`} Shapes are ${listWords([...SHAPES])}.`);
      } else {
        checkShapeSize(shape, item.size, at(base, 'size'));
      }
      if (item.color !== undefined) checkColor(item.color, at(base, 'color'));
      if (item.scale !== undefined) report(at(base, 'scale'), "is only for models. A shape's size sets its dimensions.");
      return;
    }
    if (item.color !== undefined) report(at(base, 'color'), 'is only for shapes. A model has its own colors, and a hotspot is invisible.');
    if (model !== undefined) {
      checkAsset(model, at(base, 'model'), 'model');
      if (item.size !== undefined) {
        report(at(base, 'size'), 'is only for shapes and hotspots. A model gets its size from its file; use scale to change it.');
      }
    } else if (furniture) {
      report(base, "needs a shape, such as { shape: 'box', size: [1.2, 0.75, 0.7], position: [0, 0.375, -1.4] }, or a model.");
    } else if (item.size === undefined) {
      report(at(base, 'size'), "is needed: this object has no model or shape, so it's a hotspot, an invisible box. Give it a size: [width, height, depth] in metres, such as [0.4, 0.3, 0.1]. For something visible, add a shape, such as shape: 'box'.");
    } else {
      checkVec3(item.size, at(base, 'size'), { example: '[0.4, 0.3, 0.1]', unit: '(width, height and depth in metres)', positive: true });
    }
    if (item.scale !== undefined) checkScale(item.scale, at(base, 'scale'));
  };

  /** The helpers atmosphere-format.js uses, so its messages read like the rest. */
  const extras = { report, unknownFields, checkColor, checkBoolean, checkVec3, checkAsset, shown, at, suggest };

  if (!isObject(scene)) {
    report('scene', `scene.js must export scene as an object, such as: export const scene = { scenes: [ ... ] }. Got ${shown(scene)}.`);
    return problems;
  }

  unknownFields(scene, FIELDS.file, '');
  if (scene.title !== undefined) checkText(scene.title, 'title', "'Fire Drill'");
  if (scene.notice !== undefined) checkText(scene.notice, 'notice', "'Contains a ghost, darkness and a countdown.'");
  if (scene.calmMode !== undefined) checkBoolean(scene.calmMode, 'calmMode');
  if (scene.walking !== undefined) checkBoolean(scene.walking, 'walking');
  if (scene.endings !== undefined) checkEndings(scene.endings, '');

  if (scene.addons !== undefined) {
    if (!isObject(scene.addons)) {
      report('addons', `must be an object of addon names and their settings, such as { timer: { seconds: 600 } }. Got ${shown(scene.addons)}.`);
    } else {
      for (const [name, settings] of Object.entries(scene.addons)) {
        if (addonNames && !addonNames.includes(name)) {
          report(`addons.${name}`, `"${name}" isn't an addon.${suggest(name, addonNames)} Addons: ${addonNames.join(', ') || 'none yet'}.`);
        }
        if (!isObject(settings)) report(`addons.${name}`, `must be an object of settings, such as { } for none. Got ${shown(settings)}.`);
      }
    }
  }

  if (!Array.isArray(scene.scenes) || scene.scenes.length === 0) {
    report('scenes', `needs a list with at least one scene, such as scenes: [{ id: 'hall', title: 'The hall', room: { size: [4, 2.6, 4] } }]. Got ${shown(scene.scenes)}.`);
    return problems;
  }

  const sceneIds = new Set();
  scene.scenes.forEach((entry, index) => {
    if (!isObject(entry)) {
      report(`scenes[${index}]`, `must be an object with an id, a title and a room, such as { id: 'hall', title: 'The hall', room: { size: [4, 2.6, 4] } }. Got ${shown(entry)}.`);
      return;
    }
    const base = isId(entry.id) ? `scene "${entry.id}"` : `scenes[${index}]`;
    unknownFields(entry, FIELDS.scene, base);
    if (!isId(entry.id)) {
      report(at(base, 'id'), `must be a kebab-case id: lowercase letters and digits joined by hyphens, such as 'kitchen-fire'. Got ${shown(entry.id)}.`);
    } else if (sceneIds.has(entry.id)) {
      report(at(base, 'id'), `Two scenes have the id "${entry.id}". Each scene needs its own id.`);
    } else {
      sceneIds.add(entry.id);
    }
    if (!isText(entry.title)) report(at(base, 'title'), `needs a title, which the scenario menu shows, such as 'Kitchen fire'. Got ${shown(entry.title)}.`);
    if (entry.endings !== undefined) checkEndings(entry.endings, base);

    // Room
    const room = entry.room;
    if (!isObject(room) || (room.size === undefined && room.model === undefined)) {
      report(at(base, 'room'), `needs { size: [width, height, depth] } for a plain room, or { model, bounds } for a room model. Got ${shown(room)}.`);
    } else if (room.size !== undefined && room.model !== undefined) {
      report(at(base, 'room'), 'has both size and model. Use size for a plain room, or model and bounds for a room model, such as a phone scan.');
    } else if (room.size !== undefined) {
      unknownFields(room, FIELDS.plainRoom, at(base, 'room'));
      checkVec3(room.size, at(base, 'room.size'), { example: '[4, 2.6, 4]', unit: '(width, height and depth in metres)', positive: true });
      if (Array.isArray(room.size) && room.size.length === 3 && room.size.every(isNumber)) {
        const [width, height, depth] = room.size;
        if (width <= 2 * PLAYER_RADIUS || depth <= 2 * PLAYER_RADIUS) {
          report(at(base, 'room.size'), `width and depth must be more than ${2 * PLAYER_RADIUS} m, so the player has room to stand inside the walls. Got ${shown(room.size)}.`);
        } else if (height <= EYE_HEIGHT) {
          report(at(base, 'room.size'), `height must be more than the eye height of ${EYE_HEIGHT} m, or the camera ends up above the ceiling. Got ${shown(room.size)}.`);
        }
      }
      if (room.wallColor !== undefined) checkColor(room.wallColor, at(base, 'room.wallColor'));
      if (room.floorColor !== undefined) checkColor(room.floorColor, at(base, 'room.floorColor'));
      if (room.materials !== undefined) checkRoomMaterials(extras, room.materials, at(base, 'room.materials'));
      listOf(room.furniture, at(base, 'room.furniture'), "[{ shape: 'box', size: [1.2, 0.75, 0.7], position: [0, 0.375, -1.4] }]").forEach((item, k) => {
        const itemBase = at(base, `room.furniture[${k}]`);
        if (!isObject(item)) {
          report(itemBase, `must be an object, such as { shape: 'box', size: [1.2, 0.75, 0.7], position: [0, 0.375, -1.4] }. Got ${shown(item)}.`);
          return;
        }
        for (const key of Object.keys(item)) {
          if (key === 'id' || key === 'abilities' || key === 'hidden') {
            report(at(itemBase, key), "isn't a furniture field. Furniture is part of the room and can't be targeted; to give it an id or abilities, make it an object in objects.");
          } else if (!FIELDS.furniture.includes(key)) {
            report(at(itemBase, key), `"${key}" isn't a field here.${suggest(key, FIELDS.furniture)} Fields here: ${FIELDS.furniture.join(', ')}.`);
          }
        }
        checkLook(item, itemBase, true);
        checkLookExtras(extras, item, itemBase);
        if (item.position === undefined) {
          report(at(itemBase, 'position'), 'is needed: [x, y, z] in metres from the calibration spot. A shape is centered on it, such as [0, 0.375, -1.4] for a table 0.75 m tall.');
        } else {
          checkVec3(item.position, at(itemBase, 'position'), { example: '[0, 0.375, -1.4]' });
        }
        if (item.rotation !== undefined) checkVec3(item.rotation, at(itemBase, 'rotation'), { example: '[0, 90, 0]', unit: 'in degrees' });
      });
    } else {
      unknownFields(room, FIELDS.modelRoom, at(base, 'room'));
      checkAsset(room.model, at(base, 'room.model'), 'model');
      const bounds = room.bounds;
      if (!(Array.isArray(bounds) && bounds.length === 2 && bounds.every(isNumber))) {
        report(at(base, 'room.bounds'), `needs [width, depth] in metres: the floor the player may walk on, centered on the calibration spot, such as [3.2, 2.8]. Got ${shown(bounds)}.`);
      } else if (bounds.some((n) => n <= 2 * PLAYER_RADIUS)) {
        report(at(base, 'room.bounds'), `width and depth must be more than ${2 * PLAYER_RADIUS} m, so the player has room to stand. Got ${shown(bounds)}.`);
      }
      if (room.position !== undefined) checkVec3(room.position, at(base, 'room.position'));
      if (room.rotation !== undefined) checkVec3(room.rotation, at(base, 'room.rotation'), { example: '[0, 90, 0]', unit: 'in degrees' });
      if (room.scale !== undefined) checkScale(room.scale, at(base, 'room.scale'));
    }

    if (entry.background !== undefined) {
      if (typeof entry.background === 'string' && entry.background.startsWith('#')) checkColor(entry.background, at(base, 'background'));
      else checkAsset(entry.background, at(base, 'background'), 'image');
    }

    if (entry.lighting !== undefined) {
      const lighting = entry.lighting;
      if (!isObject(lighting)) {
        report(at(base, 'lighting'), `must be an object, such as { ambient: 0.6, lights: [{ type: 'point', position: [0, 2.4, 0] }] }. Got ${shown(lighting)}.`);
      } else {
        unknownFields(lighting, FIELDS.lighting, at(base, 'lighting'));
        if (lighting.ambient !== undefined && !(isNumber(lighting.ambient) && lighting.ambient >= 0)) {
          report(at(base, 'lighting.ambient'), `must be 0 or more: 1 is normal, 0 is none. Got ${shown(lighting.ambient)}.`);
        }
        listOf(lighting.lights, at(base, 'lighting.lights'), "[{ type: 'point', position: [0, 2.4, 0] }]").forEach((light, k) => {
          const where = at(base, `lighting.lights[${k}]`);
          if (!isObject(light)) {
            report(where, `must be an object, such as { type: 'point', position: [0, 2.4, 0] }. Got ${shown(light)}.`);
            return;
          }
          unknownFields(light, FIELDS.light, where);
          if (light.type !== 'point' && light.type !== 'directional') report(`${where}.type`, `must be 'point' or 'directional'. Got ${shown(light.type)}.`);
          checkVec3(light.position, `${where}.position`, { example: '[0, 2.4, 0]' });
          if (light.color !== undefined) checkColor(light.color, `${where}.color`);
          if (light.intensity !== undefined && !(isNumber(light.intensity) && light.intensity >= 0)) {
            report(`${where}.intensity`, `must be 0 or more: 1 is normal, 0.5 dim, 2 bright. Got ${shown(light.intensity)}.`);
          }
        });
      }
    }

    if (entry.reach !== undefined && !(isNumber(entry.reach) && entry.reach > 0)) {
      report(at(base, 'reach'), `must be a distance in metres above 0, such as 3. Got ${shown(entry.reach)}.`);
    }

    // Objects: ids first, so references can be checked in any order.
    const objects = listOf(entry.objects, at(base, 'objects'), "[{ id: 'brass-key', model: 'assets/brass-key.glb', position: [0, 1, -1] }]");
    /** @type {Map<string, any>} */
    const byId = new Map();
    objects.forEach((object, k) => {
      if (!isObject(object) || !isId(object.id)) return;
      if (byId.has(object.id)) report(at(base, `objects[${k}]`), `has the id "${object.id}", like an object before it. Each object in a scene needs its own id.`);
      else byId.set(object.id, object);
    });
    const objectList = () => {
      const ids = [...byId.keys()];
      if (ids.length === 0) return 'This scene has no objects with valid ids.';
      return `Objects here: ${ids.slice(0, 12).join(', ')}${ids.length > 12 ? ', ...' : ''}.`;
    };
    const checkItems = (list, path, objectBase, selfId) => {
      if (!Array.isArray(list) || list.length === 0) {
        report(at(objectBase, path), `must list the ids of objects the player can bring here, such as ['brass-key']. Got ${shown(list)}.`);
        return [];
      }
      const seen = new Set();
      list.forEach((item, k) => {
        const where = at(objectBase, `${path}[${k}]`);
        if (typeof item !== 'string') {
          report(where, `must be an object id, such as 'brass-key'. Got ${shown(item)}.`);
        } else if (seen.has(item)) {
          report(where, `lists "${item}" twice. Remove one.`);
        } else if (item === selfId) {
          report(where, `"${item}" is this object. List the objects the player brings to it.`);
        } else if (!byId.has(item)) {
          report(where, `"${item}" isn't an object in this scene.${suggest(item, [...byId.keys()])} ${objectList()}`);
        } else {
          const abilities = byId.get(item).abilities;
          if (!(isObject(abilities) && abilities.pickUp === true)) {
            report(where, `"${item}" can't be picked up, so the player can't bring it. Add abilities: { pickUp: true } to "${item}", or remove it from this list.`);
          }
        }
        seen.add(item);
      });
      return list;
    };

    objects.forEach((object, index) => {
      if (!isObject(object)) {
        report(at(base, `objects[${index}]`), `must be an object with an id and a position, such as { id: 'brass-key', model: 'assets/brass-key.glb', position: [0, 1, -1] }. Got ${shown(object)}.`);
        return;
      }
      const objectBase = at(base, isId(object.id) ? `object "${object.id}"` : `objects[${index}]`);
      unknownFields(object, FIELDS.object, objectBase);
      if (!isId(object.id)) {
        report(at(objectBase, 'id'), `must be a kebab-case id: lowercase letters and digits joined by hyphens, such as 'brass-key'. Got ${shown(object.id)}.`);
      }
      checkLook(object, objectBase, false);
      checkLookExtras(extras, object, objectBase);
      if (object.position === undefined) {
        report(at(objectBase, 'position'), 'is needed: [x, y, z] in metres from the calibration spot, such as [0, 1, -1.5] for 1.5 m ahead and 1 m up.');
      } else {
        checkVec3(object.position, at(objectBase, 'position'));
      }
      if (object.rotation !== undefined) checkVec3(object.rotation, at(objectBase, 'rotation'), { example: '[0, 90, 0]', unit: 'in degrees' });
      if (object.hidden !== undefined) checkBoolean(object.hidden, at(objectBase, 'hidden'));
      if (object.abilities === undefined) return;

      const abilities = object.abilities;
      if (!isObject(abilities)) {
        report(at(objectBase, 'abilities'), `must be an object of abilities, such as { pickUp: true }. Got ${shown(abilities)}.`);
        return;
      }
      if (Object.keys(abilities).length === 0) report(at(objectBase, 'abilities'), 'is empty. Add an ability, such as pickUp: true, or remove abilities.');
      for (const name of Object.keys(abilities)) {
        if (!ABILITY_NAMES.includes(name)) {
          report(at(objectBase, `abilities.${name}`), `"${name}" isn't an ability.${suggest(name, ABILITY_NAMES)} Abilities are ${listWords(ABILITY_NAMES)}.`);
        }
      }
      const section = (name, example) => {
        const value = abilities[name];
        if (value === undefined) return null;
        if (!isObject(value)) {
          report(at(objectBase, `abilities.${name}`), `must be an object, such as ${example}. Got ${shown(value)}.`);
          return null;
        }
        unknownFields(value, FIELDS[name], at(objectBase, `abilities.${name}`));
        return value;
      };
      const where = (path) => at(objectBase, `abilities.${path}`);

      if (abilities.pickUp !== undefined && abilities.pickUp !== true) {
        report(where('pickUp'), `must be true. Remove it if the object stays in place. Got ${shown(abilities.pickUp)}.`);
      }
      const accept = section('accept', "{ accepts: ['brass-key'], hint: 'It needs a key.' }");
      const accepted = accept ? checkItems(accept.accepts, 'abilities.accept.accepts', objectBase, object.id) : [];
      if (accept && !isText(accept.hint)) {
        report(where('accept.hint'), `is needed: the hint shown when the player offers the wrong object, such as 'It needs a key.' Got ${shown(accept.hint)}.`);
      }
      const use = section('use', "{ items: ['extinguisher'], seconds: 4, wrongHint: 'Use the extinguisher.' }");
      if (use) {
        const items = checkItems(use.items, 'abilities.use.items', objectBase, object.id);
        if (!(isNumber(use.seconds) && use.seconds > 0)) {
          report(where('use.seconds'), `must be how many seconds of use it takes, above 0, such as 4. Got ${shown(use.seconds)}.`);
        }
        if (use.sweep !== undefined) checkBoolean(use.sweep, where('use.sweep'));
        if (!isText(use.wrongHint)) {
          report(where('use.wrongHint'), `is needed: the hint shown when the player tries the wrong object, such as 'Use the extinguisher.' Got ${shown(use.wrongHint)}.`);
        }
        for (const item of items) {
          if (typeof item === 'string' && accepted.includes(item)) {
            report(where('use.items'), `"${item}" is in both accept.accepts and use.items. An object is either accepted at once or used over time, so keep it in one list.`);
          }
        }
      }
      const turn = section('turn', '{ steps: 10 }');
      if (turn) {
        if (!(Number.isInteger(turn.steps) && turn.steps >= 2 && turn.steps <= 360)) {
          report(where('turn.steps'), `must be a whole number of positions from 2 to 360, such as 10 for a dial with ten numbers. Got ${shown(turn.steps)}.`);
        }
        if (turn.axis !== undefined && !AXES.includes(turn.axis)) report(where('turn.axis'), `must be 'x', 'y' or 'z'. Got ${shown(turn.axis)}.`);
      }
      const open = section('open', '{ } for a door that swings 90°, or { slide: [0, 0, 0.3] } for a drawer');
      if (open) {
        if (open.angle !== undefined && open.slide !== undefined) {
          report(where('open'), 'has both angle and slide. Use angle for a door or lid that swings, or slide for a drawer.');
        }
        if (open.angle !== undefined && !(isNumber(open.angle) && open.angle !== 0 && Math.abs(open.angle) <= 360)) {
          report(where('open.angle'), `must be degrees from -360 to 360, other than 0, such as 90 or -90. Got ${shown(open.angle)}.`);
        }
        if (open.axis !== undefined && !AXES.includes(open.axis)) report(where('open.axis'), `must be 'x', 'y' or 'z'. Got ${shown(open.axis)}.`);
        if (open.slide !== undefined) checkVec3(open.slide, where('open.slide'), { example: '[0, 0, 0.3]', nonZero: true });
        if (open.locked !== undefined) checkBoolean(open.locked, where('open.locked'));
        if (open.locked === true && !isText(open.hint)) {
          report(where('open.hint'), `is needed, because the object is locked: it's shown when the player tries to open it, such as 'Locked. Maybe a key fits.' Got ${shown(open.hint)}.`);
        } else if (open.hint !== undefined && open.locked !== true) {
          report(where('open.hint'), 'is only shown while the object is locked. Add locked: true, or remove the hint.');
        }
      }
      const clue = section('clue', "{ text: 'The year the house was built: 1887.' }");
      if (clue && !isText(clue.text)) report(where('clue.text'), `is needed: the text shown when the player taps the object. Got ${shown(clue.text)}.`);
      const pull = section('pull', "{ distance: 0.3, hint: 'Pinch it and pull it toward you.' }");
      if (pull) {
        if (pull.distance !== undefined && !(isNumber(pull.distance) && pull.distance > 0 && pull.distance <= MAX_PULL_DISTANCE)) {
          report(where('pull.distance'), `must be how far it moves toward the player, in metres, above 0 and up to ${MAX_PULL_DISTANCE}, such as 0.3. Got ${shown(pull.distance)}.`);
        }
        if (!isText(pull.hint)) {
          report(where('pull.hint'), `is needed: the hint shown when the player taps the object instead of pulling it, such as 'Pinch it and pull it toward you.' Got ${shown(pull.hint)}.`);
        }
        if (abilities.pickUp === true) {
          report(where('pull'), "can't go with pickUp: a hold would both pick the object up and start the pull. Remove one.");
        }
        if (abilities.turn !== undefined) {
          report(where('pull'), "can't go with turn: a hold would both twist and pull the object. Remove one.");
        }
      }
    });

    checkAtmosphereFields(extras, entry, base, byId);

    // Sounds
    const soundIds = new Set();
    listOf(entry.sounds, at(base, 'sounds'), "[{ id: 'lock-click', file: 'assets/lock-click.mp3', caption: 'A lock clicks' }]").forEach((sound, index) => {
      if (!isObject(sound)) {
        report(at(base, `sounds[${index}]`), `must be an object with an id, a file and a caption, such as { id: 'lock-click', file: 'assets/lock-click.mp3', caption: 'A lock clicks' }. Got ${shown(sound)}.`);
        return;
      }
      const soundBase = at(base, isId(sound.id) ? `sound "${sound.id}"` : `sounds[${index}]`);
      unknownFields(sound, FIELDS.sound, soundBase);
      if (!isId(sound.id)) {
        report(at(soundBase, 'id'), `must be a kebab-case id, such as 'lock-click'. Got ${shown(sound.id)}.`);
      } else if (soundIds.has(sound.id)) {
        report(at(base, `sounds[${index}]`), `has the id "${sound.id}", like a sound before it. Each sound in a scene needs its own id.`);
      } else {
        soundIds.add(sound.id);
      }
      checkAsset(sound.file, at(soundBase, 'file'), 'sound');
      if (!isText(sound.caption)) {
        report(at(soundBase, 'caption'), `is needed: a short text shown whenever the sound plays, such as 'A lock clicks', so the app works with the sound off. Got ${shown(sound.caption)}.`);
      }
      // A sound can also come from a figure an addon adds: the watcher's is 'watcher'. It follows her.
      const actorIds = isObject(scene.addons) && isObject(scene.addons.watcher) ? ['watcher'] : [];
      if (sound.at !== undefined && !byId.has(sound.at) && !actorIds.includes(sound.at)) {
        report(at(soundBase, 'at'), `must be the id of an object in this scene, which the sound comes from${actorIds.length > 0 ? `, or ${actorIds.map((id) => `'${id}'`).join(' or ')}, the figure that addon adds` : ''}. Got ${shown(sound.at)}.${typeof sound.at === 'string' ? suggest(sound.at, [...byId.keys(), ...actorIds]) : ''} ${objectList()}`);
      }
      if (sound.loop !== undefined) checkBoolean(sound.loop, at(soundBase, 'loop'));
      if (sound.autoplay !== undefined) checkBoolean(sound.autoplay, at(soundBase, 'autoplay'));
      if (sound.volume !== undefined && !(isNumber(sound.volume) && sound.volume >= 0 && sound.volume <= 1)) {
        report(at(soundBase, 'volume'), `must be from 0 to 1, such as 0.5. Got ${shown(sound.volume)}.`);
      }
    });
  });

  return problems;
}

/**
 * Turns problems into one readable block, one line per problem.
 * @param {SceneProblem[]} problems
 * @returns {string}
 */
export function formatProblems(problems) {
  const count = problems.length === 1 ? '1 problem' : `${problems.length} problems`;
  return [`scene.js has ${count}:`, ...problems.map(({ where, message }) => `- ${where}: ${message}`)].join('\n');
}
