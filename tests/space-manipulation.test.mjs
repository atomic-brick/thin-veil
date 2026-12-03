// Tests for twist and pull: dragKind, beginDrag, updateDrag, endDrag, the pull
// ability in abilities.js and its checks in validateScene.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAbilityState, handleGesture, isTargetable, applyAction, markEnded } from '../sdk/space/core/abilities.js';
import {
  PULL_DOWN, PULL_GROWTH, PULL_TOUCH_PX, TWIST_RAD_PER_PX, beginDrag, dragKind, endDrag, updateDrag,
} from '../sdk/space/core/manipulation.js';
import { validateScene } from '../sdk/space/core/scene-format.js';

const entry = {
  id: 'room',
  title: 'Room',
  room: { size: [4, 2.6, 4] },
  objects: [
    { id: 'dial', shape: 'box', size: [0.2, 0.2, 0.05], position: [0, 1.4, -1.9], abilities: { turn: { steps: 4 } } },
    { id: 'wheel', shape: 'box', size: [0.2, 0.2, 0.05], position: [1, 1.4, -1.9], abilities: { turn: { steps: 8 } } },
    { id: 'drawer', shape: 'box', size: [0.4, 0.2, 0.4], position: [1, 0.6, -1.4], abilities: { open: { slide: [0, 0, 0.3] }, pull: { hint: 'Pull it toward you.' } } },
    { id: 'stuck-drawer', shape: 'box', size: [0.4, 0.2, 0.4], position: [1, 0.6, -1], abilities: { open: { slide: [0, 0, 0.3], locked: true, hint: 'It is locked.' }, pull: { hint: 'Pull it.' } } },
    { id: 'lever', shape: 'box', size: [0.1, 0.4, 0.1], position: [-1, 1, -1.9], abilities: { pull: { distance: 0.5, hint: 'Pull the lever toward you.' } } },
    { id: 'key', shape: 'box', size: [0.1, 0.1, 0.1], position: [0, 1, -1], abilities: { pickUp: true } },
    { id: 'knob', shape: 'box', size: [0.1, 0.1, 0.1], position: [0, 1, -1], abilities: { open: { }, turn: { steps: 4 } } },
  ],
};

const fresh = () => createAbilityState(entry);
const names = (result) => result.events.map((event) => event.name);
const turned = (result) => result.events.filter((event) => event.name === 'object:turned').map((event) => event.detail.value);
const STEP = (2 * Math.PI) / 4;

/** Twists with the camera hand: the wrist turns in small steps. */
function twistBy(state, radians, { frames = 20, start = 0.2 } = {}) {
  updateDrag(state, { wrist: start });
  let last = null;
  for (let k = 1; k <= frames; k++) last = updateDrag(state, { wrist: start + (radians * k) / frames });
  return last;
}

test('dragKind: a dial twists, a pullable object pulls, and the rest do neither', () => {
  const state = fresh();
  assert.equal(dragKind(state, 'dial'), 'twist');
  assert.equal(dragKind(state, 'lever'), 'pull');
  assert.equal(dragKind(state, 'drawer'), 'pull');
  assert.equal(dragKind(state, 'key'), null);
  assert.equal(dragKind(state, 'nothing'), null);
  assert.equal(dragKind(state, null), null);
});

test('dragKind: a locked pullable object, a closed turner that opens, a hidden object and a held one do neither', () => {
  const state = fresh();
  assert.equal(dragKind(state, 'stuck-drawer'), null, 'locked');
  assert.equal(dragKind(state, 'knob'), null, 'it has to open first');
  applyAction(state, 'open', 'knob');
  assert.equal(dragKind(state, 'knob'), 'twist', 'open now');
  applyAction(state, 'hide', 'dial');
  assert.equal(dragKind(state, 'dial'), null, 'hidden');
  markEnded(state);
  assert.equal(dragKind(state, 'wheel'), null, 'the game ended');
});

test('beginDrag starts a drag, and refuses an object that can\'t', () => {
  const state = fresh();
  assert.equal(beginDrag(state, 'key', 'hand'), false);
  assert.equal(state.drag, null);
  assert.equal(beginDrag(state, 'dial', 'hand'), true);
  assert.equal(state.drag.kind, 'twist');
  assert.ok(state.hold, 'a pinch ending ends the hold');
});

test('twist: the object follows the wrist live, a fraction of a step at a time', () => {
  const state = fresh();
  beginDrag(state, 'dial', 'hand');
  const result = twistBy(state, STEP / 2);
  assert.deepEqual(names(result), []);
  const effect = result.effects[0];
  assert.equal(effect.type, 'twist');
  assert.equal(effect.id, 'dial');
  assert.ok(Math.abs(effect.turns - 0.5) < 1e-9, `turns ${effect.turns}`);
});

test('twist: the first frame only takes the wrist angle, so the object doesn\'t jump', () => {
  const state = fresh();
  beginDrag(state, 'dial', 'hand');
  assert.equal(updateDrag(state, { wrist: 2.5 }).effects[0].turns, 0);
});

test('twist: a quarter turn of the wrist snaps to one step on release, with one object:turned', () => {
  const state = fresh();
  beginDrag(state, 'dial', 'hand');
  twistBy(state, STEP * 1.05);
  const released = endDrag(state);
  assert.deepEqual(released.events, [{ name: 'object:turned', detail: { id: 'dial', value: 1 } }]);
  assert.equal(state.objects.get('dial').turns, 1);
  assert.equal(state.drag, null);
  const effect = released.effects[0];
  assert.equal(effect.type, 'turn');
  assert.ok(Math.abs(effect.from - 1.05) < 1e-9 && effect.to === 1, `from ${effect.from} to ${effect.to}`);
});

test('twist: more than one step emits object:turned for each step passed, in order', () => {
  const state = fresh();
  beginDrag(state, 'wheel', 'hand');
  twistBy(state, ((2 * Math.PI) / 8) * 3.2, { frames: 40 });
  assert.deepEqual(turned(endDrag(state)), [1, 2, 3]);
});

test('twist: the other way round steps backwards and the value wraps from 0 up to steps - 1', () => {
  const state = fresh();
  beginDrag(state, 'dial', 'hand');
  twistBy(state, -STEP * 0.9);
  assert.deepEqual(turned(endDrag(state)), [3]);
  assert.equal(state.objects.get('dial').turns, -1);
  beginDrag(state, 'dial', 'hand');
  twistBy(state, STEP * 1.1);
  assert.deepEqual(turned(endDrag(state)), [0], 'back to the start');
});

test('twist: less than half a step turns back and emits nothing', () => {
  const state = fresh();
  beginDrag(state, 'dial', 'hand');
  twistBy(state, STEP * 0.45);
  const released = endDrag(state);
  assert.deepEqual(released.events, []);
  assert.equal(state.objects.get('dial').turns, 0);
  assert.equal(released.effects[0].type, 'turn');
  assert.equal(released.effects[0].to, 0, 'it turns back to where it was');
});

test('twist: a still wrist, or a hold with no hand values, emits nothing and shows no turn', () => {
  const state = fresh();
  beginDrag(state, 'dial', 'hand');
  updateDrag(state, { wrist: 0.3 });
  updateDrag(state, { wrist: null });
  assert.deepEqual(endDrag(state), { events: [], effects: [] });
});

test('twist: the wrist angle wraps past PI without a jump', () => {
  const state = fresh();
  beginDrag(state, 'dial', 'hand');
  updateDrag(state, { wrist: Math.PI - 0.1 });
  const effect = updateDrag(state, { wrist: -Math.PI + 0.1 }).effects[0];
  assert.ok(Math.abs(effect.turns - 0.2 / STEP) < 1e-9, `turns ${effect.turns}`);
});

test('twist: it starts from the turns already made, so a second twist carries on', () => {
  const state = fresh();
  handleGesture(state, 'tapped', 'dial');
  beginDrag(state, 'dial', 'hand');
  const effect = twistBy(state, STEP / 2).effects[0];
  assert.ok(Math.abs(effect.turns - 1.5) < 1e-9);
  assert.deepEqual(turned(endDrag(state)), [2]);
});

test('twist with touch: dragging sideways turns by TWIST_RAD_PER_PX per pixel, to the right is clockwise', () => {
  const state = fresh();
  beginDrag(state, 'dial', 'touch');
  const px = STEP / TWIST_RAD_PER_PX;
  const effect = updateDrag(state, { dx: px / 2 }).effects[0];
  assert.ok(Math.abs(effect.turns - 0.5) < 1e-9);
  updateDrag(state, { dx: px });
  assert.deepEqual(turned(endDrag(state)), [1]);
  beginDrag(state, 'dial', 'touch');
  updateDrag(state, { dx: -px * 1.2 });
  assert.deepEqual(turned(endDrag(state)), [0]);
});

test('twist with touch ignores the wrist, and with the hand ignores dx', () => {
  const state = fresh();
  beginDrag(state, 'dial', 'touch');
  updateDrag(state, { wrist: 0 });
  assert.equal(updateDrag(state, { wrist: 3 }).effects[0].turns, 0);
  endDrag(state);
  beginDrag(state, 'dial', 'hand');
  assert.equal(updateDrag(state, { dx: 500 }).effects[0].turns, 0);
});

test('tapping a turner still turns it one step', () => {
  const state = fresh();
  assert.deepEqual(turned(handleGesture(state, 'tapped', 'dial')), [1]);
});

test('pull: growing by 35 percent in the camera image completes it', () => {
  const state = fresh();
  beginDrag(state, 'lever', 'hand');
  assert.equal(updateDrag(state, { size: 0.2, y: 0.5 }).effects[0].progress, 0);
  const half = updateDrag(state, { size: 0.2 * (1 + PULL_GROWTH / 2), y: 0.5 });
  assert.ok(Math.abs(half.effects[0].progress - 0.5) < 1e-9);
  assert.deepEqual(half.events, []);
  const done = updateDrag(state, { size: 0.2 * (1 + PULL_GROWTH), y: 0.5 });
  assert.deepEqual(names(done), ['object:pulled']);
  assert.deepEqual(done.events[0].detail, { id: 'lever' });
  assert.equal(state.objects.get('lever').pulled, true);
  assert.equal(state.drag, null);
  assert.deepEqual(done.effects.map((effect) => effect.type), ['pulling', 'pull']);
});

test('pull: the point moving down by 20 percent of the screen completes it', () => {
  const state = fresh();
  beginDrag(state, 'lever', 'hand');
  updateDrag(state, { size: 0.2, y: 0.4 });
  assert.deepEqual(names(updateDrag(state, { size: 0.2, y: 0.4 + PULL_DOWN * 0.9 })), []);
  assert.deepEqual(names(updateDrag(state, { size: 0.2, y: 0.4 + PULL_DOWN })), ['object:pulled']);
});

test('pull: the hand moving up or shrinking doesn\'t pull, and wobble doesn\'t either', () => {
  const state = fresh();
  beginDrag(state, 'lever', 'hand');
  updateDrag(state, { size: 0.2, y: 0.5 });
  for (const [size, y] of [[0.15, 0.4], [0.21, 0.51], [0.2, 0.55]]) {
    const result = updateDrag(state, { size, y });
    assert.deepEqual(result.events, []);
    assert.ok(result.effects[0].progress < 0.5, `progress ${result.effects[0].progress}`);
  }
});

test('pull: letting go early springs back, with no event', () => {
  const state = fresh();
  beginDrag(state, 'lever', 'hand');
  updateDrag(state, { size: 0.2, y: 0.5 });
  updateDrag(state, { size: 0.2 * 1.1, y: 0.5 });
  const released = endDrag(state);
  assert.deepEqual(released.events, []);
  assert.equal(released.effects[0].type, 'unpull');
  assert.ok(released.effects[0].from > 0.2 && released.effects[0].from < 0.5);
  assert.equal(state.objects.get('lever').pulled, false);
  assert.equal(isTargetable(state, 'lever'), true, 'it can be pulled again');
});

test('pull: letting go with nothing pulled does nothing', () => {
  const state = fresh();
  beginDrag(state, 'lever', 'hand');
  assert.deepEqual(endDrag(state), { events: [], effects: [] });
});

test('pull with touch: dragging down PULL_TOUCH_PX completes it', () => {
  const state = fresh();
  beginDrag(state, 'lever', 'touch');
  assert.deepEqual(names(updateDrag(state, { dy: PULL_TOUCH_PX - 1 })), []);
  assert.deepEqual(names(updateDrag(state, { dy: PULL_TOUCH_PX })), ['object:pulled']);
});

test('pull with touch: dragging up or sideways does nothing', () => {
  const state = fresh();
  beginDrag(state, 'lever', 'touch');
  assert.equal(updateDrag(state, { dx: 300, dy: -200 }).effects[0].progress, 0);
});

test('a pulled object can\'t be pulled or targeted again, if that is all it does', () => {
  const state = fresh();
  beginDrag(state, 'lever', 'touch');
  updateDrag(state, { dy: PULL_TOUCH_PX });
  assert.equal(dragKind(state, 'lever'), null);
  assert.equal(isTargetable(state, 'lever'), false);
});

test('pull with open: pulling opens it, with object:pulled and then object:opened', () => {
  const state = fresh();
  beginDrag(state, 'drawer', 'touch');
  const done = updateDrag(state, { dy: PULL_TOUCH_PX });
  assert.deepEqual(names(done), ['object:pulled', 'object:opened']);
  assert.deepEqual(done.effects.at(-1), { type: 'open', id: 'drawer', from: 1 });
  assert.equal(state.objects.get('drawer').open, true);
  assert.equal(isTargetable(state, 'drawer'), false);
});

test('pull with open: a tap shows the pull hint and does not open it', () => {
  const state = fresh();
  const tap = handleGesture(state, 'tapped', 'drawer');
  assert.deepEqual(tap.events, [{ name: 'hint:shown', detail: { id: 'drawer', text: 'Pull it toward you.', kind: 'pull' } }]);
  assert.equal(state.objects.get('drawer').open, false);
});

test('pull alone: a tap shows the hint, and it can be targeted', () => {
  const state = fresh();
  assert.equal(isTargetable(state, 'lever'), true);
  assert.deepEqual(handleGesture(state, 'tapped', 'lever').events, [{ name: 'hint:shown', detail: { id: 'lever', text: 'Pull the lever toward you.', kind: 'pull' } }]);
});

test('pull with open: a locked drawer shows its locked hint, and open() unlocks it for pulling', () => {
  const state = fresh();
  assert.deepEqual(handleGesture(state, 'tapped', 'stuck-drawer').events[0].detail, { id: 'stuck-drawer', text: 'It is locked.', kind: 'locked' });
  applyAction(state, 'open', 'stuck-drawer');
  assert.equal(state.objects.get('stuck-drawer').open, true);
  assert.equal(dragKind(state, 'stuck-drawer'), null, 'open() counts as pulled');
});

test('the game ending drops the drag, and a hidden object drops it on the next frame', () => {
  const state = fresh();
  beginDrag(state, 'dial', 'hand');
  markEnded(state);
  assert.equal(state.drag, null);
  assert.deepEqual(updateDrag(state, { wrist: 1 }), { events: [], effects: [] });
  const other = fresh();
  beginDrag(other, 'dial', 'hand');
  applyAction(other, 'hide', 'dial');
  updateDrag(other, { wrist: 1 });
  assert.equal(other.drag, null);
});

test('updateDrag and endDrag do nothing without a drag', () => {
  const state = fresh();
  assert.deepEqual(updateDrag(state, { wrist: 1 }), { events: [], effects: [] });
  assert.deepEqual(endDrag(state), { events: [], effects: [] });
});

// validateScene

const sceneWith = (abilities) => ({
  scenes: [{ id: 'room', title: 'Room', room: { size: [4, 2.6, 4] }, objects: [{ id: 'drawer', shape: 'box', size: [1, 1, 1], position: [0, 1, -1], abilities }] }],
});
const problemsOf = (abilities) => validateScene(sceneWith(abilities));

test('validateScene: pull with a hint, with or without a distance, is valid', () => {
  assert.deepEqual(problemsOf({ pull: { hint: 'Pull it.' } }), []);
  assert.deepEqual(problemsOf({ pull: { distance: 0.5, hint: 'Pull it.' } }), []);
  assert.deepEqual(problemsOf({ pull: { distance: 0.5, hint: 'Pull it.' }, open: { slide: [0, 0, 0.3] } }), []);
});

test('validateScene: pull needs a hint, and a distance above 0 and up to 2 metres', () => {
  const missing = problemsOf({ pull: { distance: 0.5 } });
  assert.equal(missing.length, 1);
  assert.match(missing[0].where, /object "drawer".*abilities\.pull\.hint/);
  assert.match(missing[0].message, /hint/);
  for (const distance of [0, -1, 2.5, 'far', NaN]) {
    const found = problemsOf({ pull: { distance, hint: 'Pull it.' } });
    assert.equal(found.length, 1, `distance ${distance}`);
    assert.match(found[0].where, /abilities\.pull\.distance/);
  }
});

test('validateScene: pull must be an object with known fields', () => {
  assert.match(problemsOf({ pull: true })[0].message, /must be an object/);
  const unknown = problemsOf({ pull: { hint: 'Pull it.', far: 3 } });
  assert.match(unknown[0].where, /abilities\.pull, far/);
});

test('validateScene: pull can\'t go with pickUp or turn', () => {
  assert.match(problemsOf({ pull: { hint: 'Pull it.' }, pickUp: true })[0].message, /pickUp/);
  assert.match(problemsOf({ pull: { hint: 'Pull it.' }, turn: { steps: 4 } })[0].message, /turn/);
});

test('validateScene: pull is listed among the abilities in the message for an unknown one', () => {
  const found = problemsOf({ pul: { hint: 'Pull it.' } });
  assert.match(found[0].message, /Did you mean "pull"/);
});
