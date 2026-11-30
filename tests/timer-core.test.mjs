// Tests for the timer addon's logic (spec events-ui, 6.1-6.5).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkTimerSettings, createTimerState, timerStep, secondsLeft, isLow, formatClock, LOW_MS, SETTING_NAME,
} from '../sdk/addons/timer/core.js';

/** Runs [event, time] steps and returns the last state and every time the game timed out. */
function run(state, steps) {
  const timeouts = [];
  for (const [event, time] of steps) {
    const result = timerStep(state, event, time);
    state = result.state;
    if (result.timeout) timeouts.push(time);
  }
  return { state, timeouts };
}

test('settings.seconds must be a positive number', () => {
  assert.deepEqual(checkTimerSettings({ seconds: 600 }), { seconds: 600 });
  for (const settings of [{}, { seconds: 0 }, { seconds: -5 }, { seconds: '600' }, { seconds: Infinity }, null, undefined]) {
    assert.throws(() => checkTimerSettings(settings), /^TypeError: Timer addon: settings\.seconds is .*\. In scene\.js, set it to the time limit in seconds/, JSON.stringify(settings));
  }
  assert.throws(() => checkTimerSettings({ seconds: '600' }), /settings\.seconds is "600"\./);
});

test('the countdown waits for the first calibration, then runs for the whole time limit', () => {
  let { state } = run(createTimerState(90), [['scene-loaded', 0], ['tick', 5000]]);
  assert.equal(state.phase, 'waiting');
  assert.equal(secondsLeft(state, 5000), null);
  ({ state } = run(state, [['calibrated', 10000], ['tick', 40000]]));
  assert.equal(state.phase, 'running');
  assert.equal(secondsLeft(state, 40000), 60);
  assert.equal(secondsLeft(state, 40001), 60, 'rounds up');
  assert.equal(formatClock(state.remaining), '1:00');
});

test('recalibrating doesn\'t restart the countdown', () => {
  const { state } = run(createTimerState(90), [['calibrated', 0], ['calibrated', 30000], ['tick', 30000]]);
  assert.equal(secondsLeft(state, 30000), 60);
});

test('time running out times the game out once, and stops the countdown', () => {
  const { state, timeouts } = run(createTimerState(10), [
    ['calibrated', 1000], ['tick', 5000], ['tick', 10999], ['tick', 11000], ['tick', 12000], ['tick', 13000],
  ]);
  assert.deepEqual(timeouts, [11000]);
  assert.equal(state.phase, 'ended');
  assert.equal(secondsLeft(state, 13000), null);
});

test('a late tick still times out, because time comes from the deadline', () => {
  const { timeouts } = run(createTimerState(10), [['calibrated', 0], ['tick', 60000]]);
  assert.deepEqual(timeouts, [60000]);
});

test('game:ended stops the countdown, and the next scene after calibration starts a new full one', () => {
  let { state, timeouts } = run(createTimerState(30), [['calibrated', 0], ['tick', 10000], ['ended', 12000], ['tick', 60000]]);
  assert.deepEqual(timeouts, []);
  assert.equal(state.phase, 'ended');
  ({ state, timeouts } = run(state, [['scene-loaded', 70000], ['tick', 75000]]));
  assert.equal(state.phase, 'running');
  assert.equal(secondsLeft(state, 75000), 25);
  ({ timeouts } = run(state, [['tick', 100000]]));
  assert.deepEqual(timeouts, [100000]);
});

test('a scene that loads before the first calibration doesn\'t start the countdown', () => {
  const { state } = run(createTimerState(30), [['ended', 0], ['scene-loaded', 1000]]);
  assert.equal(state.phase, 'waiting');
  assert.equal(run(state, [['calibrated', 2000]]).state.phase, 'running');
});

test('in calm mode the countdown never runs and never times out', () => {
  const { state, timeouts } = run(createTimerState(10, { calm: true }), [
    ['calibrated', 0], ['tick', 20000], ['scene-loaded', 30000], ['tick', 60000],
  ]);
  assert.equal(state.phase, 'calm');
  assert.deepEqual(timeouts, []);
  assert.equal(secondsLeft(state, 60000), null);
});

test('turning calm mode on stops the countdown for good', () => {
  const { state, timeouts } = run(createTimerState(10), [
    ['calibrated', 0], ['tick', 5000], ['calm-on', 6000], ['tick', 20000], ['ended', 21000], ['scene-loaded', 22000], ['tick', 60000],
  ]);
  assert.equal(state.phase, 'calm');
  assert.deepEqual(timeouts, []);
});

test('the warning style starts with a minute left', () => {
  const { state } = run(createTimerState(120), [['calibrated', 0], ['tick', 60000 - 1]]);
  assert.equal(isLow(state), false);
  assert.equal(isLow(run(state, [['tick', 120000 - LOW_MS]]).state), true);
  assert.equal(isLow(createTimerState(30)), false, 'not while waiting');
});

test('formatClock shows minutes and seconds, rounding up so 0:00 means time is up', () => {
  assert.equal(formatClock(600000), '10:00');
  assert.equal(formatClock(61000), '1:01');
  assert.equal(formatClock(60001), '1:01');
  assert.equal(formatClock(999), '0:01');
  assert.equal(formatClock(0), '0:00');
  assert.equal(formatClock(-5), '0:00');
  assert.equal(formatClock(NaN), '0:00');
});

test('timerStep doesn\'t change the state it is given, and rejects unknown events', () => {
  const state = createTimerState(30);
  const before = structuredClone(state);
  timerStep(state, 'calibrated', 0);
  assert.deepEqual(state, before);
  assert.throws(() => timerStep(state, 'paused', 0), /^TypeError: timerStep\(state, event, time\): event is "paused"\. Use calibrated, scene-loaded, ended, calm-on, switched-on, switched-off, tick\./);
});

test('settings.optional is { label, default }, and it is checked', () => {
  assert.deepEqual(checkTimerSettings({ seconds: 600, optional: { label: 'Pressure mode' } }), { seconds: 600, optional: { label: 'Pressure mode', default: false } });
  assert.deepEqual(checkTimerSettings({ seconds: 600, optional: { label: 'Pressure mode', default: true } }).optional, { label: 'Pressure mode', default: true });
  const bad = [
    [null, /settings\.optional is null\. In scene\.js, set it to \{ label: 'Pressure mode', default: false \}/],
    ['yes', /settings\.optional is "yes"\./],
    [[], /settings\.optional is an array\./],
    [{}, /settings\.optional\.label is undefined\. In scene\.js, set it to the toggle's text on the start screen/],
    [{ label: '' }, /settings\.optional\.label is ""\./],
    [{ label: 5 }, /settings\.optional\.label is 5\./],
    [{ label: 'Pressure mode', default: 'no' }, /settings\.optional\.default is "no"\. In scene\.js, set it to true/],
    [{ label: 'Pressure mode', colour: 1 }, /settings\.optional\.colour isn't a field\./],
  ];
  for (const [optional, pattern] of bad) assert.throws(() => checkTimerSettings({ seconds: 5, optional }), pattern, JSON.stringify(optional));
});

test('with the optional toggle off, the countdown never runs and never times out', () => {
  const { state, timeouts } = run(createTimerState(10, { enabled: false }), [
    ['calibrated', 0], ['tick', 20000], ['scene-loaded', 30000], ['tick', 60000],
  ]);
  assert.equal(state.phase, 'off');
  assert.deepEqual(timeouts, []);
  assert.equal(secondsLeft(state, 60000), null);
});

test('switching the toggle on after calibrating starts a full countdown', () => {
  const { state } = run(createTimerState(60, { enabled: false }), [['calibrated', 0], ['tick', 10000], ['switched-on', 20000], ['tick', 30000]]);
  assert.equal(state.phase, 'running');
  assert.equal(secondsLeft(state, 30000), 50);
});

test('switching the toggle on before calibrating waits for the calibration', () => {
  let { state } = run(createTimerState(60, { enabled: false }), [['switched-on', 1000], ['tick', 2000]]);
  assert.equal(state.phase, 'waiting');
  ({ state } = run(state, [['calibrated', 5000]]));
  assert.equal(secondsLeft(state, 5000), 60);
});

test('switching the toggle off during the countdown stops it, and on again restarts it in full', () => {
  let { state, timeouts } = run(createTimerState(30), [['calibrated', 0], ['tick', 10000], ['switched-off', 12000], ['tick', 50000]]);
  assert.equal(state.phase, 'off');
  assert.deepEqual(timeouts, []);
  assert.equal(secondsLeft(state, 50000), null);
  ({ state, timeouts } = run(state, [['switched-on', 60000], ['tick', 61000]]));
  assert.equal(secondsLeft(state, 61000), 29);
  assert.deepEqual(timeouts, []);
});

test('switching the toggle on after the game ended waits for the next scene, as when it was never off', () => {
  let { state, timeouts } = run(createTimerState(30, { enabled: false }), [['calibrated', 0], ['ended', 5000], ['switched-on', 6000], ['tick', 100000]]);
  assert.equal(state.phase, 'ended');
  assert.deepEqual(timeouts, []);
  ({ state } = run(state, [['scene-loaded', 101000]]));
  assert.equal(state.phase, 'running');
  assert.equal(secondsLeft(state, 101000), 30);
});

test('a scene that loads while the toggle is off means the game is no longer over', () => {
  const { state } = run(createTimerState(30, { enabled: false }), [['calibrated', 0], ['ended', 5000], ['scene-loaded', 6000], ['switched-on', 7000]]);
  assert.equal(state.phase, 'running');
  assert.equal(secondsLeft(state, 7000), 30);
});

test('switching off after time ran out, then on, waits for the next scene', () => {
  let { state, timeouts } = run(createTimerState(10), [['calibrated', 0], ['tick', 10000]]);
  assert.deepEqual(timeouts, [10000]);
  ({ state } = run(state, [['switched-off', 11000], ['switched-on', 12000]]));
  assert.equal(state.phase, 'ended');
});

test('calm mode wins over the toggle, and the same switch twice changes nothing', () => {
  assert.equal(run(createTimerState(30, { calm: true, enabled: false }), [['switched-on', 0], ['calibrated', 1000]]).state.phase, 'calm');
  const off = run(createTimerState(30, { enabled: false }), [['switched-off', 0]]).state;
  assert.equal(off.phase, 'off');
  const running = run(createTimerState(30), [['calibrated', 0], ['switched-on', 5000]]).state;
  assert.equal(secondsLeft(running, 5000), 25, 'switching on while it runs does not restart it');
  assert.equal(run(off, [['calm-on', 10]]).state.phase, 'calm');
});

test('the timer\'s toggle is named timer', () => {
  assert.equal(SETTING_NAME, 'timer');
});
