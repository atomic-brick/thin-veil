// Tests for stages (spec study-restyle, 11.3): where she is as the time runs down. She is
// hidden until the first stage, and goes to each place when it and the spot she leaves are out
// of view. She keeps her own count, from the timer's seconds, so it runs in calm mode too.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  watcherProblems, checkWatcherSettings, createWatcher, watcherFrame, watcherEvent,
  stagesProblems, placesProblems, sortStages, stageAt, resolveStage, createCountdown, startCountdown, stopCountdown, secondsLeft,
  BEHIND_DISTANCE,
} from '../sdk/addons/watcher/core.js';

const DEG = Math.PI / 180;
const near = (actual, expected, message, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} is not ${expected}`);

const home = [1.4, 0, 1.5];
const inside = [1.1, 0, 1.0];
const parts = [{ shape: 'cylinder', size: [0.5, 1, 0.45], position: [0, 0.5, 0], color: '#6f6f73' }];
const study = [
  { at: 240, position: 'mirror' },
  { at: 180, position: 'corner' },
  { at: 90, position: inside, calm: false },
  { at: 30, position: 'behind', calm: false },
];
const settings = (extra = {}) => checkWatcherSettings({
  position: home, parts, moveWhenUnseen: true, stages: study, mirror: { position: [-1.99, 1, 0.55], facing: [1, 0], size: [0.49, 0.74] }, ...extra,
});
const looking = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
const lookingAt = (x, z) => looking(Math.atan2(-x, -z));
/** The player looks along -z, away from everything behind them (z > 0). */
const ahead = looking(0);
/** The player looks toward the back wall, at her corner. */
const atCorner = lookingAt(home[0], home[2]);

/** A watcher whose count has started at time 0, on a 300-second timer. */
function started(extra = {}, modes = {}) {
  const state = createWatcher(settings(extra), { totalSeconds: 300, ...modes });
  watcherEvent(state, 'calibrated', { now: 0 });
  return state;
}
const at = (state, seconds, rotation = ahead, player = { x: 0, z: 0 }) => {
  // The time `seconds` after the start, in milliseconds, a frame or two so the state settles.
  const now = seconds * 1000;
  watcherFrame(state, { now: now - 16, player, rotation });
  return watcherFrame(state, { now, player, rotation });
};

test('stagesProblems names the stage and field, and says how to fix it', () => {
  const where = (stages, context, field) => stagesProblems(stages, context).filter((problem) => problem.where === field).map((problem) => problem.message);
  assert.deepEqual(stagesProblems(study, { hasMirror: true }), []);
  assert.deepEqual(stagesProblems(undefined), []);
  assert.match(stagesProblems([])[0].message, /at least one stage, such as/);
  assert.match(stagesProblems('later')[0].message, /must be a list/);
  assert.match(where([5], {}, 'stages[0]')[0], /must be an object/);
  assert.match(where([{ position: 'corner' }], {}, 'stages[0].at')[0], /seconds left on the timer/);
  assert.match(where([{ at: -1, position: 'corner' }], {}, 'stages[0].at')[0], /0 or more/);
  assert.match(where([{ at: 5, position: 'corner' }, { at: 5, position: 'behind' }], {}, 'stages[1].at')[0], /like another stage/);
  assert.match(where([{ at: 5 }], {}, 'stages[0].position')[0], /is needed: \[x, y, z\]/);
  assert.match(where([{ at: 5, position: [1, 2] }], {}, 'stages[0].position')[0], /is needed/);
  assert.match(where([{ at: 5, position: 'doorway' }], {}, 'stages[0].position')[0], /isn't a place.*add the name to places/);
  assert.deepEqual(where([{ at: 5, position: 'doorway' }], { places: { doorway: [0, 0, -1] } }, 'stages[0].position'), [], 'a name in places is fine');
  assert.match(where([{ at: 5, position: 'mirror' }], { hasMirror: false }, 'stages[0].position')[0], /watcher has no mirror/);
  assert.match(where([{ at: 5, position: 'corner', calm: 'no' }], {}, 'stages[0].calm')[0], /must be true or false/);
  assert.match(where([{ at: 5, position: 'corner', when: 1 }], {}, 'stages[0].when')[0], /isn't a field here/);
  assert.match(placesProblems([])[0].message, /must be an object of names and places/);
  assert.match(placesProblems({ behind: [0, 0, 0] })[0].message, /already means something/);
  assert.match(placesProblems({ doorway: [0, 0] })[0].message, /must be \[x, y, z\]/);
  assert.deepEqual(placesProblems({ doorway: [0, 0, -1] }), []);
  assert.match(watcherProblems({ position: home, parts, stages: [{ at: 5, position: 'mirror' }] })[0].message, /watcher has no mirror|isn't a field/);
});

test('stages are sorted latest first, and stageAt is the last stage whose time has come', () => {
  const sorted = sortStages([...study].reverse());
  assert.deepEqual(sorted.map((stage) => stage.at), [240, 180, 90, 30]);
  assert.deepEqual(sorted.map((stage) => stage.calm), [true, true, false, false], 'calm is true unless it says false');
  assert.equal(stageAt(sorted, 300, false), -1, 'hidden before the first');
  assert.equal(stageAt(sorted, 241, false), -1);
  assert.equal(stageAt(sorted, 240, false), 0);
  assert.equal(stageAt(sorted, 200, false), 0);
  assert.equal(stageAt(sorted, 180, false), 1);
  assert.equal(stageAt(sorted, 91, false), 1);
  assert.equal(stageAt(sorted, 60, false), 2);
  assert.equal(stageAt(sorted, 30, false), 3);
  assert.equal(stageAt(sorted, 0, false), 3);
  assert.equal(stageAt(sorted, 60, true), 1, 'in calm mode, the stages that say calm: false are passed over');
  assert.equal(stageAt(sorted, 0, true), 1);
  assert.equal(stageAt(sorted, 200, true), 0);
});

test('resolveStage: a point, a name, the corner, behind the player, the mirror and nowhere', () => {
  const context = { home, places: { doorway: [0.9, 0, -1.6] }, player: { x: 0, z: 0 }, forward: [0, -1] };
  assert.deepEqual(resolveStage({ position: [1, 0, 2] }, context), { kind: 'place', position: [1, 0, 2] });
  assert.deepEqual(resolveStage({ position: 'corner' }, context), { kind: 'place', position: home });
  assert.deepEqual(resolveStage({ position: 'doorway' }, context), { kind: 'place', position: [0.9, 0, -1.6] });
  assert.deepEqual(resolveStage({ position: 'mirror' }, context), { kind: 'mirror', position: null });
  assert.deepEqual(resolveStage({ position: 'hidden' }, context), { kind: 'hidden', position: null });
  const behind = resolveStage({ position: 'behind' }, context);
  assert.deepEqual(behind.position.map((n) => Math.round(n * 1e9) / 1e9 + 0), [0, 0, BEHIND_DISTANCE], 'behind a player who looks along -z is +z');
  near(BEHIND_DISTANCE, 1.2);
  const turned = resolveStage({ position: 'behind' }, { ...context, player: { x: 1, z: 1 }, forward: [1, 0] });
  near(turned.position[0], 1 - 1.2);
  near(turned.position[2], 1);
  assert.deepEqual(resolveStage({ position: 'behind' }, { ...context, forward: null }).position, [0, 0, BEHIND_DISTANCE], 'with no view, they look along -z');
});

test('the countdown: the whole total before it starts, then down, stopped when the game ends', () => {
  const countdown = createCountdown(300);
  assert.equal(secondsLeft(countdown, 5000), 300);
  startCountdown(countdown, 1000);
  assert.equal(secondsLeft(countdown, 1000), 300);
  near(secondsLeft(countdown, 61_000), 240);
  assert.equal(secondsLeft(countdown, 10_000_000), 0, 'never below 0');
  stopCountdown(countdown, 61_000);
  near(secondsLeft(countdown, 500_000), 240, 'stopped');
  startCountdown(countdown, 100_000);
  near(secondsLeft(countdown, 160_000), 240, 'and it can start again in full');
});

test('stages need the timer, and the check says so', () => {
  assert.throws(() => createWatcher(settings()), /stages count down from the timer addon.*addons\.timer with seconds/);
  assert.throws(() => createWatcher(settings(), { totalSeconds: 0 }), /stages count down/);
  assert.doesNotThrow(() => createWatcher(settings(), { totalSeconds: 300 }));
  const plain = createWatcher(checkWatcherSettings({ position: home, parts }));
  assert.equal(plain.stage.mode, 'room', 'without stages she is in the room from the start');
  assert.equal(plain.countdown, null);
});

test('she is hidden until the first stage, then only in the mirror, then in her corner, inside the room, and behind the player', () => {
  const state = started();
  let pose = at(state, 1);
  assert.deepEqual([pose.mode, pose.stage, pose.opacity], ['hidden', -1, 0], 'hidden at the start');
  pose = at(state, 59);
  assert.deepEqual([pose.mode, pose.stage, pose.opacity], ['hidden', -1, 0], 'still hidden at 4:01');
  pose = at(state, 61);
  assert.deepEqual([pose.mode, pose.stage, pose.opacity], ['mirror', 0, 0], 'at 4:00, only in the mirror: not in the room');
  pose = at(state, 121);
  assert.deepEqual([pose.mode, pose.stage], ['room', 1], 'at 3:00, in the room');
  assert.equal(pose.opacity, 1);
  assert.deepEqual(state.position, home, 'in her far corner');
  pose = at(state, 211);
  assert.equal(pose.stage, 2);
  assert.deepEqual(state.position, inside, 'at 1:30, inside the room');
  pose = at(state, 271);
  assert.equal(pose.stage, 3);
  near(state.position[0], 0, 'at 0:30, behind the player');
  near(state.position[2], BEHIND_DISTANCE);
  assert.ok(pose.opacity > 0);
});

test('she waits for the player to look away before she appears, moves, or goes', () => {
  const state = started();
  at(state, 121, ahead);
  assert.equal(state.stage.index, 1, 'in her corner, with the player looking away from it');
  // At 1:30 the player stares at her corner, and she is in view: she stays.
  const stare = at(state, 211, atCorner);
  assert.equal(stare.inView, true);
  assert.equal(stare.stage, 1, 'frozen, in view');
  assert.deepEqual(state.position, home);
  for (let s = 212; s < 230; s++) at(state, s, atCorner);
  assert.deepEqual(state.position, home, 'still, while she is looked at');
  // The moment they look away, she is placed.
  const away = at(state, 231, ahead);
  assert.equal(away.stage, 2);
  assert.deepEqual(state.position, inside);
});

test('she doesn\'t appear in a spot the player is looking at, even when she was hidden', () => {
  const state = started();
  // The player looks at her corner from the first second, and the first place she needs is the corner... via stage 1.
  at(state, 61, atCorner);
  assert.equal(state.stage.mode, 'mirror', 'the mirror stage takes no spot in the room, so it comes');
  at(state, 125, atCorner);
  assert.equal(state.stage.mode, 'mirror', 'the corner is in view, so she does not appear there');
  assert.equal(state.stage.index, 0);
  at(state, 126, ahead);
  assert.equal(state.stage.mode, 'room', 'she appears as soon as the player looks away');
  assert.equal(state.stage.index, 1);
});

test('the stage behind the player is behind where they look now', () => {
  const state = started({ stages: [{ at: 100, position: 'behind' }] });
  // The player looks along +x.
  const east = looking(-90 * DEG);
  const pose = at(state, 201, east);
  assert.equal(pose.mode, 'room');
  near(state.position[0], -BEHIND_DISTANCE, 'behind a player who looks east is to the west', 1e-6);
  near(state.position[2], 0, 'on their line', 1e-6);
});

test('calm mode passes over the stages that say calm: false, and the count still runs without the timer', () => {
  const state = started({}, { calm: true });
  at(state, 61);
  assert.equal(state.stage.mode, 'mirror');
  at(state, 121);
  assert.deepEqual([state.stage.mode, state.stage.index], ['room', 1]);
  at(state, 211);
  at(state, 280);
  assert.equal(state.stage.index, 1, 'no stages after the corner');
  assert.deepEqual(state.position, home);
  // Turning calm mode on during play stops her where she is, too.
  const live = started();
  at(live, 121);
  watcherEvent(live, 'calm', true);
  at(live, 211);
  assert.equal(live.stage.index, 1);
});

test('without moveWhenUnseen she walks to a new stage, in view or not', () => {
  const state = started({ moveWhenUnseen: false });
  at(state, 121, atCorner);
  assert.deepEqual([state.stage.mode, state.stage.index], ['hidden', -1], 'she comes from nowhere only where the player is not looking');
  // The player looks away, so she appears, and then stares at her while she walks.
  at(state, 150, ahead);
  assert.deepEqual([state.stage.mode, state.stage.index], ['room', 1]);
  const first = at(state, 211, atCorner);
  assert.equal(first.stage, 2, 'the stage comes, and she starts walking');
  assert.notDeepEqual(state.position, inside, 'she is on her way');
  for (let s = 212; s < 230; s++) at(state, s, atCorner);
  assert.deepEqual(state.position, inside, 'and she gets there, in view');
});

test('the mirror stage and the hidden stage take her out of the room, only when unseen if she is careful', () => {
  const state = started({ stages: [{ at: 250, position: 'corner' }, { at: 200, position: 'mirror' }, { at: 100, position: 'hidden' }] });
  at(state, 51, ahead);
  assert.equal(state.stage.mode, 'room');
  at(state, 101, atCorner);
  assert.equal(state.stage.mode, 'room', 'in view, she does not vanish in front of the player');
  at(state, 102, ahead);
  assert.equal(state.stage.mode, 'mirror');
  at(state, 201, ahead);
  assert.equal(state.stage.mode, 'hidden');
  assert.equal(at(state, 202, ahead).opacity, 0);
});

test('the timer events: the count starts at the first calibration, and a new scene starts it again in full', () => {
  const state = createWatcher(settings(), { totalSeconds: 300 });
  watcherFrame(state, { now: 5000, rotation: ahead });
  assert.equal(secondsLeft(state.countdown, 5000), 300, 'not started');
  watcherEvent(state, 'calibrated', { now: 10_000 });
  near(secondsLeft(state.countdown, 70_000), 240);
  watcherEvent(state, 'calibrated', { now: 50_000 });
  near(secondsLeft(state.countdown, 70_000), 240, 'a second calibration does not restart it');
  at(state, 200, ahead);
  assert.ok(state.stage.index >= 0);
  watcherEvent(state, 'scene:loaded', { now: 300_000 });
  assert.equal(state.stage.index, -1, 'back to hidden');
  assert.equal(state.stage.mode, 'hidden');
  near(secondsLeft(state.countdown, 300_000), 300, 'the count starts again in full');
  watcherEvent(state, 'game:ended', { result: 'win', now: 360_000 });
  near(secondsLeft(state.countdown, 900_000), 240, 'the game ending stops it');
});

test('the approach waits for her to be in the room, and a hidden watcher does not glide', () => {
  const state = started({ approach: { seconds: 2 } });
  at(state, 10);
  watcherEvent(state, 'game:ended', { result: 'timeout', now: 10_000 });
  assert.equal(state.phase, 'watching', 'she was hidden, so there is no approach');
  const room = started({ approach: { seconds: 2 } });
  at(room, 121);
  watcherEvent(room, 'game:ended', { result: 'timeout', now: 121_000 });
  assert.equal(room.phase, 'approaching');
});

test('calm mode from the start: she never goes inside the room or behind the player, however long it runs', () => {
  const state = started({}, { calm: true });
  const seen = new Set();
  for (let s = 1; s <= 300; s += 1) {
    const pose = at(state, s);
    seen.add(`${pose.mode}:${pose.stage}`);
    if (pose.mode === 'room' && s > 125) {
      assert.deepEqual(state.position, home, `at ${s} s she is still in her corner`);
      assert.ok(Math.hypot(state.position[0], state.position[2]) > 2, 'never within 2 m of the player');
    }
  }
  assert.deepEqual([...seen].sort(), ['hidden:-1', 'mirror:0', 'room:1'], 'only the stages that calm mode allows: nothing, the mirror, and the corner');
});

test('calm mode turned on after she has gone past the corner: she goes back to it, when she can\'t be seen', () => {
  const state = started();
  at(state, 211);
  at(state, 271);
  assert.equal(state.stage.index, 3, 'behind the player, in the last 30 seconds');
  near(state.position[2], BEHIND_DISTANCE);
  watcherEvent(state, 'calm', true);
  // The player looks right at where she stands behind them: she waits.
  const around = looking(180 * DEG);
  at(state, 273, around);
  assert.equal(state.stage.index, 3, 'she doesn\'t vanish in front of the player');
  assert.ok(state.position[2] > 1, 'still behind them');
  // They look away: she is back in her corner.
  at(state, 275, ahead);
  assert.equal(state.stage.index, 1, 'back at the last stage calm mode allows');
  assert.deepEqual(state.position, home);
  at(state, 290, ahead);
  assert.equal(state.stage.index, 1, 'and she stays');
});

test('calm mode turned on while she is inside the room: she goes back to the corner, and not farther', () => {
  const state = started();
  at(state, 211);
  assert.equal(state.stage.index, 2);
  assert.deepEqual(state.position, inside);
  watcherEvent(state, 'calm', true);
  at(state, 212);
  assert.deepEqual([state.stage.mode, state.stage.index], ['room', 1]);
  assert.deepEqual(state.position, home);
});

test('without moveWhenUnseen she walks back to the corner when calm mode comes on', () => {
  const state = started({ moveWhenUnseen: false });
  at(state, 121);
  at(state, 211);
  assert.equal(state.stage.index, 2);
  for (let s = 212; s < 220; s++) at(state, s);
  assert.deepEqual(state.position, inside);
  watcherEvent(state, 'calm', true);
  at(state, 221);
  assert.equal(state.stage.index, 1, 'the stage changes at once, and she is on her way');
  for (let s = 222; s < 240; s++) at(state, s);
  assert.deepEqual(state.position, home, 'and she gets there');
});

test('turning calm mode off again puts her at the stage that the time calls for, and on from there', () => {
  const state = started();
  at(state, 211);
  watcherEvent(state, 'calm', true);
  at(state, 215);
  assert.equal(state.stage.index, 1);
  watcherEvent(state, 'calm', false);
  at(state, 216);
  assert.equal(state.stage.index, 2, 'the stage for the time has come: 1:30 has passed, so inside the room is the stage');
  at(state, 271);
  assert.equal(state.stage.index, 3);
});
