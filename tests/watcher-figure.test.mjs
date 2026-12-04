// Tests for the watcher's photo figure: its settings check, how it faces the player, that opacity,
// bob and the flicker work with it, and what the addon asks the space for (spec study-restyle, 9).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  watcherProblems, checkWatcherSettings, createWatcher, watcherFrame, watcherEvent, figureHeight, yawToward,
  MAX_FIGURE_HEIGHT, FIGURE_TINT, FIGURE_ALPHA_TEST, MAX_TURN_RATE,
} from '../sdk/addons/watcher/core.js';
import { start } from '../sdk/addons/watcher/web.js';

const DEG = Math.PI / 180;
const near = (actual, expected, message, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} is not ${expected}`);

const figure = { image: 'assets/ghost.png', height: 1.65 };
const parts = [{ shape: 'cylinder', size: [0.5, 1, 0.45], position: [0, 0.5, 0], color: '#6f6f73' }];
const photo = (extra = {}) => ({ position: [1.4, 0, 1.5], figure, ...extra });

const problemsAt = (settings, where) => watcherProblems(settings).filter((problem) => problem.where === where).map((problem) => problem.message);

test('a figure alone is valid settings, with the figure in the checked settings', () => {
  assert.deepEqual(watcherProblems(photo()), []);
  const checked = checkWatcherSettings(photo());
  assert.deepEqual(checked.figure, figure);
  assert.deepEqual([checked.parts, checked.model], [null, null]);
  assert.equal(checkWatcherSettings({ position: [0, 0, 0], parts }).figure, null, 'no figure by default');
  assert.deepEqual(watcherProblems(photo({ parts })), [], 'parts can go with it, to fall back on');
  assert.deepEqual(checkWatcherSettings(photo({ parts })).parts.length, 1);
  assert.deepEqual(watcherProblems(photo({ figure: { image: 'assets/ghost.webp', height: MAX_FIGURE_HEIGHT } })), []);
  assert.deepEqual(watcherProblems(photo({ figure: { image: 'assets/ghosts/pale_woman-2.png', height: 0.5 } })), []);
});

test('every figure problem names the field and says how to fix it', () => {
  assert.match(problemsAt(photo({ figure: 'assets/ghost.png' }), 'figure')[0], /must be an object, such as \{ image: 'assets\/ghost\.png', height: 1\.65 \}/);
  assert.match(problemsAt(photo({ figure: { height: 1.6 } }), 'figure.image')[0], /must be a \.png or \.webp file in the app's assets\/ folder/);
  assert.match(problemsAt(photo({ figure: { image: 'assets/ghost.jpg', height: 1.6 } }), 'figure.image')[0], /Use \.png for a photo with a see-through background/);
  assert.match(problemsAt(photo({ figure: { image: 'assets/Ghost.png', height: 1.6 } }), 'figure.image')[0], /lowercase/);
  assert.match(problemsAt(photo({ figure: { image: 'ghost.png', height: 1.6 } }), 'figure.image')[0], /assets\/ folder/);
  assert.match(problemsAt(photo({ figure: { image: 'assets/../ghost.png', height: 1.6 } }), 'figure.image')[0], /assets\/ folder/);
  assert.match(problemsAt(photo({ figure: { image: '/assets/ghost.png', height: 1.6 } }), 'figure.image')[0], /assets\/ folder/);
  assert.match(problemsAt(photo({ figure: { image: 'https://example.com/assets/ghost.png', height: 1.6 } }), 'figure.image')[0], /assets\/ folder/);
  assert.match(problemsAt(photo({ figure: { image: 'assets/ghost.png' } }), 'figure.height')[0], /is needed: how tall the figure is, in metres/);
  assert.match(problemsAt(photo({ figure: { image: 'assets/ghost.png', height: 0 } }), 'figure.height')[0], /above 0 and up to 3/);
  assert.match(problemsAt(photo({ figure: { image: 'assets/ghost.png', height: 3.5 } }), 'figure.height')[0], /up to 3/);
  assert.match(problemsAt(photo({ figure: { image: 'assets/ghost.png', height: '1.6' } }), 'figure.height')[0], /Got "1\.6"/);
  assert.match(problemsAt(photo({ figure: { imge: 'assets/ghost.png', image: 'assets/ghost.png', height: 1.6 } }), 'figure.imge')[0], /Did you mean "image"\?/);
  assert.match(problemsAt({ position: [0, 0, 0], model: 'assets/ghost.glb', figure }, 'figure')[0], /and so is model/);
  assert.match(problemsAt(photo({ glow: { color: '#6f8fd6' } }), 'glow')[0], /works with parts, not with a model or a photo figure/);
  assert.deepEqual(problemsAt(photo({ parts, glow: { color: '#6f8fd6' } }), 'glow'), [], 'glow is fine when there are parts');
  assert.throws(() => checkWatcherSettings({ position: [0, 0, 0] }), /parts: is needed, or a model, or a figure/);
});

test('the watcher only asks for what it needs: opacity, bob and flicker work as before with a figure', () => {
  const settings = checkWatcherSettings(photo({ opacity: 0.5, bob: { height: 0.1 }, flickerWhenSeen: true }));
  assert.equal(settings.opacity, 0.5);
  assert.deepEqual(settings.bob, { height: 0.1, speed: 0.2 });
  assert.equal(figureHeight(settings), 1.65, 'a photo is as tall as its height');
  const state = createWatcher(settings);
  const poses = [];
  for (let now = 0; now <= 6000; now += 16) poses.push(watcherFrame(state, { now, gaze: 0 }));
  assert.ok(poses.some((pose) => pose.position[1] > 0.04) && poses.some((pose) => pose.position[1] < -0.04), 'it floats');
  assert.ok(Math.max(...poses.map((pose) => pose.opacity)) <= 0.5 + 1e-9);
  assert.ok(Math.min(...poses.slice(100).map((pose) => pose.opacity)) < 0.45 * 0.9, 'and flickers while looked at');
  // Reduce motion turns the bob and the flicker off for a photo too.
  const still = createWatcher(settings, { reduceMotion: true });
  for (let now = 0; now <= 3000; now += 16) {
    const pose = watcherFrame(still, { now, gaze: 0 });
    assert.equal(pose.position[1], 0);
    assert.equal(pose.opacity, 0.5);
  }
});

test('a photo always faces the player, around the vertical axis, even in calm mode and with reduce motion', () => {
  for (const modes of [{}, { calm: true }, { reduceMotion: true }]) {
    const state = createWatcher(checkWatcherSettings(photo()), modes);
    for (const player of [{ x: 0, z: 0 }, { x: -3, z: 0 }, { x: 2, z: -2 }, { x: 1.4, z: 0.5 }]) {
      const pose = watcherFrame(state, { now: 0, player });
      near(pose.yaw, yawToward(state.position, player), `facing ${JSON.stringify(player)} with ${JSON.stringify(modes)}`);
    }
  }
  // Shapes still turn at most 30° a second, so the photo's rule is the figure's own.
  const shapes = createWatcher(checkWatcherSettings({ position: [1.4, 0, 1.5], parts, turnToPlayer: true }));
  watcherFrame(shapes, { now: 0, player: { x: 0, z: 0 } });
  const before = shapes.yaw;
  watcherFrame(shapes, { now: 16, player: { x: -3, z: 0 } });
  assert.ok(Math.abs(shapes.yaw - before) <= MAX_TURN_RATE * 0.016 + 1e-9, 'shapes turn slowly');
});

test('a photo keeps facing the player while it glides to them when time runs out, and arrives once', () => {
  const state = createWatcher(checkWatcherSettings(photo()));
  watcherFrame(state, { now: 0 });
  watcherEvent(state, 'game:ended', { result: 'timeout' });
  let arrived = 0;
  for (let now = 16; now <= 2400; now += 16) {
    const pose = watcherFrame(state, { now, player: { x: 0, z: 0 } });
    near(pose.yaw, yawToward(state.position, { x: 0, z: 0 }), `at ${now} ms`);
    if (pose.approached) arrived += 1;
  }
  assert.equal(arrived, 1);
  near(Math.hypot(state.position[0], state.position[2]), 0.8, 'stops 0.8 m away', 1e-9);
});

test('the tint is a slight cold blue, and the alpha test is a half', () => {
  const [red, green, blue] = [1, 3, 5].map((k) => parseInt(FIGURE_TINT.slice(k, k + 2), 16));
  assert.ok(blue > red && blue >= green, 'cold');
  assert.ok(red >= 0xa0, 'only slight: the photo still shows its own colors');
  assert.equal(FIGURE_ALPHA_TEST, 0.5);
});

/** The page's globals the addon's frame loop uses, so web.js runs in Node. The frame never fires. */
function withBrowserGlobals(run) {
  const saved = { requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  return Promise.resolve(run()).finally(() => Object.assign(globalThis, saved));
}

const fakeSdk = (addActor) => ({
  events: { on: () => () => {}, emit: () => {} },
  space: { addActor },
  settings: { reduceMotion: false, calm: false },
});

function recordingActor(looks, fail) {
  return async (look) => {
    looks.push(look);
    if (fail?.(look)) throw new TypeError(`addActor(look): look needs parts or a model, not ${Object.keys(look).join(', ')}.`);
    return { setPose() {}, remove() {} };
  };
}

test('start asks the space for the photo, with its height, tint, alpha test and billboard', () => withBrowserGlobals(async () => {
  const looks = [];
  const watcher = await start(fakeSdk(recordingActor(looks)), photo({ parts }));
  assert.equal(looks.length, 1, 'one actor');
  assert.deepEqual(looks[0], {
    image: 'assets/ghost.png', height: 1.65, tint: FIGURE_TINT, unlit: true, alphaTest: FIGURE_ALPHA_TEST, billboard: true, id: 'watcher',
  });
  watcher.stop();
}));

test('when the space can\'t show a photo, start falls back on the shapes, with a warning', () => withBrowserGlobals(async () => {
  const looks = [];
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const watcher = await start(fakeSdk(recordingActor(looks, (look) => look.image)), photo({ parts, glow: { color: '#6f8fd6', size: 0.9 } }));
    assert.equal(looks.length, 2, 'it asked for the photo, then for the shapes');
    assert.ok(looks[1].parts.length > parts.length, 'the shapes come with their halo');
    assert.equal(looks[1].image, undefined);
    assert.match(warnings[0], /couldn't show the photo figure "assets\/ghost\.png".*Showing the shapes in addons\.watcher\.parts instead/);
    watcher.stop();
  } finally {
    console.warn = warn;
  }
}));

test('with only a photo, and a space that can\'t show it, start fails with the space\'s message', () => withBrowserGlobals(async () => {
  await assert.rejects(start(fakeSdk(recordingActor([], (look) => look.image)), photo()), /addActor\(look\): look needs parts or a model/);
}));

test('without a figure, start asks for parts or a model, as before', () => withBrowserGlobals(async () => {
  const looks = [];
  (await start(fakeSdk(recordingActor(looks)), { position: [0, 0, -2], parts })).stop();
  (await start(fakeSdk(recordingActor(looks)), { position: [0, 0, -2], model: 'assets/ghost.glb' })).stop();
  assert.deepEqual(looks, [{ parts, id: 'watcher' }, { model: 'assets/ghost.glb', id: 'watcher' }]);
}));

test('a photo is a plane, so it needs no Three.js in the addon', async () => {
  const { readFileSync } = await import('node:fs');
  for (const file of ['core.js', 'web.js', 'index.js']) {
    assert.doesNotMatch(readFileSync(new URL(`../sdk/addons/watcher/${file}`, import.meta.url), 'utf8'), /from ['"]three/, file);
  }
});
