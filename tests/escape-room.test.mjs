// Tests for the escape room's scene.js (spec escape-room, 1, 2, 3, 5 and 6.2).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
// These tests describe the room in its layout frame (door ahead, table on the left). The first-view
// test file checks the turned scene that the app really uses.
import { layout as scene, scene as turned } from '../apps/escape-room/scene.js';
import { validateScene, formatProblems, DEFAULTS } from '../sdk/space/core/scene-format.js';
import { createAbilityState } from '../sdk/space/core/abilities.js';
import { gestureLabel } from '../sdk/space/core/label.js';
import { checkTimerSettings } from '../sdk/addons/timer/core.js';
import { watcherProblems, checkWatcherSettings } from '../sdk/addons/watcher/core.js';

const study = scene.scenes[0];
const object = (id) => study.objects.find((item) => item.id === id);
const distance = ([x, y, z]) => Math.hypot(x, y, z);

const root = new URL('../apps/escape-room/', import.meta.url);

test('the scene has no problems', () => {
  const problems = validateScene(turned, { addonNames: ['timer', 'watcher'], fileExists: (path) => existsSync(new URL(path, root)) });
  assert.deepEqual(problems, [], formatProblems(problems));
});

test('there is one scene, the study, in a plain room', () => {
  assert.equal(scene.scenes.length, 1);
  assert.equal(study.id, 'study');
  assert.equal(study.title, 'The study');
  assert.ok(study.room.size && !study.room.model, 'the room should be a plain room');
  assert.deepEqual(study.room.size, [4, 2.8, 4]);
});

test('the models, textures and sounds stay around 10 MB, and every file in assets/ is used', () => {
  const dir = new URL('assets/', root);
  const files = readdirSync(dir).filter((name) => /\.(glb|jpg|webp|wav|mp3)$/.test(name));
  const bytes = files.reduce((sum, name) => sum + statSync(new URL(name, dir)).size, 0);
  assert.ok(bytes <= 10 * 1024 * 1024, `${(bytes / 1024 / 1024).toFixed(2)} MB of assets, over the 10 MB guideline`);
  const json = JSON.stringify(scene);
  for (const name of files) assert.ok(json.includes(`assets/${name}`), `assets/${name} isn't used by scene.js: delete it, or use it`);
  // Everything scene.js names is in assets/ (validateScene checks this too, with the file lookup).
  for (const [path] of json.matchAll(/assets\/[a-z0-9_.-]+/g)) assert.ok(existsSync(new URL(path, root)), `${path} is missing`);
});

test('the study is near-dark: one flickering candle with a shadow, cold moonlight, fog, vignette and grain', () => {
  const candle = study.lights.find((light) => light.type === 'point');
  assert.ok(candle.position[0] < -1, 'the candle is on the desk, on the left');
  assert.equal(candle.castShadow, true);
  assert.equal(candle.flicker.amount, 0.25);
  assert.ok(candle.flicker.speed <= 3, 'it never flashes');
  assert.ok(study.lights.filter((light) => light.castShadow).length === 1, 'one shadow only');
  const moon = study.lights.find((light) => light.type === 'spot');
  const [, green, blue] = [1, 3, 5].map((k) => parseInt(moon.color.slice(k, k + 2), 16));
  assert.ok(blue > green && blue > parseInt(moon.color.slice(1, 3), 16), 'the moonlight is blue');
  assert.ok(moon.intensity < candle.intensity, 'and fainter than the candle');
  assert.equal(study.atmosphere.vignette, 0.6);
  assert.equal(study.atmosphere.grain, true);
  assert.ok(study.atmosphere.fog.density >= 0.1, 'thick, dark fog');
  assert.ok(study.atmosphere.ambient.intensity <= 0.4, 'only a little ambient light');
  const fogBlue = parseInt(study.atmosphere.fog.color.slice(5, 7), 16);
  assert.ok(fogBlue > parseInt(study.atmosphere.fog.color.slice(1, 3), 16) && fogBlue < 0x40, 'dark and blue-grey');
  assert.ok(study.particles.some((emitter) => emitter.kind === 'dust'), 'dust drifts through the candlelight');
  assert.equal(study.lighting.ambient, 0.35, 'the old warm fill stays as a fallback');
});

test('the walls, floor and ceiling use Poly Haven photographs, tiled at life size', () => {
  const { walls, floor, ceiling } = study.room.materials;
  assert.deepEqual([walls.texture, floor.texture, ceiling.texture], [
    'assets/decrepit_wallpaper.jpg', 'assets/old_wooden_floor_01.jpg', 'assets/worn_cracked_plaster.jpg',
  ]);
  // Poly Haven lists each texture's real size: 2.5 m, 2 m and 1.8 m. A wall is 4 × 2.8 m, the floor and ceiling 4 × 4 m.
  const [width, height, depth] = study.room.size;
  const near = (actual, expected) => Math.abs(actual - expected) < 0.02;
  assert.ok(near(walls.repeat[0], width / 2.5) && near(walls.repeat[1], height / 2.5), `wallpaper repeat ${walls.repeat}`);
  assert.ok(near(floor.repeat[0], width / 2) && near(floor.repeat[1], depth / 2), `floor repeat ${floor.repeat}`);
  assert.ok(near(ceiling.repeat[0], width / 1.8) && near(ceiling.repeat[1], depth / 1.8), `ceiling repeat ${ceiling.repeat}`);
  const textures = new Set(study.room.furniture.map((piece) => piece.material?.texture).filter(Boolean));
  assert.ok(textures.has('wood') && textures.has('fabric'), 'wood and fabric on the rest of the furniture');
});

test('the furniture is part of the room, and has no ids or abilities', () => {
  assert.ok(study.room.furniture.length >= 4);
  for (const piece of study.room.furniture) {
    assert.ok(piece.shape || piece.model, 'each furniture piece is a built-in shape or a model');
    assert.equal(piece.id, undefined);
    assert.equal(piece.abilities, undefined);
  }
});

/** The Poly Haven models in the room, by file. Their sizes are from their glTF accessors, in metres, at scale 1. */
const MODELS = {
  'vintage_grandfather_clock_01': { size: [0.626, 2.191, 0.427], lowest: 0 },
  'rockingchair_01': { size: [0.708, 0.995, 0.833], lowest: 0.102 },
  'woodentable_01': { size: [1.8, 0.549, 0.657], lowest: 0 },
  'fancy_picture_frame_01': { size: [0.603, 0.464, 0.02], lowest: -0.232 },
  'ornate_mirror_01': { size: [0.486, 0.744, 0.026], lowest: -0.411 },
};
const model = (name) => study.room.furniture.find((piece) => piece.model === `assets/${name}.glb`);

test('the clock, table, chair, frame and mirror are Poly Haven models at real size, and the cabinet is gone', () => {
  const models = study.room.furniture.filter((piece) => piece.model);
  assert.deepEqual(models.map((piece) => piece.model).sort(), Object.keys(MODELS).map((name) => `assets/${name}.glb`).sort());
  for (const piece of models) assert.equal(piece.scale, undefined, `${piece.model} stays at its own, real size`);
  assert.equal(existsSync(new URL('assets/gothiccabinet_01.glb', root)), false, 'the cabinet does not fit a 4 × 4 m room at real size');
  // The ones on the floor rest on it: the model's lowest point, plus its position, is the floor.
  for (const name of ['vintage_grandfather_clock_01', 'rockingchair_01', 'woodentable_01']) {
    const bottom = model(name).position[1] + MODELS[name].lowest;
    assert.ok(Math.abs(bottom) < 0.005, `${name} rests on the floor, its bottom is at y = ${bottom}`);
  }
  // None sticks through a wall: its middle is inside the room, with half its size to spare.
  const [width, , depth] = study.room.size;
  for (const piece of models) {
    const name = piece.model.slice('assets/'.length, -'.glb'.length);
    const turned = Math.abs(piece.rotation?.[1] ?? 0) % 180 === 90;
    const [sx, , sz] = MODELS[name].size;
    const halfX = (turned ? sz : sx) / 2;
    const halfZ = (turned ? sx : sz) / 2;
    assert.ok(Math.abs(piece.position[0]) + halfX <= width / 2 + 0.01, `${name} is inside the side walls`);
    assert.ok(Math.abs(piece.position[2]) + halfZ <= depth / 2 + 0.01, `${name} is inside the end walls`);
  }
});

test('the candle, the music box and the drawer rest on the table\'s top, inside its edges', () => {
  const table = model('woodentable_01');
  const top = MODELS.woodentable_01.size[1];
  // The table is turned a quarter, so its 1.8 m runs along z, and its 0.66 m along x.
  assert.equal(table.rotation[1], 90);
  const [tx, , tz] = table.position;
  const inside = (position, size) => Math.abs(position[0] - tx) + size[0] / 2 <= 0.657 / 2 + 0.01 && Math.abs(position[2] - tz) + size[2] / 2 <= 1.8 / 2;
  for (const id of ['music-box', 'desk-drawer']) {
    const item = object(id);
    assert.ok(Math.abs(item.position[1] - item.size[1] / 2 - top) < 0.005, `${id} sits on the table top`);
    assert.ok(inside(item.position, item.size), `${id} is inside the table's edges`);
  }
  const flame = object('candle-flame');
  assert.ok(flame.position[1] > top, 'the flame is above the table');
  assert.ok(Math.abs(study.lights.find((light) => light.type === 'point').position[1] - flame.position[1] - 0.08) < 0.01, 'and the candle light is just above it');
});

test('the mirror hangs where the candle shows in it, seen from the middle of the room', () => {
  const mirror = model('ornate_mirror_01');
  const flame = object('candle-flame');
  const wallX = -study.room.size[0] / 2;
  // The candle's image is as far behind the wall as the candle is in front. The line from the eyes to it crosses the wall at t.
  const eye = [0, 1.5, 0];
  const image = [2 * wallX - flame.position[0], flame.position[1], flame.position[2]];
  const t = (wallX - eye[0]) / (image[0] - eye[0]);
  const y = eye[1] + (image[1] - eye[1]) * t;
  const z = eye[2] + (image[2] - eye[2]) * t;
  const [width, height] = MODELS.ornate_mirror_01.size;
  const centerY = mirror.position[1] + MODELS.ornate_mirror_01.lowest + height / 2;
  assert.ok(Math.abs(y - centerY) < height / 2 - 0.05, `the candle's reflection is at y = ${y.toFixed(2)}, the mirror covers ${centerY.toFixed(2)} ± ${height / 2}`);
  assert.ok(Math.abs(z - mirror.position[2]) < width / 2 - 0.05, `and at z = ${z.toFixed(2)}, the mirror is at ${mirror.position[2]} ± ${width / 2}`);
  assert.deepEqual(mirror.rotation, [0, 90, 0], 'it faces into the room, along +x');
  assert.ok(Math.abs(mirror.position[0] - wallX) < 0.01, 'on the wall');
  // It doesn't cover the portrait (0.56 m wide, centered at z = 0) or the plaque.
  assert.ok(mirror.position[2] - width / 2 > 0.28, 'clear of the portrait');
  assert.ok(centerY - height / 2 > MODELS.woodentable_01.size[1], 'above the table top');
});

test('the room is lived in: shelves of book spines in varied colours, a window, curtains, a chair, a frame and cobwebs', () => {
  const furniture = study.room.furniture;
  const spines = furniture.filter((piece) => piece.shape === 'box' && piece.position[0] === 1.6 && piece.color);
  assert.ok(spines.length >= 40, `${spines.length} book spines`);
  assert.ok(new Set(spines.map((piece) => piece.color)).size >= 6, 'in varied colours');
  assert.ok(new Set(spines.map((piece) => piece.size[1].toFixed(3))).size >= 10, 'and heights');
  const window = furniture.find((piece) => piece.glow && piece.position[2] > 1.9 && piece.shape === 'plane');
  assert.ok(window, 'moonlight glows behind a window on the back wall');
  const curtains = furniture.filter((piece) => piece.material?.texture === 'fabric' && piece.position[2] > 1.9);
  assert.equal(curtains.length, 2, 'a curtain on each side of the window');
  const chair = model('rockingchair_01');
  assert.ok(chair.position[2] > 1 && chair.position[0] < 0, 'a rocking chair at the back left');
  // Her front is +z. Turned by yaw, the front points along (sin yaw, cos yaw): toward the middle of the room.
  const yaw = (chair.rotation[1] * Math.PI) / 180;
  const front = [Math.sin(yaw), Math.cos(yaw)];
  assert.ok(front[0] * -chair.position[0] + front[1] * -chair.position[2] > 0.9 * Math.hypot(chair.position[0], chair.position[2]), 'turned toward the middle of the room');
  assert.ok(model('fancy_picture_frame_01').position[2] < -1.9, 'a framed painting on the wall ahead');
  const rug = furniture.find((piece) => piece.shape === 'plane' && piece.position[1] < 0.02);
  assert.ok(rug, 'a rug on the floor');
  const webs = furniture.filter((piece) => piece.shape === 'plane' && piece.material?.opacity < 0.5 && piece.position[1] > 2.4);
  assert.equal(webs.length, 4, 'a cobweb in each top corner');
});

test('the app is played standing still, with every object in reach', () => {
  assert.equal(scene.walking, undefined);
  const reach = study.reach ?? DEFAULTS.reach;
  for (const item of study.objects) {
    assert.ok(distance(item.position) <= reach, `${item.id} is ${distance(item.position).toFixed(2)} m away, beyond the reach of ${reach} m`);
  }
});

test('the objects are coloured built-in shapes: the five to play with, and three that belong to the haunting', () => {
  assert.deepEqual(study.objects.map((item) => item.id), ['ghost-halo', 'candle-flame', 'fallen-book', 'portrait-plaque', 'music-box', 'desk-drawer', 'brass-key', 'study-door']);
  for (const item of study.objects) {
    assert.ok(item.shape, `${item.id} should be a built-in shape`);
    assert.match(item.color ?? item.material?.color, /^#[0-9a-f]{6}$/i, `${item.id} should have a color`);
    assert.equal(item.model, undefined);
  }
});

test('the portrait plaque shows its clue', () => {
  assert.deepEqual(object('portrait-plaque').abilities, { clue: { text: 'She played her song every night' } });
});

test('the music box turns through 4 steps', () => {
  assert.deepEqual(object('music-box').abilities, { turn: { steps: 4, axis: 'y' } });
});

test('the desk drawer starts locked, and slides toward the player', () => {
  const { open } = object('desk-drawer').abilities;
  assert.equal(open.locked, true);
  assert.equal(open.hint, "It's locked.");
  assert.ok(open.slide[0] === 0.35 && open.slide[1] === 0 && open.slide[2] === 0, 'it slides 0.35 m along +x, toward the player');
  assert.ok(object('desk-drawer').position[0] > -2 && object('desk-drawer').position[0] < 0, 'the drawer is on the left, so +x is toward the player');
  assert.equal(object('desk-drawer').hidden, undefined);
});

test('the brass key starts hidden in the drawer, and can be picked up', () => {
  const key = object('brass-key');
  assert.equal(key.hidden, true);
  assert.deepEqual(key.abilities, { pickUp: true });
  const drawer = object('desk-drawer');
  const slid = drawer.position[0] + drawer.abilities.open.slide[0];
  assert.ok(Math.abs(key.position[0] - slid) <= drawer.size[0] / 2, 'the key is over the open drawer');
  assert.ok(key.position[1] > drawer.position[1], 'the key lies on top of the drawer');
});

test('the study door is locked, accepts the brass key, and slides open', () => {
  const { accept, open } = object('study-door').abilities;
  assert.deepEqual(accept.accepts, ['brass-key']);
  assert.equal(accept.hint, 'Locked. Maybe a key fits.');
  assert.equal(open.locked, true);
  assert.equal(open.hint, 'Locked. Maybe a key fits.');
  assert.deepEqual(open.slide, [0.9, 0, 0]);
});

test('the title, notice and calm mode are set', () => {
  assert.equal(scene.title, 'The Silent Study');
  assert.equal(scene.notice, 'Contains a ghost, darkness and a countdown. One sudden scare if you are caught. Calm mode turns it off.');
  assert.equal(scene.calmMode, true);
});

test('the timer addon is on, with 300 seconds', () => {
  assert.deepEqual(checkTimerSettings(scene.addons.timer), { seconds: 300 });
});

test('the watcher addon is on, with a ghost in the far corner opposite the door', () => {
  const settings = scene.addons.watcher;
  const problems = watcherProblems(settings);
  assert.deepEqual(problems, [], problems.map(({ where, message }) => `${where}: ${message}`).join('\n'));
  const checked = checkWatcherSettings(settings);
  assert.equal(checked.turnToPlayer, true, 'she turns slowly to face the player');
  assert.equal(checked.approach, null, 'no glide to the player: main.js catches them with the candle and her face');
  const [x, y, z] = checked.position;
  assert.ok(z > 1 && Math.abs(x) > 1 && y > 0 && y <= 0.2, 'she stands in a back corner, behind the player, who faces the door at -z, with her hem just above the floor');
  assert.ok(Math.hypot(x, z) < 3, 'the corner is inside the 4 × 4 m room');
  assert.ok(Math.abs(x) < 2 && z < 2);
  assert.ok(checked.parts.length > 0 && checked.model === null, 'she is made of built-in shapes');
});

test('the ghost does not stand inside the furniture', () => {
  const [x, , z] = scene.addons.watcher.position;
  for (const piece of study.room.furniture) {
    if (piece.shape === 'plane') continue;
    const [px, , pz] = piece.position;
    // A model has no size in scene.js: its footprint is from the glTF, and a quarter turn swaps its width and depth.
    const name = piece.model?.slice('assets/'.length, -'.glb'.length);
    const turned = Math.abs(piece.rotation?.[1] ?? 0) % 180 === 90;
    const [sx, , sz] = piece.model ? (turned ? [MODELS[name].size[2], 0, MODELS[name].size[0]] : MODELS[name].size) : piece.size;
    const inside = Math.abs(x - px) < sx / 2 + 0.3 && Math.abs(z - pz) < sz / 2 + 0.3;
    assert.equal(inside, false, `she overlaps the furniture at ${JSON.stringify(piece.position)}`);
  }
});

test('the ghost is mostly solid so she reads in the dark, floats and flickers when seen, with long hair and hands, and no nested glow shells', () => {
  const ghost = checkWatcherSettings(scene.addons.watcher);
  assert.equal(ghost.opacity, 0.75);
  assert.equal(ghost.glow, null, 'her glow is one halo sprite, the ghost-halo object, not shells around her');
  assert.ok(ghost.bob.height <= 0.15 && ghost.bob.speed <= 0.3, 'a slow float');
  assert.equal(ghost.flickerWhenSeen, true);
  const hair = ghost.parts.filter((part) => part.color === '#101015');
  assert.ok(hair.some((part) => part.size[1] >= 0.9), 'a long fall of hair down her back');
  assert.ok(hair.some((part) => part.size[1] >= 0.6 && Math.abs(part.position[0]) > 0.1), 'and hair at her sides');
  assert.equal(ghost.parts.filter((part) => part.shape === 'sphere' && part.color === '#e6e4ea' && part.size[0] < 0.1).length, 2, 'two pale hands');
  const top = Math.max(...ghost.parts.map((part) => part.position[1] + part.size[1] / 2));
  assert.ok(top > 1.7 && top < 1.95, `she is ${top.toFixed(2)} m tall`);
  assert.equal(ghost.figure, null, 'the photo is added by main.js, only when assets/ghost.png exists');
});

test('the ghost-halo is one soft cold blue sprite in her corner, that can\'t be targeted, shows while she stands there, and is gone when she moves on', () => {
  const halo = object('ghost-halo');
  const ghost = scene.addons.watcher;
  assert.ok(Math.hypot(halo.position[0] - ghost.position[0], halo.position[2] - ghost.position[2]) < 0.1, 'in her corner');
  assert.ok(halo.position[1] > 0.8 && halo.position[1] < 1.5, 'at her chest');
  assert.equal(halo.abilities, undefined, 'no abilities, so it is never a target');
  const [red, green, blue] = [1, 3, 5].map((k) => parseInt(halo.glow.color.slice(k, k + 2), 16));
  assert.ok(blue > green && green > red, 'cold blue');
  assert.ok(halo.glow.size <= 1.2 && Math.max(...halo.size) <= 0.05, 'a soft sprite, not a visible object');
  assert.equal(halo.hidden, true, 'hidden until she stands in her corner');
  const main = readFileSync(new URL('main.js', root), 'utf8');
  assert.match(main, /on\('watcher:stage'.*\n\s*if \(mode === 'room' && stage === 1\) show\('ghost-halo'\);\n\s*else hide\('ghost-halo'\);/);
});

test('main.js uses the photo ghost only when assets/ghost.png is a real image', () => {
  const main = readFileSync(new URL('main.js', root), 'utf8');
  assert.match(main, /const GHOST_PHOTO = 'assets\/ghost\.png'/);
  assert.match(main, /if \(await hasImage\(GHOST_PHOTO\)\) scene\.addons\.watcher\.figure = \{ image: GHOST_PHOTO, height: GHOST_HEIGHT \}/);
  assert.match(main, /startsWith\('image\/'\)/, 'a page that is not an image counts as no photo');
  assert.ok(main.indexOf('hasImage(GHOST_PHOTO)') < main.indexOf('await startApp'), 'it is checked before the SDK starts');
  // The settings with the photo added are valid, and keep the shapes to fall back on.
  const withPhoto = { ...scene.addons.watcher, figure: { image: 'assets/ghost.png', height: 1.65 } };
  assert.deepEqual(watcherProblems(withPhoto), []);
});

test('main.js gives the ghost the player\'s view, for her flicker', () => {
  assert.match(readFileSync(new URL('main.js', root), 'utf8'), /addons\.watcher\?\.setOrientation\(app\.orientation\)/);
});

test('every sound has a caption, a .wav file in assets/, and a place to come from or a reason to play', () => {
  const ids = study.sounds.map((sound) => sound.id);
  assert.deepEqual(ids, [
    'room-tone', 'candle-crackle', 'music-box', 'drawer-creak', 'key-clink', 'door-unlock', 'whisper', 'breath', 'heartbeat', 'heartbeat-fast',
    'music-box-notes', 'book-thud', 'caught-whisper',
  ]);
  let bytes = 0;
  for (const sound of study.sounds) {
    assert.match(sound.caption, /^[A-Z].{8,}$/, `${sound.id} needs a real caption`);
    assert.match(sound.file, /^assets\/[a-z-]+\.wav$/);
    assert.ok(existsSync(new URL(sound.file, root)), `${sound.file} exists: run node apps/escape-room/assets/make-sounds.mjs`);
    bytes += statSync(new URL(sound.file, root)).size;
    if (sound.at) assert.ok(sound.at === 'watcher' || object(sound.at), `${sound.id} comes from "${sound.at}", which should be an object, or the watcher`);
  }
  assert.ok(bytes < 2 * 1024 * 1024, `${(bytes / 1024 / 1024).toFixed(2)} MB of sound, under 2 MB`);
  assert.deepEqual(study.sounds.filter((sound) => sound.loop).map((sound) => sound.id), ['room-tone', 'candle-crackle', 'breath', 'heartbeat', 'heartbeat-fast']);
  // Her whisper and her breath come from her, in 3D.
  assert.deepEqual(study.sounds.filter((sound) => sound.at === 'watcher').map((sound) => sound.id), ['whisper', 'breath']);
  assert.deepEqual(study.sounds.filter((sound) => sound.autoplay).map((sound) => sound.id), ['room-tone', 'candle-crackle']);
});

test('the wav files are mono, 22,050 Hz and 16 bit', () => {
  for (const sound of study.sounds) {
    const file = readFileSync(new URL(sound.file, root));
    assert.equal(file.toString('latin1', 0, 4), 'RIFF');
    assert.equal(file.toString('latin1', 8, 12), 'WAVE');
    assert.deepEqual([file.readUInt16LE(20), file.readUInt16LE(22), file.readUInt32LE(24), file.readUInt16LE(34)], [1, 1, 22_050, 16], sound.file);
    assert.equal(file.readUInt32LE(40), file.length - 44, `${sound.file} has the length its header says`);
  }
});

test('main.js plays every sound that doesn\'t start with the scene, and the heartbeat stops with the game', () => {
  const main = readFileSync(new URL('main.js', root), 'utf8');
  for (const sound of study.sounds.filter((item) => !item.autoplay)) {
    assert.match(main, new RegExp(`playSound\\('${sound.id}'\\)`), `main.js should play ${sound.id}`);
  }
  assert.match(main, /stopSound\(was === 'fast' \? 'heartbeat-fast' : 'heartbeat'\)/, 'the heartbeat loops are stopped when they change, and with the game');
  assert.match(main, /on\('game:ended'[^]*setBeat\('off'\)/);
});

test('the music box, drawer, key and door have a faint glow, so they can be found in the dark; the brass plaque has none', () => {
  assert.equal(object('portrait-plaque').glow, undefined, 'the plaque is a brass plate, and shows in the candlelight');
  for (const item of study.objects.filter((entry) => ['music-box', 'desk-drawer', 'brass-key', 'study-door'].includes(entry.id))) {
    assert.ok(item.glow, `${item.id} has a glow`);
    assert.ok(item.glow.size <= 0.5, `${item.id}'s glow is small`);
    const [red, green, blue] = [1, 3, 5].map((k) => parseInt(item.glow.color.slice(k, k + 2), 16));
    assert.ok(Math.max(red, green, blue) <= 0x80, `${item.id}'s glow is dim`);
  }
});

test('the aiming labels read naturally, and the locked door says what it needs', () => {
  const state = createAbilityState(study);
  const labels = (mode) => Object.fromEntries(['portrait-plaque', 'music-box', 'desk-drawer', 'brass-key', 'study-door'].map((id) => [id, gestureLabel(state, id, mode)]));
  assert.deepEqual(labels('hand'), {
    'portrait-plaque': 'Portrait plaque: pinch to read',
    'music-box': 'Music box: pinch and twist',
    'desk-drawer': 'Desk drawer: pinch to open',
    'brass-key': 'Brass key: pinch and hold to pick up',
    'study-door': 'Study door: locked, needs the brass key',
  });
  assert.equal(gestureLabel(state, 'study-door', 'touch'), 'Study door: locked, needs the brass key');
  state.held = 'brass-key';
  assert.equal(gestureLabel(state, 'study-door', 'hand'), 'Study door: pinch to give the brass key');
});

test('the endings tell a short story for escaping and for being caught, and wait 2.5 seconds', () => {
  assert.equal(scene.endings.win.title, 'You escaped');
  assert.equal(scene.endings.timeout.title, 'YOU DIED', 'being caught shows YOU DIED (main.js and style.css dress it, and calm mode softens it)');
  const win = scene.endings.win.text;
  assert.ok(win.length > 60 && win.length < 200, `the win line is a sentence or two, not ${win.length} characters`);
  assert.equal(scene.endings.timeout.text, 'The candle burned out. She found you.');
  assert.match(win, /door/);
  assert.equal(scene.endings.delaySeconds, 2.5);
  assert.deepEqual(Object.keys(scene.endings).sort(), ['delaySeconds', 'timeout', 'win']);
});

/** The relative luminance of '#rrggbb', and the contrast of two colors, as WCAG defines them. */
const luminance = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255)
  .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, k) => sum + c * [0.2126, 0.7152, 0.0722][k], 0);
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);

test('style.css sets the SDK\'s variables with readable colors, serif headings and no web fonts', () => {
  const css = readFileSync(new URL('style.css', root), 'utf8');
  const variable = (name) => css.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1];
  for (const name of ['--tv-text', '--tv-muted', '--tv-bg', '--tv-surface', '--tv-accent', '--tv-accent-text', '--tv-timer-text', '--tv-timer-bg', '--tv-timer-low', '--tv-coach-text', '--tv-coach-bg', '--tv-coach-accent', '--tv-coach-muted']) {
    assert.ok(variable(name), `${name} is set`);
  }
  const pairs = [
    ['--tv-text', '--tv-bg'], ['--tv-muted', '--tv-bg'], ['--tv-text', '--tv-surface'], ['--tv-muted', '--tv-surface'],
    ['--tv-accent-text', '--tv-accent'], ['--tv-timer-text', '--tv-timer-bg'], ['--tv-timer-low', '--tv-timer-bg'],
    ['--tv-coach-text', '--tv-coach-bg'], ['--tv-coach-muted', '--tv-coach-bg'], ['--tv-coach-bg', '--tv-coach-accent'],
  ];
  for (const [text, background] of pairs) {
    assert.ok(contrast(variable(text), variable(background)) >= 4.5, `${text} on ${background}: ${contrast(variable(text), variable(background)).toFixed(1)}:1`);
  }
  assert.match(css, /\.tv-ui-screen h2,[^{]*\{[^}]*font-family: Georgia/);
  assert.doesNotMatch(css, /@import/, 'no imports');
  assert.equal((css.match(/@font-face/g) ?? []).length, 1, 'one web font: Creepster, for the caught ending only');
  assert.equal((css.match(/url\(/g) ?? []).length, 1, 'and that is the only file the stylesheet names');
  assert.match(css, /\.tv-ui-screen h2,[^{]*\{[^}]*font-family: Georgia/, 'the screens\' headings stay in Georgia');
  assert.match(css, /text-shadow/);
  assert.match(css, /--study-candle/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*html \.tv-timer::after \{\s*animation: none/);
});

test('the candle timer: main.js feeds the wax, and the flame sways slowly', () => {
  const css = readFileSync(new URL('style.css', root), 'utf8');
  assert.match(readFileSync(new URL('main.js', root), 'utf8'), /setProperty\('--study-candle'/);
  const sway = Number(css.match(/animation: study-flame ([\d.]+)s/)?.[1]);
  assert.ok(sway >= 1, `the flame takes ${sway} s a sway, so it never flashes`);
});

test('the start screen gets one line of story and the content notice', () => {
  const main = readFileSync(new URL('main.js', root), 'utf8');
  const story = main.match(/const STORY = '([^']+)'/)?.[1];
  assert.ok(story && story.split(/[.!?]\s/).length === 1, 'one sentence of story');
  assert.match(main, /story\.className = 'study-story'/);
  assert.equal(scene.notice, 'Contains a ghost, darkness and a countdown. One sudden scare if you are caught. Calm mode turns it off.');
});
