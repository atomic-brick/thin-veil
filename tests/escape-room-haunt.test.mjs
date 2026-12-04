// Tests for the haunted Silent Study (spec study-restyle, 12): what haunt.js decides, how the
// ghost goes through the stages with the study's own settings, and the caught ending.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { layout as scene } from '../apps/escape-room/scene.js';
import {
  nearness, candleFor, heartbeatFast, breathing, whisperDue, nextDelay, pickEvent, caughtPlan,
  NEAR_START, NEAR_FULL, CANDLE_LOWEST, CANDLE_FLICKER, CANDLE_FLICKER_HARDEST, FAST_BELOW, SLOW_ABOVE, BREATH_BELOW, BREATH_ABOVE,
  WHISPER_WITHIN, HEARTBEAT_SECONDS, BEAT_MS, RANDOM_BETWEEN,
} from '../apps/escape-room/haunt.js';
import { lightControlProblem } from '../sdk/space/core/light-control.js';
import { checkWatcherSettings, createWatcher, watcherFrame, watcherEvent, BEHIND_DISTANCE } from '../sdk/addons/watcher/core.js';

const root = new URL('../apps/escape-room/', import.meta.url);
const main = readFileSync(new URL('main.js', root), 'utf8');
const css = readFileSync(new URL('style.css', root), 'utf8');
const near = (actual, expected, message, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} is not ${expected}`);

test('she is near from 4 m, and the candle dims to 40 percent and flickers harder as she comes', () => {
  assert.equal(nearness(5), 0);
  assert.equal(nearness(NEAR_START), 0);
  assert.equal(nearness(NEAR_FULL), 1);
  assert.equal(nearness(0.3), 1);
  near(nearness(2.6), 0.5);
  assert.equal(nearness(Number.NaN), 0);
  assert.equal(candleFor(4.5), null, 'far: the candle is as scene.js has it');
  assert.deepEqual(candleFor(NEAR_FULL), { intensity: CANDLE_LOWEST, flicker: { amount: CANDLE_FLICKER_HARDEST.amount, speed: CANDLE_FLICKER_HARDEST.speed } });
  assert.equal(CANDLE_LOWEST, 0.4);
  const levels = [3.5, 3, 2.5, 2, 1.5, 1.2].map((metres) => candleFor(metres));
  for (let k = 1; k < levels.length; k++) {
    assert.ok(levels[k].intensity <= levels[k - 1].intensity, 'dimmer as she nears');
    assert.ok(levels[k].flicker.amount >= levels[k - 1].flicker.amount, 'and a harder flicker');
    assert.ok(levels[k].flicker.speed >= levels[k - 1].flicker.speed);
  }
  for (const metres of [3.9, 3, 2, 1.2]) assert.equal(lightControlProblem(candleFor(metres)), null, `${metres} m is a valid setLight`);
  const own = scene.scenes[0].lights.find((light) => light.id === 'candle').flicker;
  assert.deepEqual({ ...CANDLE_FLICKER }, own, 'the flicker it starts from is the candle\'s own');
  assert.ok(CANDLE_FLICKER_HARDEST.amount <= 0.4 && CANDLE_FLICKER_HARDEST.speed <= 3, 'never past what the SDK allows, so it never flashes');
});

test('the heartbeat is fast below 3 m, slow again over 3.4 m, and stays as it is between', () => {
  assert.equal(heartbeatFast(2.9, false), true);
  assert.equal(heartbeatFast(3.5, true), false);
  assert.equal(heartbeatFast(3.2, true), true, 'between: it stays fast');
  assert.equal(heartbeatFast(3.2, false), false, 'between: and it stays slow');
  assert.deepEqual([FAST_BELOW, SLOW_ABOVE], [3, 3.4]);
  assert.deepEqual({ ...BEAT_MS }, { slow: 800, fast: 500 }, 'the phone pulses to the loops: 0.8 s and 0.5 s');
  assert.equal(HEARTBEAT_SECONDS, 60);
});

test('her breath comes under 3.5 m and goes over 4.2 m, and she whispers once, within 1.5 m', () => {
  assert.equal(breathing(3, false), true);
  assert.equal(breathing(5, true), false);
  assert.equal(breathing(4, true), true);
  assert.equal(breathing(4, false), false);
  assert.deepEqual([BREATH_BELOW, BREATH_ABOVE], [3.5, 4.2]);
  assert.equal(whisperDue(1.4, false), true);
  assert.equal(whisperDue(1.4, true), false, 'only once');
  assert.equal(whisperDue(1.6, false), false);
  assert.equal(WHISPER_WITHIN, 1.5);
});

test('odd things happen every 18 to 40 seconds: the music box plays three notes, or a book falls, once', () => {
  assert.deepEqual([...RANDOM_BETWEEN], [18, 40]);
  assert.equal(nextDelay(() => 0), 18_000);
  assert.equal(nextDelay(() => 1), 40_000);
  assert.equal(nextDelay(() => 0.5), 29_000);
  assert.equal(pickEvent(() => 0.1, false), 'music-box-notes');
  assert.equal(pickEvent(() => 0.9, false), 'book-fall');
  assert.equal(pickEvent(() => 0.9, true), 'music-box-notes', 'the book falls once, then it is the music box');
});

test('caught: the candle goes out, black for 1 s, her face for 1.5 s with a whisper, then the ending', () => {
  const plan = caughtPlan({ calm: false, reduceMotion: false });
  assert.equal(plan.gentle, false);
  assert.deepEqual(plan.steps, [{ at: 0, do: 'candle-out' }, { at: 0, do: 'black' }, { at: 1000, do: 'face' }, { at: 1000, do: 'whisper' }]);
  assert.equal(plan.end, 1000 + 1500, 'the face stays 1.5 s, and then the ending shows');
  assert.equal(plan.end / 1000, scene.endings.delaySeconds, 'the scene\'s ending waits exactly that long');
});

test('with calm mode or reduce motion nothing is sudden: the candle goes out and the view fades to black, with no face and no whisper', () => {
  for (const modes of [{ calm: true, reduceMotion: false }, { calm: false, reduceMotion: true }, { calm: true, reduceMotion: true }]) {
    const plan = caughtPlan(modes);
    assert.equal(plan.gentle, true);
    assert.deepEqual(plan.steps.map((step) => step.do), ['candle-out', 'fade']);
    assert.equal(plan.end, scene.endings.delaySeconds * 1000);
  }
});

const settings = checkWatcherSettings(scene.addons.watcher);
const looking = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
/** The player at the calibration spot, looking along -z, at the door: away from her corner and from behind them. */
const ahead = looking(0);
const second = (state, seconds, rotation = ahead) => {
  watcherFrame(state, { now: seconds * 1000 - 16, player: { x: 0, z: 0 }, rotation });
  return watcherFrame(state, { now: seconds * 1000, player: { x: 0, z: 0 }, rotation });
};
const started = (modes = {}) => {
  const state = createWatcher(settings, { totalSeconds: scene.addons.timer.seconds, ...modes });
  watcherEvent(state, 'calibrated', { now: 0 });
  return state;
};

test('the study\'s ghost: hidden until 4:00, only in the mirror at 4:00, in her corner at 3:00, inside the room at 1:30, behind you in the last 30 s', () => {
  assert.deepEqual(scene.addons.watcher.stages.map((stage) => stage.at), [240, 180, 90, 30], '4:00, 3:00, 1:30 and 0:30 left');
  assert.deepEqual(scene.addons.watcher.stages.map((stage) => stage.calm), [undefined, undefined, false, false]);
  const state = started();
  let pose = second(state, 30);
  assert.deepEqual([pose.mode, pose.opacity, pose.reflection], ['hidden', 0, null], 'hidden at 4:30 left... 270 s');
  pose = second(state, 61);
  assert.equal(pose.mode, 'mirror', 'at 4:00 she is only in the mirror');
  assert.equal(pose.opacity, 0, 'not in the room');
  assert.ok(pose.reflection.opacity > 0, 'but in the glass, seen from the middle of the room, standing in her corner');
  pose = second(state, 121);
  assert.equal(pose.mode, 'room');
  assert.deepEqual(state.position, [1.4, 0.1, 1.5], 'at 3:00 in the far corner, her hem 0.1 m above the floor');
  assert.equal(pose.distance === null || pose.distance === 2.05, true);
  pose = second(state, 211);
  assert.deepEqual(state.position, [1.1, 0.1, 1], 'at 1:30 inside the room');
  pose = second(state, 271);
  near(Math.hypot(state.position[0], state.position[2]), BEHIND_DISTANCE, 'in the last 30 s 1.2 m from the player');
  assert.ok(state.position[2] > 0, 'behind someone who looks at the door, at -z');
});

test('she waits for the player to look away, and freezes, facing them, while they look', () => {
  const state = started();
  second(state, 121);
  const atCorner = looking(Math.atan2(-1.4, -1.5));
  const stare = second(state, 211, atCorner);
  assert.equal(stare.inView, true);
  assert.equal(state.stage.index, 1, 'at 1:30 she is still in her corner while the player stares at it');
  assert.deepEqual(state.position, [1.4, 0.1, 1.5]);
  assert.ok(Math.abs(stare.yaw - Math.atan2(-1.4, -1.5)) < 1e-6, 'facing the player');
  second(state, 215, ahead);
  assert.equal(state.stage.index, 2, 'and she is inside the room as soon as they look away');
});

test('in calm mode she goes no further than her corner', () => {
  const state = started({ calm: true });
  for (const seconds of [61, 121, 211, 271]) second(state, seconds);
  assert.deepEqual([state.stage.mode, state.stage.index], ['room', 1]);
  assert.deepEqual(state.position, [1.4, 0.1, 1.5]);
});

test('with reduce motion she is placed, never walking in view, and has no snaps or tilt', () => {
  const state = started({ reduceMotion: true });
  for (const seconds of [61, 121, 211, 271]) {
    const pose = second(state, seconds);
    assert.equal(pose.snapped, false);
    assert.equal(pose.tilt, 0);
    assert.equal(pose.position[1], state.position[1], 'and no float: she stays at her stage\'s height');
  }
  assert.equal(state.stage.index, 3);
});

test('scene.js has the haunting: ids for the candle, a hidden book that falls, a flame, and the sounds', () => {
  const study = scene.scenes[0];
  assert.equal(study.lights.find((light) => light.id === 'candle').castShadow, true, 'the candle is still the light with the shadow');
  const book = study.objects.find((item) => item.id === 'fallen-book');
  assert.equal(book.hidden, true);
  assert.deepEqual(book.abilities.open.slide, [0, -(book.position[1] - book.size[1] / 2), 0], 'it slides down to rest on the floor');
  assert.ok(study.particles.some((emitter) => emitter.kind === 'flame' && emitter.at === 'candle-flame'), 'the candle has a flame');
  assert.deepEqual(study.sounds.filter((sound) => sound.at === 'fallen-book').map((sound) => sound.id), ['book-thud']);
  assert.equal(scene.addons.watcher.approach, false);
  assert.deepEqual(scene.addons.watcher.mirror.facing, [1, 0]);
});

test('main.js does the haunting with haunt.js, and the caught ending has a gentle way', () => {
  assert.match(main, /import \{[^}]*candleFor[^}]*\} from '\.\/haunt\.js'/);
  assert.match(main, /on\('watcher:distance'/);
  assert.match(main, /setLight\('candle', candle\)/);
  assert.match(main, /setLight\('candle', \{ intensity: 0, flicker: false \}\)/, 'the candle goes out');
  assert.match(main, /hide\('candle-flame'\)/);
  assert.match(main, /navigator\.vibrate/);
  assert.match(main, /settings\.vibration === false \|\| reducedMotion\(settings\)/, 'no pulse when Vibration is off, or reduce motion is on');
  assert.match(main, /if \(settings\.calm \|\| state\.ended/, 'calm mode has none of the proximity effects');
  assert.match(main, /const calm = settings\.calm === true;/);
  assert.match(main, /const still = reducedMotion\(settings\);/);
  assert.match(main, /caughtPlan\(\{ calm, reduceMotion: still \}\)/);
  assert.match(main, /overlay\('study-dark'\)/);
  assert.match(main, /overlay\('study-face'\)/);
  assert.match(main, /show\('fallen-book'\);\s*open\('fallen-book'\)/, 'the book is shown, then slides down');
  assert.match(main, /on\('object:opened', 'fallen-book', \(\) => playSound\('book-thud'\)\)/, 'and thuds when it lands');
});

test('style.css has the black layer and the face, and the face has no image unless there is a photo', () => {
  assert.match(css, /\.study-dark \{[^}]*background: #000;[^}]*opacity: 0;/);
  assert.match(css, /\.study-dark-slow \{\s*transition: opacity 1\.5s ease;/);
  assert.match(css, /\.study-face \{[^}]*radial-gradient/);
  assert.match(css, /var\(--study-face-photo\)/);
  assert.deepEqual(css.match(/url\([^)]*\)/g), ['url("assets/fonts/Creepster-Regular.ttf")'], 'the only file the stylesheet names is the caught ending\'s font; main.js sets the photo');
  const layers = css.match(/\.study-(dark|face)[^{]*\{[^}]*z-index: (\d+)/g) ?? [];
  assert.ok(layers.length >= 2, 'both layers are above the room and below the screens (10 and up)');
  for (const layer of layers) assert.ok(Number(layer.match(/z-index: (\d+)/)[1]) < 10);
});

test('the face fades in at once, and grows slowly, once: nothing flashes', () => {
  const grow = css.match(/animation: study-face-grow ([\d.]+)s linear forwards/);
  assert.ok(grow && Number(grow[1]) >= 1.5, 'it grows for the whole 1.5 s, and doesn\'t repeat');
  assert.doesNotMatch(css, /animation:[^;]*infinite[^;]*study-(dark|face)/);
});

test('the caught ending\'s font is Creepster from assets/fonts/, with its license next to it, and it is small', () => {
  assert.match(css, /@font-face \{\s*font-family: Creepster;\s*src: url\("assets\/fonts\/Creepster-Regular\.ttf"\) format\("truetype"\);/);
  assert.ok(existsSync(new URL('assets/fonts/Creepster-Regular.ttf', root)), 'the font file is there');
  const license = readFileSync(new URL('assets/fonts/OFL.txt', root), 'utf8');
  assert.match(license, /SIL OPEN FONT LICENSE/i, 'OFL.txt is next to the font');
  assert.ok(statSync(new URL('assets/fonts/Creepster-Regular.ttf', root)).size < 200_000, 'a small font');
  assert.match(main, /document\.fonts\?\.load\('48px Creepster'\)/, 'main.js loads it ahead of the end screen');
  assert.match(readFileSync(new URL('index.html', root), 'utf8'), /default-src 'self'/, 'the page\'s policy only allows this site, which covers fonts');
});

test('the YOU DIED screen: black and full-screen, blood red Creepster letters, thin drips that grow once in 2 s, and no gore', () => {
  const screen = css.slice(css.indexOf('The caught ending\'s end screen'));
  assert.match(screen, /\.tv-ui-end\[open\] \{[^}]*position: fixed;[^}]*inset: 0;/, 'full-screen');
  assert.match(screen, /#000;\s*box-shadow: none;/, 'on black');
  assert.match(screen, /h2 \{[^}]*linear-gradient\(180deg, #c1121f[^}]*#8b0000 100%\)/, 'the letters run from #c1121f to #8b0000');
  assert.match(screen, /font-family: Creepster, Georgia/, 'with Georgia to fall back on');
  assert.match(screen, /rgb\(100 0 0 \/ 30%\)/, 'a faint dark-red glow');
  assert.match(screen, /repeating-linear-gradient/, 'and a little grain');
  const drips = screen.match(/h2::after \{[^}]*animation: study-drip ([\d.]+)s [^;]*backwards;/);
  assert.ok(drips && Number(drips[1]) === 2, 'the drips grow over 2 s, once');
  assert.doesNotMatch(screen, /infinite/, 'and nothing repeats or flashes');
  assert.equal((screen.match(/linear-gradient\(90deg, transparent 0 32%/g) ?? []).length, 4, 'four thin drips, each with a drop');
  assert.doesNotMatch(css, /url\([^)]*(blood|gore)/i);
  assert.match(scene.endings.timeout.text, /^The candle burned out\. She found you\.$/);
});

test('reduce motion keeps the red text and the drips, without the growing; calm mode has no YOU DIED', () => {
  assert.match(css, /body\.study-caught-still \.tv-ui-end h2::after \{\s*animation: none;/, 'reduce motion set in the app');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*html body\.study-caught \.tv-ui-end h2::after \{\s*animation: none;/, 'and on the device');
  assert.match(main, /document\.body\.classList\.add\(calm \? 'study-caught-calm' : 'study-caught'\)/);
  assert.match(main, /if \(still\) document\.body\.classList\.add\('study-caught-still'\)/);
  assert.match(main, /if \(calm\) softenEnding\(\)/);
  assert.match(main, /title\.textContent = 'The candle burned out\.'/, 'calm mode\'s title is the plain line');
  assert.match(main, /querySelector\('h2 ~ p'\)\?\.remove\(\)/, 'and the second line goes');
  assert.doesNotMatch(css, /study-caught-calm/, 'calm mode keeps the normal screen and its font: style.css has no rule for it');
});

test('only the caught ending is dressed: nothing in the win ending changes', () => {
  assert.equal(scene.endings.win.title, 'You escaped');
  const rules = css.slice(css.indexOf('The caught ending\'s end screen')).match(/^html [^{]*\{/gm) ?? [];
  assert.ok(rules.length > 5);
  for (const rule of rules) assert.match(rule, /study-caught/, `${rule} only applies once main.js has put study-caught on the body`);
  assert.equal((main.match(/classList\.add\(calm \?/g) ?? []).length, 1, 'and main.js puts it on in one place, when she catches the player');
});
