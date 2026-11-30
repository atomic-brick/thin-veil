// The watcher demo: the watcher addon with a stand-in for the space's
// addActor, a fake player and the shared events bus. Buttons play out a
// timeout, calm mode and reduce motion. With ?auto, a scripted check runs and
// writes its result into #result, for a headless browser
// (node tests/fixtures/space-demo/headless.mjs --page tests/fixtures/watcher-demo/).

import { start } from '../../../sdk/addons/watcher/index.js';
import { createActorHost } from './actor-host.js';
import { woman } from './woman.js';

const $ = (selector) => document.querySelector(selector);
const auto = new URLSearchParams(window.location.search).has('auto');

// No sound, ever: count audio contexts and media that start playing.
const sounds = { contexts: 0, plays: 0 };
if (typeof window.AudioContext === 'function') {
  const Real = window.AudioContext;
  window.AudioContext = class extends Real {
    constructor(...args) {
      super(...args);
      sounds.contexts++;
    }
  };
}
const realPlay = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function play(...args) {
  sounds.plays++;
  return realPlay.apply(this, args);
};

const seen = [];
function createEvents() {
  const listeners = new Map();
  return {
    on(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
      return () => listeners.get(name)?.delete(fn);
    },
    off(name, fn) {
      listeners.get(name)?.delete(fn);
    },
    emit(name, detail = {}) {
      seen.push({ name, detail, time: performance.now() });
      const item = document.createElement('li');
      item.textContent = `${name} ${JSON.stringify(detail)}`;
      $('#log').prepend(item);
      for (const fn of [...(listeners.get(name) ?? [])]) fn(detail);
    },
  };
}

const events = createEvents();
const player = { x: 0, z: 0 };
const movement = { getPosition: () => ({ x: player.x, z: player.z }) };
const settings = { calm: false, reduceMotion: false };
const host = createActorHost($('#view'), () => player);
const sdk = { events, settings, movement, space: { addActor: (look) => host.addActor(look) } };
host.look([woman.position[0], 1.2, woman.position[2]]);

const setting = (name, value) => {
  settings[name] = value;
  events.emit('ui:setting-changed', { name, value });
};
$('#timeout').addEventListener('click', () => events.emit('game:ended', { result: 'timeout' }));
$('#reset').addEventListener('click', () => events.emit('scene:loaded', { id: 'demo' }));
$('#calm').addEventListener('change', (event) => setting('calm', event.target.checked));
$('#reduce').addEventListener('change', (event) => setting('reduceMotion', event.target.checked));
$('#move').addEventListener('click', () => {
  player.x = player.x === 0 ? 1.5 : 0;
});

// The scripted check
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const report = { ok: true, checks: [] };
const check = (name, pass, details) => {
  report.checks.push(details === undefined ? { name, pass: Boolean(pass) } : { name, pass: Boolean(pass), details });
  if (!pass) report.ok = false;
};
const DEG = Math.PI / 180;
const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const posesSince = (time) => host.poses.filter((pose) => pose.time >= time);
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const sameSpot = (a, b) => flat(a, b) < 1e-9;
const approachedSince = (time) => seen.filter((event) => event.name === 'watcher:approached' && event.time >= time);
/** Waits until `done()` is true, or `ms` passes. A busy machine draws fewer frames, and the watcher counts each as at most 0.1 s, so it can take longer than real time. */
async function waitFor(done, ms) {
  const end = performance.now() + ms;
  while (!done() && performance.now() < end) await wait(50);
}
/** Frame time between logged poses, with each frame counted as at most 0.1 s, as the addon counts it. */
function frameSeconds(poses) {
  let total = 0;
  for (let k = 1; k < poses.length; k++) total += Math.min(0.1, Math.max(0, poses[k].time - poses[k - 1].time) / 1000);
  return total;
}
const fps = (poses) => (poses.length > 1 ? ((poses.length - 1) / ((poses.at(-1).time - poses[0].time) / 1000)).toFixed(0) : '0');
/**
 * The fastest turn between two logged poses, in degrees per second, by frame
 * time, counting frames as at most 0.1 s. Poses in the same frame must not turn.
 */
function fastestTurn(poses) {
  let fastest = 0;
  for (let k = 1; k < poses.length; k++) {
    const turned = Math.abs(wrap(poses[k].yaw - poses[k - 1].yaw)) / DEG;
    const seconds = Math.min(0.1, (poses[k].time - poses[k - 1].time) / 1000);
    if (seconds <= 0) {
      if (turned > 1e-9) return Infinity;
      continue;
    }
    fastest = Math.max(fastest, turned / seconds);
  }
  return fastest;
}

async function runAuto() {
  const watcher = await start(sdk, woman);
  check('the figure is in the scene, built from shapes', host.actorCount() === 1);
  const first = watcher.getPose();
  check('it stands in its place, facing the calibration spot', sameSpot(first.position, woman.position) && Math.abs(wrap(first.yaw - Math.atan2(-1.2, 2.6))) < 1e-9, first);

  let since = performance.now();
  player.x = 2;
  const turnedSince = () => {
    const list = posesSince(since);
    return list.length > 1 ? Math.abs(wrap(list.at(-1).yaw - list[0].yaw)) / DEG : 0;
  };
  await waitFor(() => turnedSince() > 20, 8000);
  let poses = posesSince(since);
  const turned = turnedSince();
  check('turnToPlayer turns toward the player', turned > 20, `${turned.toFixed(1)}° in ${frameSeconds(poses).toFixed(2)} s of frame time, at ${fps(poses)} frames a second`);
  check('it turns at most 30° per second', fastestTurn(poses) <= 30.5, `${fastestTurn(poses).toFixed(1)}° per second at most`);

  for (const name of ['calm', 'reduceMotion']) {
    setting(name, true);
    since = performance.now();
    player.x = player.x === 2 ? -2 : 2;
    await wait(600);
    poses = posesSince(since);
    check(`with ${name} on, it doesn't turn`, poses.every((pose) => pose.yaw === poses[0].yaw), poses.length);
    setting(name, false);
  }

  player.x = 0;
  since = performance.now();
  events.emit('game:ended', { result: 'win' });
  await wait(500);
  check('winning doesn\'t bring it closer', posesSince(since).every((pose) => sameSpot(pose.position, woman.position)));

  since = performance.now();
  events.emit('game:ended', { result: 'timeout' });
  await waitFor(() => approachedSince(since).length > 0, 15000);
  await wait(300);
  poses = posesSince(since);
  const approached = approachedSince(since);
  const total = flat(woman.position, poses.at(-1).position);
  check('time running out brings it to the player, and says so once', approached.length === 1 && approached[0].detail.arrived === true, approached.map((event) => event.detail));
  const arrival = approached[0]?.time ?? Infinity;
  const glide = poses.filter((pose) => pose.time <= arrival);
  const glideSeconds = frameSeconds(glide);
  check('the glide takes the given 2 seconds of frame time, and never less in real time', approached.length === 1 && glideSeconds > 1.9 && glideSeconds < 2.15 && arrival - since >= 1900, `${glideSeconds.toFixed(2)} s of frame time, ${Math.round(arrival - since)} ms real, at ${fps(glide)} frames a second`);
  check('it stops 0.8 m from the player', Math.abs(Math.hypot(poses.at(-1).position[0] - player.x, poses.at(-1).position[2] - player.z) - 0.8) < 0.01, poses.at(-1).position);
  const firstFrames = glide.filter((pose, k) => frameSeconds(glide.slice(0, k + 1)) < 0.12);
  const lastFrames = glide.filter((pose, k) => glideSeconds - frameSeconds(glide.slice(0, k + 1)) < 0.12);
  const early = firstFrames;
  const late = lastFrames;
  const moved = (list) => (list.length > 1 ? flat(list[0].position, list.at(-1).position) : 0);
  check('it starts and stops slowly', moved(early) < total * 0.03 && moved(late) < total * 0.03, { first: moved(early).toFixed(4), last: moved(late).toFixed(4), total: total.toFixed(3) });
  check('it stays fully visible and turns no faster than 30° per second on the way', poses.every((pose) => pose.opacity === 1) && fastestTurn(poses) <= 30.5, fastestTurn(poses).toFixed(1));

  since = performance.now();
  events.emit('game:ended', { result: 'timeout' });
  await wait(500);
  check('a second timeout does nothing', approachedSince(since).length === 0 && posesSince(since).every((pose) => sameSpot(pose.position, poses.at(-1).position)));

  events.emit('scene:loaded', { id: 'demo' });
  await waitFor(() => watcher.getPose().opacity === 1, 3000);
  check('scene:loaded puts it back in its place', sameSpot(watcher.getPose().position, woman.position) && watcher.getPose().opacity === 1, watcher.getPose());

  setting('reduceMotion', true);
  since = performance.now();
  events.emit('game:ended', { result: 'timeout' });
  await waitFor(() => approachedSince(since).length > 0, 15000);
  await wait(300);
  poses = posesSince(since);
  const stop = poses.at(-1).position;
  check('with reduce motion, it fades out and back in near the player', approachedSince(since).length === 1 && poses.some((pose) => pose.opacity < 0.05) && poses.at(-1).opacity === 1 && Math.abs(Math.hypot(stop[0], stop[2]) - 0.8) < 0.01);
  check('with reduce motion, it never moves while it can be seen', poses.every((pose) => pose.opacity < 0.02 || sameSpot(pose.position, woman.position) || sameSpot(pose.position, stop)));
  setting('reduceMotion', false);
  events.emit('scene:loaded', { id: 'demo' });

  watcher.stop();
  const count = host.poses.length;
  await wait(200);
  check('stop() removes the figure and its frame loop', host.actorCount() === 0 && host.poses.length === count);

  const calmEvents = createEvents();
  const calmWatcher = await start({ ...sdk, events: calmEvents, settings: { calm: true } }, woman);
  since = performance.now();
  player.x = 2;
  calmEvents.emit('game:ended', { result: 'timeout' });
  await wait(2500);
  poses = posesSince(since);
  check('in calm mode it neither turns nor approaches', poses.every((pose) => sameSpot(pose.position, woman.position) && pose.yaw === poses[0].yaw) && approachedSince(since).length === 0);
  calmWatcher.stop();
  player.x = 0;

  const bad = await start(sdk, { position: [0, 0], parts: [] }).then(() => null, (error) => error.message);
  check('bad settings reject with every problem', /have 2 problems/.test(bad ?? ''), bad);
  const missing = await start({ events }, woman).then(() => null, (error) => error.message);
  check('without sdk.space.addActor, start says what is missing', /needs sdk\.space\.addActor\(look\)/.test(missing ?? ''), missing);
  check('the watcher played no sound', sounds.contexts === 0 && sounds.plays === 0, sounds);

  await start(sdk, woman);
  await wait(300);
}

async function runAll() {
  try {
    await runAuto();
  } catch (error) {
    check('the scripted check ran without errors', false, error instanceof Error ? `${error.message}\n${error.stack}` : String(error));
  }
  check('nothing was logged as an error', !window.watcherDemoErrors?.length, window.watcherDemoErrors);
  $('#result').textContent = JSON.stringify({ ...report, events: seen.map(({ name, detail }) => `${name} ${JSON.stringify(detail)}`) }, null, 2);
  document.title = report.ok ? 'PASS' : 'FAIL';
}

if (auto) {
  document.body.classList.add('auto');
  window.watcherDemoErrors = [];
  window.addEventListener('error', (event) => window.watcherDemoErrors.push(String(event.message)));
  window.addEventListener('unhandledrejection', (event) => window.watcherDemoErrors.push(String(event.reason)));
  runAll();
} else {
  start(sdk, woman).catch((error) => {
    $('#log').textContent = error.message;
  });
}
