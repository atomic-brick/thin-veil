// Tests for the ability state machine: each ability, holds, use progress
// (Squeeze and Sweep), actions, and what must not trigger.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createAbilityState, handleGesture, updateUse, applyAction, endGame, markEnded,
  isTargetable, targetableIds, USE_EVENT_MS,
} from '../sdk/space/core/abilities.js';
import { validateScene } from '../sdk/space/core/scene-format.js';

const lockedRoom = {
  id: 'locked-room',
  title: 'The locked room',
  room: { size: [4, 2.6, 4] },
  objects: [
    { id: 'brass-key', model: 'assets/brass-key.glb', position: [1, 1, -1], abilities: { pickUp: true } },
    { id: 'candle', model: 'assets/candle.glb', position: [1, 1, -1.2], abilities: { pickUp: true } },
    { id: 'lantern', model: 'assets/lantern.glb', position: [0.5, 1, -1], abilities: { pickUp: true, accept: { accepts: ['candle'], hint: 'It holds a candle.' } } },
    { id: 'chest', model: 'assets/chest.glb', position: [-1, 0, -1.5], abilities: { accept: { accepts: ['brass-key'], hint: 'It needs a key.' } } },
    { id: 'drawer', model: 'assets/drawer.glb', position: [1.6, 0.6, -1.6], abilities: { open: { slide: [0, 0, 0.3] } } },
    { id: 'dial', model: 'assets/dial.glb', position: [0, 1.4, -1.9], abilities: { turn: { steps: 3 } } },
    { id: 'door', model: 'assets/door.glb', position: [0, 0, 1.9], abilities: { open: { locked: true, hint: 'Locked.' } } },
    { id: 'portrait', position: [0, 1.6, 1.9], size: [0.5, 0.7, 0.1], abilities: { clue: { text: 'Painted in 1887.' } } },
    { id: 'secret', position: [0, 1, 0], size: [0.2, 0.2, 0.2], hidden: true, abilities: { clue: { text: 'Hidden.' } } },
    { id: 'vase', model: 'assets/vase.glb', position: [0, 1, 0.5] },
  ],
};

const kitchen = {
  id: 'kitchen',
  title: 'Kitchen fire',
  room: { size: [4, 2.6, 4] },
  objects: [
    { id: 'extinguisher', model: 'assets/extinguisher.glb', position: [1, 0, -1], abilities: { pickUp: true } },
    { id: 'bucket', model: 'assets/bucket.glb', position: [1.2, 0, -1], abilities: { pickUp: true } },
    { id: 'blanket', model: 'assets/blanket.glb', position: [1.4, 0, -1], abilities: { pickUp: true } },
    {
      id: 'pan-fire', model: 'assets/pan-fire.glb', position: [-1, 0.9, -1.4],
      abilities: {
        accept: { accepts: ['blanket'], hint: 'Smother it with the blanket.' },
        use: { items: ['extinguisher'], seconds: 4, sweep: true, wrongHint: 'Use the extinguisher.' },
      },
    },
    { id: 'bin-fire', model: 'assets/bin-fire.glb', position: [1, 0, 1], abilities: { use: { items: ['extinguisher'], seconds: 2, wrongHint: 'Use the extinguisher.' } } },
  ],
};

const names = (result) => result.events.map((event) => event.name);
const effects = (result) => result.effects.map((effect) => `${effect.type} ${effect.id}`);
const nothing = (result) => {
  assert.deepEqual(result.events, []);
  assert.deepEqual(result.effects, []);
};

/** A camera hand that sweeps: the wrist turns back and forth by 0.3 rad. */
const sweeping = (t) => ({ visible: true, pinch: 0.95, wristTurn: 0.3 * Math.sin((2 * Math.PI * t) / 800) });
/** A camera hand that pinches but keeps its wrist still, apart from jitter. */
const still = (t) => ({ visible: true, pinch: 0.95, wristTurn: 0.1 + 0.01 * Math.sin(t) });
/** Touch or mouse: the camera sees no hand, and no pinch is reported. */
const touch = () => ({ visible: false, pinch: 0, wristTurn: 0 });

/** Runs frames every `step` ms for `duration` ms from `start`, and collects the events with their times. */
function play(state, { start = 0, duration, step = 16, targetId, hand = () => null }) {
  const events = [];
  let now = start;
  for (; now <= start + duration; now += step) {
    for (const event of updateUse(state, { now, targetId, hand: hand(now) }).events) events.push({ ...event, now });
  }
  return { events, end: now };
}

test('the test scenes are valid scenes', () => {
  assert.deepEqual(validateScene({ scenes: [lockedRoom, kitchen] }), []);
});

test('a tap opens, then turns, then reads, and never picks up', () => {
  const state = createAbilityState(lockedRoom);
  const opened = handleGesture(state, 'tapped', 'drawer');
  assert.deepEqual(opened.events, [{ name: 'object:opened', detail: { id: 'drawer' } }]);
  assert.deepEqual(effects(opened), ['open drawer']);
  assert.equal(isTargetable(state, 'drawer'), false, 'an open drawer has nothing left to do');
  nothing(handleGesture(state, 'tapped', 'drawer'));

  const values = [1, 2, 3].map(() => handleGesture(state, 'tapped', 'dial').events[0].detail.value);
  assert.deepEqual(values, [1, 2, 0], 'a 3-step dial counts 1, 2, then back to 0');
  const turn = handleGesture(state, 'tapped', 'dial').effects[0];
  assert.deepEqual(turn, { type: 'turn', id: 'dial', from: 3, to: 4 });

  assert.deepEqual(handleGesture(state, 'tapped', 'portrait').events, [
    { name: 'hint:shown', detail: { id: 'portrait', text: 'Painted in 1887.', kind: 'clue' } },
  ]);
  nothing(handleGesture(state, 'tapped', 'brass-key'));
  assert.equal(state.held, null);
});

test('a locked object shows its hint until main.js opens it', () => {
  const state = createAbilityState(lockedRoom);
  assert.deepEqual(handleGesture(state, 'tapped', 'door').events, [
    { name: 'hint:shown', detail: { id: 'door', text: 'Locked.', kind: 'locked' } },
  ]);
  assert.equal(state.objects.get('door').open, false);
  const opened = applyAction(state, 'open', 'door');
  assert.deepEqual(names(opened), ['object:opened']);
  assert.deepEqual(effects(opened), ['open door']);
  nothing(applyAction(state, 'open', 'door'));
  assert.equal(isTargetable(state, 'door'), false);
});

test('a hold picks up; the held object can\'t be targeted, and a lost hand keeps it', () => {
  const state = createAbilityState(lockedRoom);
  const picked = handleGesture(state, 'held', 'brass-key');
  assert.deepEqual(picked.events, [{ name: 'object:picked', detail: { id: 'brass-key' } }]);
  assert.deepEqual(effects(picked), ['pick brass-key']);
  assert.equal(state.held, 'brass-key');
  assert.equal(isTargetable(state, 'brass-key'), false);
  assert.ok(!targetableIds(state).includes('brass-key'));
  nothing(handleGesture(state, 'lost', null));
  assert.equal(state.held, 'brass-key');
  const released = handleGesture(state, 'released', null);
  assert.deepEqual(released.events, []);
  assert.deepEqual(effects(released), ['return brass-key']);
  assert.equal(state.held, null);
});

test('an accepted object is used up; a wrong one is rejected with the hint and kept', () => {
  const state = createAbilityState(lockedRoom);
  handleGesture(state, 'held', 'brass-key');
  const accepted = handleGesture(state, 'tapped', 'chest');
  assert.deepEqual(accepted.events, [{ name: 'object:accepted', detail: { id: 'chest', item: 'brass-key' } }]);
  assert.deepEqual(effects(accepted), ['consume brass-key']);
  assert.equal(state.held, null);
  assert.equal(state.objects.get('brass-key').visible, false);
  assert.equal(isTargetable(state, 'brass-key'), false, 'an accepted object is gone, so it can\'t be offered again');
  assert.equal(isTargetable(state, 'chest'), false, 'the chest has nothing left to accept');

  const other = createAbilityState(lockedRoom);
  handleGesture(other, 'held', 'candle');
  for (const gesture of ['tapped', 'used']) {
    assert.deepEqual(handleGesture(other, gesture, 'chest').events, [
      { name: 'object:rejected', detail: { id: 'chest', item: 'candle', hint: 'It needs a key.' } },
      { name: 'hint:shown', detail: { id: 'chest', text: 'It needs a key.', kind: 'rejected' } },
    ], gesture);
    assert.equal(other.held, 'candle');
  }
});

test('a release over a target offers the held object; anywhere else it goes back', () => {
  const state = createAbilityState(lockedRoom);
  handleGesture(state, 'held', 'brass-key');
  const accepted = handleGesture(state, 'released', 'chest');
  assert.deepEqual(names(accepted), ['object:accepted']);
  assert.deepEqual(effects(accepted), ['consume brass-key']);

  handleGesture(state, 'held', 'candle');
  assert.deepEqual(effects(handleGesture(state, 'released', 'chest')), ['return candle'], 'the chest has taken its key, so it can\'t be targeted');

  const fresh = createAbilityState(lockedRoom);
  handleGesture(fresh, 'held', 'candle');
  const rejected = handleGesture(fresh, 'released', 'chest');
  assert.deepEqual(names(rejected), ['object:rejected', 'hint:shown']);
  assert.deepEqual(effects(rejected), ['return candle']);
  assert.equal(fresh.held, null);

  handleGesture(state, 'held', 'candle');
  const dropped = handleGesture(state, 'released', 'dial');
  assert.deepEqual(dropped.events, []);
  assert.deepEqual(effects(dropped), ['return candle']);
});

test('a hold on another object swaps; on an object that takes the held one, it offers it', () => {
  const state = createAbilityState(lockedRoom);
  handleGesture(state, 'held', 'brass-key');
  const swapped = handleGesture(state, 'held', 'candle');
  assert.deepEqual(effects(swapped), ['return brass-key', 'pick candle']);
  assert.deepEqual(names(swapped), ['object:picked']);
  assert.equal(state.held, 'candle');

  const accepted = handleGesture(state, 'held', 'lantern');
  assert.deepEqual(accepted.events, [{ name: 'object:accepted', detail: { id: 'lantern', item: 'candle' } }]);

  const other = createAbilityState(lockedRoom);
  handleGesture(other, 'held', 'brass-key');
  const picked = handleGesture(other, 'held', 'lantern');
  assert.deepEqual(effects(picked), ['return brass-key', 'pick lantern'], 'the lantern doesn\'t take keys, so it\'s picked up instead');
});

test('a hold or a use that has nothing else to do acts as a tap', () => {
  const state = createAbilityState(lockedRoom);
  assert.deepEqual(names(handleGesture(state, 'held', 'drawer')), ['object:opened']);
  assert.deepEqual(names(handleGesture(state, 'used', 'dial')), ['object:turned']);
  assert.deepEqual(handleGesture(state, 'used', 'portrait').events[0].detail.kind, 'clue');
  handleGesture(state, 'held', 'candle');
  assert.deepEqual(names(handleGesture(state, 'held', 'dial')), ['object:turned'], 'holding something doesn\'t stop a dial turning');
});

test('no target, nothing held, hidden objects and objects without abilities change nothing', () => {
  const state = createAbilityState(lockedRoom);
  for (const gesture of ['tapped', 'held', 'used', 'released', 'lost', 'lifted']) nothing(handleGesture(state, gesture, null));
  for (const gesture of ['tapped', 'held', 'used']) {
    nothing(handleGesture(state, gesture, 'secret'));
    nothing(handleGesture(state, gesture, 'vase'));
    nothing(handleGesture(state, gesture, 'no-such-object'));
  }
  assert.equal(isTargetable(state, 'secret'), false);
  assert.equal(isTargetable(state, 'vase'), false);
  assert.deepEqual(effects(applyAction(state, 'show', 'secret')), ['show secret']);
  assert.equal(handleGesture(state, 'tapped', 'secret').events[0].detail.text, 'Hidden.');
  assert.deepEqual(targetableIds(state), ['brass-key', 'candle', 'lantern', 'chest', 'drawer', 'dial', 'door', 'portrait', 'secret']);
});

test('after the game ends, gestures do nothing, actions still work, and it ends once', () => {
  const state = createAbilityState(lockedRoom);
  assert.deepEqual(endGame(state, 'win').events, [{ name: 'game:ended', detail: { result: 'win' } }]);
  nothing(endGame(state, 'lose'));
  for (const gesture of ['tapped', 'held', 'used', 'released']) nothing(handleGesture(state, gesture, 'drawer'));
  assert.deepEqual(names(applyAction(state, 'open', 'door')), ['object:opened']);
  assert.throws(() => endGame(state, 'draw'), /endGame\(result\): result must be 'win' or 'lose'\. Got "draw"/);

  const timedOut = createAbilityState(lockedRoom);
  markEnded(timedOut);
  nothing(handleGesture(timedOut, 'held', 'brass-key'));
});

test('actions say which action, id and scene went wrong', () => {
  const state = createAbilityState(lockedRoom);
  assert.throws(() => applyAction(state, 'show', 'nope'), /show\("nope"\): there's no object "nope" in scene "locked-room"\. Objects in it: brass-key, candle/);
  assert.throws(() => applyAction(state, 'open', 'portrait'), /open\("portrait"\): object "portrait" in scene "locked-room" can't be opened/);
  assert.throws(() => applyAction(state, 'setText', 'drawer', 'x'), /setText\("drawer", text\): object "drawer" in scene "locked-room" has no clue/);
  assert.throws(() => applyAction(state, 'setText', 'portrait', ''), /text must be some text/);
  applyAction(state, 'setText', 'portrait', 'Look behind the dial.');
  assert.equal(handleGesture(state, 'tapped', 'portrait').events[0].detail.text, 'Look behind the dial.');

  handleGesture(state, 'held', 'brass-key');
  assert.deepEqual(effects(applyAction(state, 'hide', 'brass-key')), ['return brass-key', 'hide brass-key']);
  assert.equal(state.held, null);
  nothing(applyAction(state, 'hide', 'brass-key'));
});

test('Squeeze and Sweep: holding the extinguisher and sweeping at the fire fills progress over its seconds', () => {
  const state = createAbilityState(kitchen);
  handleGesture(state, 'held', 'extinguisher');
  const { events } = play(state, { duration: 4300, targetId: 'pan-fire', hand: sweeping });
  const completed = events.filter((event) => event.name === 'object:completed');
  assert.equal(completed.length, 1);
  assert.deepEqual(completed[0].detail, { id: 'pan-fire', item: 'extinguisher' });
  assert.ok(completed[0].now >= 4000 && completed[0].now <= 4100, `completed at ${completed[0].now} ms`);
  assert.equal(state.objects.get('pan-fire').progress, 1);

  const used = events.filter((event) => event.name === 'object:used');
  assert.ok(used.length >= 30 && used.length <= 40, `${used.length} object:used events in 4 s`);
  for (let k = 1; k < used.length; k++) {
    assert.ok(used[k].now - used[k - 1].now >= USE_EVENT_MS, 'at most 10 a second');
    assert.ok(used[k].detail.progress > used[k - 1].detail.progress);
  }
  assert.deepEqual(Object.keys(used[0].detail), ['id', 'item', 'progress']);
  assert.deepEqual(play(state, { start: 5000, duration: 1000, targetId: 'pan-fire', hand: sweeping }).events, [], 'nothing more after completion');
  assert.equal(isTargetable(state, 'pan-fire'), true, 'it can still accept the blanket');
});

test('with sweep on, a still wrist makes no progress; touch only needs the hold', () => {
  const camera = createAbilityState(kitchen);
  handleGesture(camera, 'held', 'extinguisher');
  assert.deepEqual(play(camera, { duration: 2000, targetId: 'pan-fire', hand: still }).events, []);
  assert.equal(camera.objects.get('pan-fire').progress, 0);
  const noSweep = play(camera, { start: 3000, duration: 2100, targetId: 'bin-fire', hand: still }).events;
  assert.equal(noSweep.filter((event) => event.name === 'object:completed').length, 1, 'bin-fire has no sweep, so a still wrist is fine');
  assert.equal(isTargetable(camera, 'bin-fire'), false, 'a completed use has nothing left to do');

  const screen = createAbilityState(kitchen);
  handleGesture(screen, 'held', 'extinguisher');
  const touched = play(screen, { duration: 4100, targetId: 'pan-fire', hand: touch }).events;
  assert.equal(touched.filter((event) => event.name === 'object:completed').length, 1);
  const noHand = createAbilityState(kitchen);
  handleGesture(noHand, 'held', 'extinguisher');
  assert.equal(play(noHand, { duration: 4100, targetId: 'pan-fire' }).events.at(-1).name, 'object:completed', 'no hand component at all');
});

test('progress needs a hold, the right item and the aim, and pauses without resetting', () => {
  const state = createAbilityState(kitchen);
  handleGesture(state, 'held', 'extinguisher');
  play(state, { duration: 1000, targetId: 'pan-fire', hand: sweeping });
  const halfway = state.objects.get('pan-fire').progress;
  assert.ok(halfway > 0.24 && halfway < 0.26, `progress ${halfway}`);

  play(state, { start: 2000, duration: 1000, targetId: null, hand: sweeping });
  play(state, { start: 3100, duration: 1000, targetId: 'extinguisher', hand: sweeping });
  assert.equal(state.objects.get('pan-fire').progress, halfway, 'aiming elsewhere pauses it');

  play(state, { start: 4200, duration: 1000, targetId: 'pan-fire', hand: sweeping });
  assert.ok(state.objects.get('pan-fire').progress > 0.49, 'it carries on from where it was');

  handleGesture(state, 'lifted', null);
  const paused = state.objects.get('pan-fire').progress;
  play(state, { start: 5300, duration: 1000, targetId: 'pan-fire', hand: sweeping });
  assert.equal(state.objects.get('pan-fire').progress, paused, 'no hold, no progress');

  const wrong = createAbilityState(kitchen);
  handleGesture(wrong, 'held', 'bucket');
  handleGesture(wrong, 'held', null);
  assert.deepEqual(play(wrong, { duration: 1000, targetId: 'pan-fire', hand: sweeping }).events, []);
  assert.equal(wrong.objects.get('pan-fire').progress, 0, 'the wrong item makes no progress');
});

test('a hold ends at release, a lost hand, a tap, a lifted pointer, or a relaxed pinch', () => {
  for (const gesture of ['released', 'lost', 'tapped', 'lifted']) {
    const state = createAbilityState(kitchen);
    handleGesture(state, 'held', 'extinguisher');
    handleGesture(state, gesture, null);
    assert.equal(state.hold, null, gesture);
  }
  const state = createAbilityState(kitchen);
  handleGesture(state, 'held', 'extinguisher');
  updateUse(state, { now: 0, targetId: null, hand: { visible: true, pinch: 0.5, wristTurn: 0 } });
  assert.notEqual(state.hold, null, 'a pinch that was never above 0.6 doesn\'t end the hold');
  updateUse(state, { now: 16, targetId: null, hand: { visible: true, pinch: 0.9, wristTurn: 0 } });
  updateUse(state, { now: 32, targetId: null, hand: { visible: true, pinch: 0.45, wristTurn: 0 } });
  assert.notEqual(state.hold, null, 'between 0.4 and 0.6 the hold goes on');
  updateUse(state, { now: 48, targetId: null, hand: { visible: true, pinch: 0.3, wristTurn: 0 } });
  assert.equal(state.hold, null);
  assert.equal(state.held, 'extinguisher', 'ending a hold doesn\'t let go');

  const touchHold = createAbilityState(kitchen);
  handleGesture(touchHold, 'held', 'extinguisher');
  play(touchHold, { duration: 500, targetId: null, hand: touch });
  assert.notEqual(touchHold.hold, null, 'touch reports no pinch, so only events end the hold');
});

test('the wrong item gets the wrong hint on a hold, and the accept hint on a tap', () => {
  const state = createAbilityState(kitchen);
  handleGesture(state, 'held', 'bucket');
  const held = handleGesture(state, 'held', 'pan-fire');
  assert.deepEqual(held.events, [
    { name: 'object:rejected', detail: { id: 'pan-fire', item: 'bucket', hint: 'Use the extinguisher.' } },
    { name: 'hint:shown', detail: { id: 'pan-fire', text: 'Use the extinguisher.', kind: 'rejected' } },
  ]);
  assert.equal(state.held, 'bucket');
  assert.equal(handleGesture(state, 'tapped', 'pan-fire').events[0].detail.hint, 'Smother it with the blanket.');
  assert.equal(handleGesture(state, 'tapped', 'bin-fire').events[0].detail.hint, 'Use the extinguisher.', 'no accept, so the wrong hint');
  assert.equal(handleGesture(state, 'used', 'bin-fire').events[0].detail.hint, 'Use the extinguisher.');

  handleGesture(state, 'held', 'extinguisher');
  nothing(handleGesture(state, 'held', 'pan-fire'));
  nothing(handleGesture(state, 'used', 'pan-fire'));
  nothing(handleGesture(state, 'tapped', 'pan-fire'));
  assert.equal(state.held, 'extinguisher');
});

test('touch and mouse: pick up, lift, then press and hold on the fire', () => {
  const state = createAbilityState(kitchen);
  handleGesture(state, 'held', 'extinguisher');
  handleGesture(state, 'lifted', null);
  assert.equal(state.held, 'extinguisher');
  assert.deepEqual(play(state, { duration: 1000, targetId: 'pan-fire', hand: touch }).events, [], 'aiming without pressing does nothing');
  nothing(handleGesture(state, 'held', 'pan-fire'));
  const { events } = play(state, { start: 2000, duration: 4100, targetId: 'pan-fire', hand: touch });
  assert.equal(events.at(-1).name, 'object:completed');
});

test('a long frame counts as 0.1 s, and the game ending stops progress', () => {
  const state = createAbilityState(kitchen);
  handleGesture(state, 'held', 'extinguisher');
  updateUse(state, { now: 0, targetId: 'bin-fire', hand: touch() });
  updateUse(state, { now: 5000, targetId: 'bin-fire', hand: touch() });
  assert.ok(Math.abs(state.objects.get('bin-fire').progress - 0.05) < 1e-9);
  markEnded(state);
  assert.deepEqual(play(state, { start: 5016, duration: 3000, targetId: 'bin-fire', hand: touch }).events, []);
});

test('shape objects work through every ability like model objects', () => {
  const workshop = {
    id: 'workshop',
    title: 'The workshop',
    room: { size: [4, 2.6, 4], furniture: [{ shape: 'box', size: [1.2, 0.75, 0.7], position: [0, 0.375, -1.4] }] },
    objects: [
      { id: 'ball', shape: 'sphere', size: [0.14, 0.14, 0.14], position: [0, 0.82, -1.4], abilities: { pickUp: true } },
      { id: 'cube', shape: 'box', size: [0.1, 0.1, 0.1], position: [0.3, 0.8, -1.4], abilities: { pickUp: true } },
      { id: 'bin', shape: 'cylinder', size: [0.3, 0.4, 0.3], position: [1.2, 0.2, 1.2], abilities: { accept: { accepts: ['ball'], hint: 'The bin takes the ball.' } } },
      { id: 'lever', shape: 'box', size: [0.3, 0.05, 0.04], position: [-1, 1.5, -1.96], abilities: { turn: { steps: 4 } } },
      { id: 'hatch', shape: 'box', size: [0.6, 0.05, 0.6], position: [0, 2.57, 0], abilities: { open: { slide: [0.6, 0, 0] } } },
      { id: 'poster', shape: 'plane', size: [0, 0.5, 0.4], position: [1.99, 1.5, -0.6], abilities: { clue: { text: 'Turn the lever twice.' } } },
      { id: 'puddle', shape: 'plane', size: [0.5, 0, 0.5], position: [-1, 0.006, 0], abilities: { use: { items: ['cube'], seconds: 1, wrongHint: 'Use the cube.' } } },
    ],
  };
  assert.deepEqual(validateScene({ scenes: [workshop] }), []);
  const state = createAbilityState(workshop);
  assert.deepEqual(targetableIds(state), ['ball', 'cube', 'bin', 'lever', 'hatch', 'poster', 'puddle'], 'furniture is never an object, so it is never a target');
  assert.deepEqual(names(handleGesture(state, 'tapped', 'lever')), ['object:turned']);
  assert.deepEqual(names(handleGesture(state, 'tapped', 'hatch')), ['object:opened']);
  assert.equal(handleGesture(state, 'tapped', 'poster').events[0].detail.kind, 'clue');
  assert.deepEqual(names(handleGesture(state, 'held', 'ball')), ['object:picked']);
  assert.equal(handleGesture(state, 'tapped', 'puddle').events[0].detail.hint, 'Use the cube.');
  assert.deepEqual(handleGesture(state, 'tapped', 'bin').events[0], { name: 'object:accepted', detail: { id: 'bin', item: 'ball' } });
  handleGesture(state, 'held', 'cube');
  handleGesture(state, 'held', 'puddle');
  const { events } = play(state, { duration: 1100, targetId: 'puddle', hand: touch });
  assert.equal(events.at(-1).name, 'object:completed');
});
