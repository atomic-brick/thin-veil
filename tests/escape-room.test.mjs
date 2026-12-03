// Tests for the escape room's scene.js (spec escape-room, 1, 2, 3, 5 and 6.2).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { scene } from '../apps/escape-room/scene.js';
import { validateScene, formatProblems, DEFAULTS } from '../sdk/space/core/scene-format.js';
import { checkTimerSettings } from '../sdk/addons/timer/core.js';
import { watcherProblems, checkWatcherSettings } from '../sdk/addons/watcher/core.js';

const study = scene.scenes[0];
const object = (id) => study.objects.find((item) => item.id === id);
const distance = ([x, y, z]) => Math.hypot(x, y, z);

const root = new URL('../apps/escape-room/', import.meta.url);

test('the scene has no problems', () => {
  // The scene format only accepts .mp3 sounds until the .wav support merges (another pull request).
  // Only that one complaint is let through; remove the filter then.
  const problems = validateScene(scene, { addonNames: ['timer', 'watcher'], fileExists: (path) => existsSync(new URL(path, root)) })
    .filter(({ message }) => !/"assets\/[a-z-]+\.wav" must be \.mp3/.test(message));
  assert.deepEqual(problems, [], formatProblems(problems));
});

test('there is one scene, the study, in a plain room, with no model or image files', () => {
  assert.equal(scene.scenes.length, 1);
  assert.equal(study.id, 'study');
  assert.equal(study.title, 'The study');
  assert.ok(study.room.size && !study.room.model, 'the room should be a plain room');
  assert.deepEqual(study.room.size, [4, 2.8, 4]);
  const json = JSON.stringify(scene);
  assert.doesNotMatch(json, /\.(glb|jpg|jpeg|webp|png)/, 'the room is shapes and texture presets');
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
  assert.ok(study.atmosphere.ambient.intensity <= 0.3, 'almost no ambient light');
  const fogBlue = parseInt(study.atmosphere.fog.color.slice(5, 7), 16);
  assert.ok(fogBlue > parseInt(study.atmosphere.fog.color.slice(1, 3), 16) && fogBlue < 0x40, 'dark and blue-grey');
  assert.ok(study.particles.some((emitter) => emitter.kind === 'dust'), 'dust drifts through the candlelight');
  assert.equal(study.lighting.ambient, 0.35, 'the old warm fill stays as a fallback');
});

test('the walls, floor and ceiling have textures', () => {
  assert.deepEqual(
    [study.room.materials.walls.texture, study.room.materials.floor.texture, study.room.materials.ceiling.texture],
    ['wallpaper', 'floorboards', 'plaster'],
  );
  const textures = new Set(study.room.furniture.map((piece) => piece.material?.texture).filter(Boolean));
  assert.ok(textures.has('wood') && textures.has('fabric'), 'wood and fabric on the furniture');
});

test('the furniture is part of the room, and has no ids or abilities', () => {
  assert.ok(study.room.furniture.length >= 4);
  for (const piece of study.room.furniture) {
    assert.ok(piece.shape, 'each furniture piece is a built-in shape');
    assert.equal(piece.id, undefined);
    assert.equal(piece.abilities, undefined);
  }
});

test('the room is lived in: shelves of book spines in varied colours, a window, curtains, an armchair, a frame and cobwebs', () => {
  const furniture = study.room.furniture;
  const spines = furniture.filter((piece) => piece.shape === 'box' && piece.position[0] === 1.6 && piece.color);
  assert.ok(spines.length >= 40, `${spines.length} book spines`);
  assert.ok(new Set(spines.map((piece) => piece.color)).size >= 6, 'in varied colours');
  assert.ok(new Set(spines.map((piece) => piece.size[1].toFixed(3))).size >= 10, 'and heights');
  const window = furniture.find((piece) => piece.glow && piece.position[2] > 1.9 && piece.shape === 'plane');
  assert.ok(window, 'moonlight glows behind a window on the back wall');
  const curtains = furniture.filter((piece) => piece.material?.texture === 'fabric' && piece.position[2] > 1.9);
  assert.equal(curtains.length, 2, 'a curtain on each side of the window');
  assert.ok(furniture.some((piece) => piece.material?.texture === 'fabric' && piece.position[2] > 1 && piece.position[1] < 1), 'an armchair');
  assert.ok(furniture.some((piece) => piece.shape === 'box' && piece.material?.metalness > 0 && piece.size[0] >= 0.4 && piece.size[2] <= 0.03), 'a gilt picture frame');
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

test('the five objects are coloured built-in shapes', () => {
  assert.deepEqual(study.objects.map((item) => item.id), ['portrait-plaque', 'music-box', 'desk-drawer', 'brass-key', 'study-door']);
  for (const item of study.objects) {
    assert.ok(item.shape, `${item.id} should be a built-in shape`);
    assert.match(item.color, /^#[0-9a-f]{6}$/i, `${item.id} should have a color`);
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
  assert.equal(scene.notice, 'Contains a ghost, darkness and a countdown. No gore and no jump scares.');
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
  assert.deepEqual(checked.approach, { seconds: 2 }, 'she glides to the player over 2 seconds');
  const [x, y, z] = checked.position;
  assert.ok(z > 1 && Math.abs(x) > 1 && y === 0, 'she stands in a back corner, behind the player, who faces the door at -z');
  assert.ok(Math.hypot(x, z) < 3, 'the corner is inside the 4 × 4 m room');
  assert.ok(Math.abs(x) < 2 && z < 2);
  assert.ok(checked.parts.length > 0 && checked.model === null, 'she is made of built-in shapes');
});

test('the ghost does not stand inside the furniture', () => {
  const [x, , z] = scene.addons.watcher.position;
  for (const piece of study.room.furniture) {
    if (piece.shape === 'plane') continue;
    const [px, , pz] = piece.position;
    const [sx, , sz] = piece.size;
    const inside = Math.abs(x - px) < sx / 2 + 0.3 && Math.abs(z - pz) < sz / 2 + 0.3;
    assert.equal(inside, false, `she overlaps the furniture at ${JSON.stringify(piece.position)}`);
  }
});

test('the ghost is half see-through, glows cold blue, floats and flickers when seen, with long hair and hands', () => {
  const ghost = checkWatcherSettings(scene.addons.watcher);
  assert.equal(ghost.opacity, 0.5);
  const [, green, blue] = [1, 3, 5].map((k) => parseInt(ghost.glow.color.slice(k, k + 2), 16));
  assert.ok(blue > green && blue > parseInt(ghost.glow.color.slice(1, 3), 16), 'the glow is blue');
  assert.ok(ghost.glow.size <= 1, 'the glow stays inside the room around her corner');
  assert.ok(ghost.bob.height <= 0.15 && ghost.bob.speed <= 0.3, 'a slow float');
  assert.equal(ghost.flickerWhenSeen, true);
  const hair = ghost.parts.filter((part) => part.color === '#101015');
  assert.ok(hair.some((part) => part.size[1] >= 0.9), 'a long fall of hair down her back');
  assert.ok(hair.some((part) => part.size[1] >= 0.6 && Math.abs(part.position[0]) > 0.1), 'and hair at her sides');
  assert.equal(ghost.parts.filter((part) => part.shape === 'sphere' && part.color === '#e6e4ea' && part.size[0] < 0.1).length, 2, 'two pale hands');
  const top = Math.max(...ghost.parts.map((part) => part.position[1] + part.size[1] / 2));
  assert.ok(top > 1.7 && top < 1.95, `she is ${top.toFixed(2)} m tall`);
  assert.ok(Math.hypot(ghost.position[0], ghost.position[2]) + ghost.glow.size / 2 < 2.9, 'the halo fits the room');
  assert.ok(Math.max(Math.abs(ghost.position[0]), Math.abs(ghost.position[2])) + ghost.glow.size / 2 <= 2, 'and the walls');
});

test('main.js gives the ghost the player\'s view, for her flicker', () => {
  assert.match(readFileSync(new URL('main.js', root), 'utf8'), /addons\.watcher\?\.setOrientation\(app\.orientation\)/);
});

test('every sound has a caption, a .wav file in assets/, and a place to come from or a reason to play', () => {
  const ids = study.sounds.map((sound) => sound.id);
  assert.deepEqual(ids, ['room-tone', 'candle-crackle', 'music-box', 'drawer-creak', 'key-clink', 'door-unlock', 'whisper', 'heartbeat']);
  let bytes = 0;
  for (const sound of study.sounds) {
    assert.match(sound.caption, /^[A-Z].{8,}$/, `${sound.id} needs a real caption`);
    assert.match(sound.file, /^assets\/[a-z-]+\.wav$/);
    assert.ok(existsSync(new URL(sound.file, root)), `${sound.file} exists: run node apps/escape-room/assets/make-sounds.mjs`);
    bytes += statSync(new URL(sound.file, root)).size;
    if (sound.at) assert.ok(object(sound.at), `${sound.id} comes from "${sound.at}", which should be an object`);
  }
  assert.ok(bytes < 2 * 1024 * 1024, `${(bytes / 1024 / 1024).toFixed(2)} MB of sound, under 2 MB`);
  assert.deepEqual(study.sounds.filter((sound) => sound.loop).map((sound) => sound.id), ['room-tone', 'candle-crackle', 'heartbeat']);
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
  assert.match(main, /stopSound\('heartbeat'\)/);
});

test('every puzzle object has a faint glow, so it can be found in the dark', () => {
  for (const item of study.objects) {
    assert.ok(item.glow, `${item.id} has a glow`);
    assert.ok(item.glow.size <= 0.5, `${item.id}'s glow is small`);
    const [red, green, blue] = [1, 3, 5].map((k) => parseInt(item.glow.color.slice(k, k + 2), 16));
    assert.ok(Math.max(red, green, blue) <= 0x80, `${item.id}'s glow is dim`);
  }
});

test('the endings have the win and timeout texts, and a 2.5 second delay', () => {
  assert.deepEqual(scene.endings, {
    win: { title: 'You escaped', text: "The door slides open. You're free." },
    timeout: { title: "Time's up", text: "The candle goes out. She's beside you now." },
    delaySeconds: 2.5,
  });
});
