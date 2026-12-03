// Tests for the scene format: valid scenes pass, and each kind of problem is
// reported with where it is and how to fix it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateScene, formatProblems, isId, isColor, ABILITY_NAMES } from '../sdk/space/core/scene-format.js';
import { SHAPES } from '../sdk/space/core/shapes.js';

/** An escape room: one plain room, every ability except use, sounds and addons. */
function escapeRoom() {
  return {
    title: 'Escape room',
    notice: 'Contains a ghost, darkness and a countdown. No gore and no jump scares.',
    calmMode: true,
    walking: false,
    addons: { timer: { seconds: 600 }, watcher: { corner: 'back-left' } },
    scenes: [{
      id: 'locked-room',
      title: 'The locked room',
      room: { size: [4, 2.6, 4], wallColor: '#3a3440', floorColor: '#2b2420' },
      background: '#000000',
      lighting: { ambient: 0.4, lights: [{ type: 'point', position: [0, 2.4, 0], color: '#ffd9a0', intensity: 0.8 }] },
      reach: 2.5,
      objects: [
        { id: 'brass-key', model: 'assets/brass-key.glb', position: [1.2, 0.8, -1.5], hidden: true, abilities: { pickUp: true } },
        { id: 'chest', model: 'assets/chest.glb', position: [-1.4, 0, -1.5], rotation: [0, 30, 0], abilities: { accept: { accepts: ['brass-key'], hint: 'It needs a key.' } } },
        { id: 'drawer', model: 'assets/drawer.glb', position: [1.6, 0.6, -1.6], abilities: { open: { slide: [0, 0, 0.3] } } },
        { id: 'dial', model: 'assets/dial.glb', position: [0, 1.4, -1.95], scale: 0.5, abilities: { turn: { steps: 10 } } },
        { id: 'door', model: 'assets/door.glb', position: [-0.45, 0, 1.95], abilities: { open: { angle: -90, locked: true, hint: 'Locked. The chest may help.' } } },
        { id: 'portrait', position: [0, 1.6, 1.95], size: [0.5, 0.7, 0.1], abilities: { clue: { text: 'Painted in 1887.' } } },
      ],
      sounds: [
        { id: 'whisper', file: 'assets/whisper.mp3', caption: 'Someone whispers', at: 'portrait', volume: 0.6 },
        { id: 'wind', file: 'assets/wind.mp3', caption: 'Wind howls outside', loop: true, autoplay: true },
      ],
    }],
  };
}

/** Fire Drill: two scenarios, a scanned room, and the use ability with sweep. */
function fireDrill() {
  return {
    title: 'Fire Drill',
    walking: true,
    scenes: [
      {
        id: 'kitchen-fire',
        title: 'Kitchen fire',
        room: { model: 'assets/kitchen-scan.glb', bounds: [3.6, 3], position: [0.2, -0.05, 0.4], rotation: [0, 90, 0] },
        background: 'assets/evening.jpg',
        objects: [
          { id: 'extinguisher', model: 'assets/extinguisher.glb', position: [1.2, 0, -1], abilities: { pickUp: true } },
          { id: 'fire-blanket', model: 'assets/fire-blanket.glb', position: [1.4, 1, -1], abilities: { pickUp: true } },
          {
            id: 'pan-fire', model: 'assets/pan-fire.glb', position: [-1, 0.9, -1.4],
            abilities: {
              accept: { accepts: ['fire-blanket'], hint: 'Smother it, or use the extinguisher.' },
              use: { items: ['extinguisher'], seconds: 4, sweep: true, wrongHint: 'Use the extinguisher, and sweep.' },
            },
          },
          { id: 'exit-sign', position: [0, 2.1, 1.9], size: [0.4, 0.2, 0.1], abilities: { clue: { text: 'Exit this way.' } } },
        ],
        sounds: [{ id: 'alarm', file: 'assets/alarm.mp3', caption: 'Fire alarm ringing', loop: true, autoplay: true }],
      },
      {
        id: 'office',
        title: 'Office evacuation',
        room: { size: [8, 3, 6] },
        objects: [{ id: 'exit-door', model: 'assets/exit-door.glb', position: [0, 0, 2.9], abilities: { open: {} } }],
      },
    ],
  };
}

const ADDONS = ['timer', 'watcher'];

/** The messages reported at one place. */
const at = (problems, where) => problems.filter((problem) => problem.where === where).map((problem) => problem.message);

/** Asserts exactly one problem at `where`, matching `pattern`. */
function expectOne(scene, where, pattern, options = {}) {
  const problems = validateScene(scene, options);
  const messages = at(problems, where);
  assert.equal(messages.length, 1, `Expected one problem at ${where}. Got:\n${formatProblems(problems)}`);
  assert.match(messages[0], pattern);
  return problems;
}

test('a valid escape room and a valid two-scene Fire Drill have no problems', () => {
  const exists = () => true;
  assert.deepEqual(validateScene(escapeRoom(), { fileExists: exists, addonNames: ADDONS }), []);
  assert.deepEqual(validateScene(fireDrill(), { fileExists: exists, addonNames: ADDONS }), []);
  assert.deepEqual(validateScene(fireDrill()), []);
});

test('the scene must be an object with at least one scene', () => {
  for (const value of [undefined, null, [], 'scene']) {
    const problems = validateScene(value);
    assert.equal(problems.length, 1);
    assert.equal(problems[0].where, 'scene');
    assert.match(problems[0].message, /must export scene as an object/);
  }
  expectOne({ scenes: [] }, 'scenes', /at least one scene/);
  expectOne({}, 'scenes', /at least one scene/);
});

test('unknown fields are reported, with the closest known name', () => {
  const scene = escapeRoom();
  scene.scene = [];
  scene.scenes[0].objects[0].positon = [0, 0, 0];
  scene.scenes[0].room.wallcolor = '#ffffff';
  expectOne(scene, 'scene', /"scene" isn't a field here\. Did you mean "scenes"\?/);
  expectOne(scene, 'scene "locked-room", object "brass-key", positon', /Did you mean "position"\?/);
  expectOne(scene, 'scene "locked-room", room, wallcolor', /Did you mean "wallColor"\?/);
});

test('scene ids are kebab-case and unique, and every scene has a title', () => {
  const scene = fireDrill();
  scene.scenes[1].id = 'kitchen-fire';
  delete scene.scenes[1].title;
  scene.scenes.push({ id: 'Bad Id', title: 'x', room: { size: [3, 2.5, 3] } });
  const problems = validateScene(scene);
  assert.match(at(problems, 'scene "kitchen-fire", id')[0], /Two scenes have the id "kitchen-fire"/);
  assert.match(at(problems, 'scene "kitchen-fire", title')[0], /needs a title, which the scenario menu shows/);
  assert.match(at(problems, 'scenes[2], id')[0], /kebab-case/);
  assert.equal(isId('brass-key'), true);
  for (const bad of ['Brass-key', 'brass_key', 'brass--key', '-key', '', 7]) assert.equal(isId(bad), false, String(bad));
});

test('a room is either a plain room or a room model with bounds', () => {
  const scene = fireDrill();
  scene.scenes[1].room = { size: [4, 2.6, 4], model: 'assets/room.glb' };
  expectOne(scene, 'scene "office", room', /has both size and model/);
  scene.scenes[1].room = {};
  expectOne(scene, 'scene "office", room', /needs \{ size: \[width, height, depth\] \} for a plain room, or \{ model, bounds \}/);
  scene.scenes[1].room = { size: [0.5, 2.6, 4] };
  expectOne(scene, 'scene "office", room.size', /more than 0\.6 m/);
  scene.scenes[1].room = { size: [4, 1.4, 4] };
  expectOne(scene, 'scene "office", room.size', /eye height of 1\.5 m/);
  scene.scenes[1].room = { size: [4, 2.6] };
  expectOne(scene, 'scene "office", room.size', /three numbers/);
  scene.scenes[1].room = { model: 'assets/room.glb' };
  expectOne(scene, 'scene "office", room.bounds', /needs \[width, depth\] in metres/);
  scene.scenes[1].room = { model: 'assets/room.glb', bounds: [3, 0.5], scale: 0 };
  expectOne(scene, 'scene "office", room.bounds', /more than 0\.6 m/);
  expectOne(scene, 'scene "office", room.scale', /must be above 0/);
});

test('objects need an id and a position, and hotspots need a size', () => {
  const scene = escapeRoom();
  const objects = scene.scenes[0].objects;
  delete objects[0].position;
  objects[5].size = undefined;
  delete objects[5].size;
  objects[2].size = [1, 1, 1];
  objects.push({ id: 'chest', model: 'assets/chest.glb', position: [0, 0, 0] });
  objects.push({ id: 'Lamp', position: [0, 0, 0], size: [0.1, 0.1, 0] });
  const problems = validateScene(scene);
  assert.match(at(problems, 'scene "locked-room", object "brass-key", position')[0], /is needed: \[x, y, z\] in metres/);
  assert.match(at(problems, 'scene "locked-room", object "portrait", size')[0], /it's a hotspot, an invisible box/);
  assert.match(at(problems, 'scene "locked-room", object "drawer", size')[0], /only for shapes and hotspots/);
  assert.match(at(problems, 'scene "locked-room", objects[6]')[0], /has the id "chest", like an object before it/);
  assert.match(at(problems, 'scene "locked-room", objects[7], id')[0], /kebab-case/);
  assert.match(at(problems, 'scene "locked-room", objects[7], size')[0], /three numbers above 0/);
});

test('unknown and malformed abilities are reported', () => {
  const scene = escapeRoom();
  const objects = scene.scenes[0].objects;
  objects[0].abilities = { pickup: true };
  objects[1].abilities = {};
  objects[2].abilities = { pickUp: 'yes' };
  objects[3].abilities = 'turn';
  const problems = validateScene(scene);
  assert.match(at(problems, 'scene "locked-room", object "brass-key", abilities.pickup')[0], /isn't an ability\. Did you mean "pickUp"\? Abilities are pickUp, accept, use, turn, open, clue and pull\./);
  assert.match(at(problems, 'scene "locked-room", object "chest", abilities')[0], /is empty/);
  assert.match(at(problems, 'scene "locked-room", object "drawer", abilities.pickUp')[0], /must be true/);
  assert.match(at(problems, 'scene "locked-room", object "dial", abilities')[0], /must be an object of abilities/);
  assert.deepEqual([...ABILITY_NAMES], ['pickUp', 'accept', 'use', 'turn', 'open', 'clue', 'pull']);
});

test('accept lists objects in the scene that can be picked up, and needs a hint', () => {
  const scene = escapeRoom();
  const chest = scene.scenes[0].objects[1];
  chest.abilities.accept = { accepts: ['brass-kye', 'dial', 'chest', 'brass-key', 'brass-key'] };
  const problems = validateScene(scene);
  const where = 'scene "locked-room", object "chest", abilities.accept';
  assert.match(at(problems, `${where}.accepts[0]`)[0], /"brass-kye" isn't an object in this scene\. Did you mean "brass-key"\? Objects here: brass-key, chest/);
  assert.match(at(problems, `${where}.accepts[1]`)[0], /"dial" can't be picked up.*Add abilities: \{ pickUp: true \} to "dial"/);
  assert.match(at(problems, `${where}.accepts[2]`)[0], /is this object/);
  assert.deepEqual(at(problems, `${where}.accepts[3]`), []);
  assert.match(at(problems, `${where}.accepts[4]`)[0], /twice/);
  assert.match(at(problems, `${where}.hint`)[0], /the hint shown when the player offers the wrong object/);
  chest.abilities.accept = { accepts: [], hint: 'x' };
  expectOne(scene, `${where}.accepts`, /must list the ids of objects/);
});

test('use needs items, seconds and a wrong hint, and an item is either accepted or used', () => {
  const scene = fireDrill();
  const fire = scene.scenes[0].objects[2];
  const where = 'scene "kitchen-fire", object "pan-fire", abilities.use';
  fire.abilities.use = { items: ['extinguisher', 'fire-blanket'], seconds: 0, sweep: 'yes', wrongHint: '' };
  const problems = validateScene(scene);
  assert.match(at(problems, `${where}.items`)[0], /"fire-blanket" is in both accept\.accepts and use\.items/);
  assert.match(at(problems, `${where}.seconds`)[0], /how many seconds of use it takes, above 0/);
  assert.match(at(problems, `${where}.sweep`)[0], /true or false/);
  assert.match(at(problems, `${where}.wrongHint`)[0], /the hint shown when the player tries the wrong object/);
  fire.abilities.use = { items: ['exit-sign'], seconds: 4, wrongHint: 'x', time: 4 };
  const more = validateScene(scene);
  assert.match(at(more, `${where}.items[0]`)[0], /"exit-sign" can't be picked up/);
  assert.match(at(more, `${where}, time`)[0], /isn't a field here/);
});

test('turn, open and clue settings are checked', () => {
  const scene = escapeRoom();
  const [, , drawer, dial, door, portrait] = scene.scenes[0].objects;
  const base = 'scene "locked-room", object';
  dial.abilities.turn = { steps: 1, axis: 'w' };
  drawer.abilities.open = { slide: [0, 0, 0.3], angle: 90 };
  door.abilities.open = { locked: true };
  portrait.abilities.clue = {};
  let problems = validateScene(scene);
  assert.match(at(problems, `${base} "dial", abilities.turn.steps`)[0], /whole number of positions from 2 to 360/);
  assert.match(at(problems, `${base} "dial", abilities.turn.axis`)[0], /'x', 'y' or 'z'/);
  assert.match(at(problems, `${base} "drawer", abilities.open`)[0], /has both angle and slide/);
  assert.match(at(problems, `${base} "door", abilities.open.hint`)[0], /is needed, because the object is locked/);
  assert.match(at(problems, `${base} "portrait", abilities.clue.text`)[0], /is needed/);
  drawer.abilities.open = { slide: [0, 0, 0] };
  door.abilities.open = { angle: 0, hint: 'Locked.' };
  problems = validateScene(scene);
  assert.match(at(problems, `${base} "drawer", abilities.open.slide`)[0], /at least one number must not be 0/);
  assert.match(at(problems, `${base} "door", abilities.open.angle`)[0], /other than 0/);
  assert.match(at(problems, `${base} "door", abilities.open.hint`)[0], /only shown while the object is locked/);
});

test('sounds can be .mp3, .wav or .ogg files, and nothing else', () => {
  const scene = escapeRoom();
  const sounds = scene.scenes[0].sounds;
  sounds[0].file = 'assets/whisper.wav';
  sounds[1].file = 'assets/wind.ogg';
  sounds.push({ id: 'hum', file: 'assets/hum.mp3', caption: 'A low hum' });
  assert.deepEqual(validateScene(scene, { fileExists: () => true }), []);
  for (const file of ['assets/wind.flac', 'assets/wind.m4a', 'assets/wind']) {
    sounds[1].file = file;
    expectOne(scene, 'scene "locked-room", sound "wind", file', /must be \.mp3, \.wav or \.ogg\. Convert the sound to MP3, WAV or OGG\./);
  }
  // A .wav that doesn't exist is still reported, like any other file.
  sounds[1].file = 'assets/wind.wav';
  const missing = validateScene(scene, { fileExists: (path) => path !== 'assets/wind.wav' });
  assert.deepEqual(missing.map((problem) => problem.where), ['scene "locked-room", sound "wind", file']);
  assert.match(missing[0].message, /"assets\/wind\.wav" doesn't exist/);
});

test('sounds need a caption and a sound file, and play from an object that exists', () => {
  const scene = escapeRoom();
  const sounds = scene.scenes[0].sounds;
  delete sounds[0].caption;
  sounds[0].at = 'portrait-2';
  sounds[1].file = 'assets/wind.flac';
  sounds[1].volume = 2;
  sounds.push({ id: 'wind', file: 'assets/wind.mp3', caption: 'Wind' });
  const problems = validateScene(scene);
  assert.match(at(problems, 'scene "locked-room", sound "whisper", caption')[0], /so the app works with the sound off/);
  assert.match(at(problems, 'scene "locked-room", sound "whisper", at')[0], /Did you mean "portrait"\?/);
  assert.match(at(problems, 'scene "locked-room", sound "wind", file')[0], /must be \.mp3, \.wav or \.ogg\. Convert the sound to MP3, WAV or OGG\./);
  assert.match(at(problems, 'scene "locked-room", sound "wind", volume')[0], /from 0 to 1/);
  assert.match(at(problems, 'scene "locked-room", sounds[2]')[0], /like a sound before it/);
});

test('asset paths stay in assets/, use safe names and the right types, and must exist when checked', () => {
  const scene = escapeRoom();
  const [key, chest, drawer, dial] = scene.scenes[0].objects;
  const base = 'scene "locked-room", object';
  key.model = 'models/brass-key.glb';
  chest.model = 'assets/Old Chest.glb';
  drawer.model = 'assets/../drawer.glb';
  dial.model = 'assets/dial.gltf';
  const problems = validateScene(scene);
  assert.match(at(problems, `${base} "brass-key", model`)[0], /must be a path in the app's assets\/ folder/);
  assert.match(at(problems, `${base} "chest", model`)[0], /lowercase letters, digits, hyphens and dots/);
  assert.match(at(problems, `${base} "drawer", model`)[0], /no "\.\." in it/);
  assert.match(at(problems, `${base} "dial", model`)[0], /must be \.glb\. Export the model as binary glTF/);

  const missing = validateScene(escapeRoom(), { fileExists: (path) => path !== 'assets/door.glb' });
  assert.deepEqual(missing.map((problem) => problem.where), ['scene "locked-room", object "door", model']);
  assert.match(missing[0].message, /"assets\/door\.glb" doesn't exist/);
});

test('backgrounds are colors or .jpg and .webp images, and lights are checked', () => {
  const scene = fireDrill();
  scene.scenes[0].background = 'assets/evening.png';
  scene.scenes[1].background = '#12';
  scene.scenes[1].lighting = { ambient: -1, lights: [{ type: 'spot', position: [0, 2, 0], intensity: -2 }, 'sun'] };
  const problems = validateScene(scene);
  assert.match(at(problems, 'scene "kitchen-fire", background')[0], /must be \.jpg, \.jpeg or \.webp/);
  assert.match(at(problems, 'scene "office", background')[0], /must be a color/);
  assert.match(at(problems, 'scene "office", lighting.ambient')[0], /must be 0 or more/);
  assert.match(at(problems, 'scene "office", lighting.lights[0].type')[0], /'point' or 'directional'/);
  assert.match(at(problems, 'scene "office", lighting.lights[0].intensity')[0], /must be 0 or more/);
  assert.match(at(problems, 'scene "office", lighting.lights[1]')[0], /must be an object/);
  assert.equal(isColor('#abc'), true);
  assert.equal(isColor('#a1b2c3'), true);
  assert.equal(isColor('red'), false);
});

test('addons must be known, when the names are given, and have settings objects', () => {
  const scene = escapeRoom();
  scene.addons = { timr: { seconds: 60 }, watcher: true };
  const problems = validateScene(scene, { addonNames: ADDONS });
  assert.match(at(problems, 'addons.timr')[0], /"timr" isn't an addon\. Did you mean "timer"\? Addons: timer, watcher\./);
  assert.match(at(problems, 'addons.watcher')[0], /must be an object of settings/);
  assert.deepEqual(at(validateScene(scene), 'addons.timr'), []);
});

test('top-level fields have the right types', () => {
  const scene = escapeRoom();
  scene.title = '';
  scene.calmMode = 'yes';
  scene.walking = 1;
  const problems = validateScene(scene);
  assert.match(at(problems, 'title')[0], /must be some text/);
  assert.match(at(problems, 'calmMode')[0], /true or false/);
  assert.match(at(problems, 'walking')[0], /true or false/);
});

test('formatProblems lists each problem on its own line', () => {
  const text = formatProblems([{ where: 'scene "a", object "b", position', message: 'is needed.' }, { where: 'scenes', message: 'needs a list.' }]);
  assert.equal(text, 'scene.js has 2 problems:\n- scene "a", object "b", position: is needed.\n- scenes: needs a list.');
  assert.match(formatProblems([{ where: 'x', message: 'y' }]), /^scene\.js has 1 problem:/);
});

/** A room built only from shapes: no model files at all. */
function shapesOnly() {
  return {
    title: 'Shapes only',
    scenes: [{
      id: 'workshop',
      title: 'The workshop',
      room: {
        size: [4, 2.6, 4],
        furniture: [
          { shape: 'box', size: [1.2, 0.75, 0.7], position: [0, 0.375, -1.4], color: '#6b4f36' },
          { shape: 'plane', size: [1.6, 0, 1.1], position: [0, 0.005, 0] },
          { shape: 'cylinder', size: [0.4, 1.8, 0.4], position: [1.7, 0.9, -1.7], rotation: [0, 45, 0] },
          { model: 'assets/sofa.glb', position: [-1.4, 0, 1.2], scale: 0.9 },
        ],
      },
      objects: [
        { id: 'ball', shape: 'sphere', size: [0.14, 0.14, 0.14], color: '#2f6fd6', position: [0, 0.82, -1.4], abilities: { pickUp: true } },
        { id: 'bin', shape: 'cylinder', size: [0.3, 0.4, 0.3], position: [1.2, 0.2, 1.2], abilities: { accept: { accepts: ['ball'], hint: 'The bin takes the ball.' } } },
        { id: 'lever', shape: 'box', size: [0.3, 0.05, 0.04], position: [-1, 1.5, -1.96], abilities: { turn: { steps: 4 } } },
        { id: 'hatch', shape: 'box', size: [0.6, 0.05, 0.6], position: [0, 2.57, 0], abilities: { open: { slide: [0.6, 0, 0], locked: true, hint: 'Find the code first.' } } },
        { id: 'poster', shape: 'plane', size: [0, 0.5, 0.4], position: [1.99, 1.5, -0.6], abilities: { clue: { text: 'Turn the lever twice.' } } },
        { id: 'puddle', shape: 'plane', size: [0.5, 0, 0.5], position: [-1, 0.006, 0], abilities: { use: { items: ['ball'], seconds: 2, wrongHint: 'Use the ball.' } } },
        { id: 'note', position: [-1.97, 1.5, -0.5], size: [0.04, 0.3, 0.4], scale: 1.5, abilities: { clue: { text: 'A hotspot still works.' } } },
      ],
      sounds: [{ id: 'hum', file: 'assets/hum.mp3', caption: 'A low hum', at: 'lever' }],
    }],
  };
}

test('objects and furniture can be built-in shapes, and a scene needs no model files', () => {
  assert.deepEqual(validateScene(shapesOnly(), { fileExists: () => true }), []);
  assert.deepEqual([...SHAPES], ['box', 'cylinder', 'sphere', 'plane']);
  const files = [];
  validateScene(shapesOnly(), { fileExists: (path) => files.push(path) > 0 });
  assert.deepEqual(files, ['assets/sofa.glb', 'assets/hum.mp3'], 'only real files are looked up');
});

test('a shape is a known shape with a size, and color and scale are checked', () => {
  const scene = shapesOnly();
  const [ball, bin, lever, hatch, poster] = scene.scenes[0].objects;
  const base = 'scene "workshop", object';
  ball.shape = 'sphear';
  bin.size = [0.3, 0, 0.3];
  lever.color = 'red';
  hatch.scale = 2;
  delete poster.size;
  const problems = validateScene(scene);
  assert.match(at(problems, `${base} "ball", shape`)[0], /"sphear" isn't a shape\. Did you mean "sphere"\? Shapes are box, cylinder, sphere and plane\./);
  assert.match(at(problems, `${base} "bin", size`)[0], /must have three sizes above 0.*A flat shape is a plane/);
  assert.match(at(problems, `${base} "lever", color`)[0], /must be a color/);
  assert.match(at(problems, `${base} "hatch", scale`)[0], /is only for models\. A shape's size sets its dimensions/);
  assert.match(at(problems, `${base} "poster", size`)[0], /is needed for a plane: \[x, y, z\] in metres, such as \[1\.2, 0, 0\.8\] for a rug/);
});

test('a plane has exactly one size of 0', () => {
  for (const size of [[1, 1, 1], [1, 0, 0], [0, 0, 0], [1, -1, 0]]) {
    const scene = shapesOnly();
    scene.scenes[0].objects[4].size = size;
    expectOne(scene, 'scene "workshop", object "poster", size', /must have exactly one 0, across the plane's flat side/);
  }
  for (const size of [[0.6, 0.4, 0], [1.2, 0, 0.8], [0, 0.5, 0.4]]) {
    const scene = shapesOnly();
    scene.scenes[0].objects[4].size = size;
    assert.deepEqual(validateScene(scene), [], JSON.stringify(size));
  }
});

test('an object is a model, a shape or a hotspot, not two of them', () => {
  const scene = shapesOnly();
  const objects = scene.scenes[0].objects;
  objects[0].model = 'assets/ball.glb';
  objects[6].color = '#ffffff';
  objects.push({ id: 'crate', model: 'assets/crate.glb', color: '#ffffff', position: [0, 0, 0] });
  const problems = validateScene(scene);
  assert.match(at(problems, 'scene "workshop", object "ball", shape')[0], /is set, and so is model\. Use one/);
  assert.match(at(problems, 'scene "workshop", object "note", color')[0], /is only for shapes/);
  assert.match(at(problems, 'scene "workshop", object "crate", color')[0], /is only for shapes\. A model has its own colors/);
});

test('furniture is a shape or a model, has a position, and has no id or abilities', () => {
  const scene = shapesOnly();
  const furniture = scene.scenes[0].room.furniture;
  const base = 'scene "workshop", room.furniture';
  furniture[0].abilities = { pickUp: true };
  furniture[0].id = 'table';
  delete furniture[1].position;
  furniture[2].shape = 'cube';
  furniture[3].model = 'assets/Sofa.glb';
  furniture.push({ size: [1, 1, 1], position: [0, 0.5, 0] }, 'chair', { shape: 'box', size: [1, 1, 1], position: [0, 0.5, 0], scale: 2, colour: '#000000' });
  const problems = validateScene(scene);
  assert.match(at(problems, `${base}[0], abilities`)[0], /Furniture is part of the room and can't be targeted.*make it an object in objects/);
  assert.match(at(problems, `${base}[0], id`)[0], /make it an object in objects/);
  assert.match(at(problems, `${base}[1], position`)[0], /is needed: \[x, y, z\]/);
  assert.match(at(problems, `${base}[2], shape`)[0], /"cube" isn't a shape/);
  assert.match(at(problems, `${base}[3], model`)[0], /lowercase letters/);
  assert.match(at(problems, `${base}[4]`)[0], /needs a shape, such as \{ shape: 'box'/);
  assert.match(at(problems, `${base}[5]`)[0], /must be an object/);
  assert.match(at(problems, `${base}[6], scale`)[0], /is only for models/);
  assert.match(at(problems, `${base}[6], colour`)[0], /Did you mean "color"\?/);
});

test('furniture is only for plain rooms, and must exist when it is a model', () => {
  const scene = fireDrill();
  scene.scenes[0].room.furniture = [{ shape: 'box', size: [1, 1, 1], position: [0, 0.5, 0] }];
  expectOne(scene, 'scene "kitchen-fire", room, furniture', /isn't a field here/);
  const missing = validateScene(shapesOnly(), { fileExists: (path) => path !== 'assets/sofa.glb' });
  assert.deepEqual(missing.map((problem) => problem.where), ['scene "workshop", room.furniture[3], model']);
});
