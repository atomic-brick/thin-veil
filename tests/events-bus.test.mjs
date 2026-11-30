// Tests for the events bus (spec events-ui, 1.1-1.9).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEvents, EVENT_NAME } from '../sdk/events/core/bus.js';

test('createEvents returns on, off and emit', () => {
  const events = createEvents();
  assert.deepEqual(Object.keys(events).sort(), ['emit', 'off', 'on']);
});

test('emit calls every listener in the order they were added, with the detail', () => {
  const events = createEvents();
  const calls = [];
  events.on('object:accepted', (detail) => calls.push(['first', detail]));
  events.on('object:accepted', (detail) => calls.push(['second', detail]));
  events.on('object:rejected', () => calls.push(['other']));
  const detail = { id: 'lock', item: 'brass-key' };
  events.emit('object:accepted', detail);
  assert.deepEqual(calls, [['first', detail], ['second', detail]]);
  assert.equal(calls[0][1], detail);
});

test('emit without a detail passes an empty object', () => {
  const events = createEvents();
  const details = [];
  events.on('hand:tapped', (detail) => details.push(detail));
  events.emit('hand:tapped');
  events.emit('hand:tapped', null);
  assert.deepEqual(details, [{}, {}]);
});

test('emit with no listeners does nothing', () => {
  const events = createEvents();
  assert.doesNotThrow(() => events.emit('scene:loaded', { id: 'kitchen' }));
});

test('on returns a function that removes the listener, once', () => {
  const events = createEvents();
  let count = 0;
  const listener = () => count++;
  const remove = events.on('steps:taken', listener);
  remove();
  events.emit('steps:taken');
  assert.equal(count, 0);
  events.on('steps:taken', listener);
  remove();
  events.emit('steps:taken');
  assert.equal(count, 1, 'a second call must not remove the listener added again');
});

test('off removes a listener, and does nothing when it isn\'t listening', () => {
  const events = createEvents();
  let count = 0;
  const listener = () => count++;
  events.on('hint:shown', listener);
  events.off('hint:shown', listener);
  events.emit('hint:shown');
  assert.equal(count, 0);
  assert.doesNotThrow(() => events.off('hint:shown', listener));
  assert.doesNotThrow(() => events.off('game:ended', () => {}));
});

test('the same function added twice is called once per emit', () => {
  const events = createEvents();
  let count = 0;
  const listener = () => count++;
  events.on('object:opened', listener);
  events.on('object:opened', listener);
  events.emit('object:opened');
  assert.equal(count, 1);
});

test('a listener removed during an emit isn\'t called, and one added during it waits for the next emit', () => {
  const events = createEvents();
  const calls = [];
  const late = () => calls.push('late');
  const removed = () => calls.push('removed');
  events.on('object:turned', () => {
    calls.push('first');
    events.off('object:turned', removed);
    events.on('object:turned', late);
  });
  events.on('object:turned', removed);
  events.emit('object:turned');
  assert.deepEqual(calls, ['first']);
  events.emit('object:turned');
  assert.deepEqual(calls, ['first', 'first', 'late']);
});

test('a throwing listener goes to onError, and the other listeners still run', () => {
  const errors = [];
  const events = createEvents({ onError: (error, name) => errors.push([error.message, name]) });
  const calls = [];
  events.on('game:ended', () => {
    throw new Error('broken listener');
  });
  events.on('game:ended', () => calls.push('after'));
  assert.doesNotThrow(() => events.emit('game:ended', { result: 'win' }));
  assert.deepEqual(calls, ['after']);
  assert.deepEqual(errors, [['broken listener', 'game:ended']]);
});

test('contract names are valid event names', () => {
  const names = [
    'calibration:completed', 'calibration:reset', 'steps:taken', 'hand:tapped', 'hand:held', 'hand:used',
    'hand:released', 'hand:lost', 'object:picked', 'object:accepted', 'object:rejected', 'object:opened',
    'object:turned', 'hint:shown', 'scene:loaded', 'game:ended', 'ui:setting-changed', 'timer:ended',
  ];
  for (const name of names) assert.match(name, EVENT_NAME);
});

test('names that aren\'t area:past-tense-verb throw, naming the call and the value', () => {
  const events = createEvents();
  const bad = ['objectAccepted', 'Object:accepted', 'object:Accepted', 'object:', ':accepted', 'object:accepted:again',
    'object accepted', 'object:-accepted', 'object:accepted-', 'ui:setting--changed', '', 42, null, undefined];
  for (const name of bad) {
    assert.throws(() => events.on(name, () => {}), (error) => {
      assert.ok(error instanceof TypeError);
      assert.match(error.message, /^events\.on\(\): the event name .* isn't valid\. Use area:past-tense-verb/);
      return true;
    }, String(name));
    assert.throws(() => events.emit(name), /^TypeError: events\.emit\(\)/, String(name));
    assert.throws(() => events.off(name, () => {}), /^TypeError: events\.off\(\)/, String(name));
  }
  assert.throws(() => events.emit('objectAccepted'), /the event name "objectAccepted" isn't valid/);
});

test('a listener that isn\'t a function throws, naming the event', () => {
  const events = createEvents();
  assert.throws(() => events.on('object:picked', 'open'), /^TypeError: events\.on\("object:picked", fn\): fn is "open", not a function\./);
  assert.throws(() => events.on('object:picked'), /fn is undefined, not a function/);
  assert.throws(() => events.off('object:picked', {}), /^TypeError: events\.off\("object:picked", fn\): fn is an object/);
});
