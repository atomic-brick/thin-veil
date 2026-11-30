// Tests for the rule helpers (spec events-ui, 2.1-2.9).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEvents } from '../sdk/events/core/bus.js';
import { createRules } from '../sdk/events/core/rules.js';

/** A bus, rule helpers, and a log of the actions they called. */
function setup(actionNames = ['show', 'hide', 'open', 'setText', 'endGame']) {
  const events = createEvents({ onError: (error) => { throw error; } });
  const calls = [];
  const actions = Object.fromEntries(actionNames.map((name) => [name, (...args) => calls.push([name, ...args])]));
  return { events, calls, rules: createRules({ events, actions }) };
}

test('createRules returns on, the five actions and stop', () => {
  const { rules } = setup();
  assert.deepEqual(Object.keys(rules).sort(), ['endGame', 'hide', 'on', 'open', 'setText', 'show', 'stop']);
});

test('on with an id runs only for that object', () => {
  const { events, rules } = setup();
  const heard = [];
  rules.on('object:accepted', 'lock', (detail) => heard.push(detail));
  events.emit('object:accepted', { id: 'drawer', item: 'brass-key' });
  events.emit('object:accepted', { id: 'lock', item: 'brass-key' });
  events.emit('object:opened', { id: 'lock' });
  assert.deepEqual(heard, [{ id: 'lock', item: 'brass-key' }]);
});

test('on without an id runs for every event of that name', () => {
  const { events, rules } = setup();
  const heard = [];
  rules.on('object:picked', (detail) => heard.push(detail.id));
  events.emit('object:picked', { id: 'key' });
  events.emit('object:picked', { id: 'extinguisher' });
  assert.deepEqual(heard, ['key', 'extinguisher']);
});

test('on returns a function that removes the rule', () => {
  const { events, rules } = setup();
  let count = 0;
  const remove = rules.on('object:turned', 'dial', () => count++);
  events.emit('object:turned', { id: 'dial' });
  remove();
  events.emit('object:turned', { id: 'dial' });
  assert.equal(count, 1);
});

test('a rule can call the actions, which pass their arguments to options.actions', () => {
  const { events, calls, rules } = setup();
  rules.on('object:accepted', 'lock', () => {
    rules.open('door');
    rules.show('exit-sign');
    rules.hide('lock');
    rules.setText('sign', 'The door is open');
    rules.endGame('win');
  });
  events.emit('object:accepted', { id: 'lock', item: 'brass-key' });
  assert.deepEqual(calls, [
    ['open', 'door'], ['show', 'exit-sign'], ['hide', 'lock'], ['setText', 'sign', 'The door is open'], ['endGame', 'win'],
  ]);
});

test('bad arguments throw, naming the action, the argument and the value', () => {
  const { rules } = setup();
  assert.throws(() => rules.open(''), /^TypeError: open\(id\): id is ""\. Pass the id of an object in scene\.js/);
  assert.throws(() => rules.show(42), /^TypeError: show\(id\): id is 42\./);
  assert.throws(() => rules.hide(), /^TypeError: hide\(id\): id is undefined\./);
  assert.throws(() => rules.setText('sign', 7), /^TypeError: setText\("sign", text\): text is 7, not a string\./);
  assert.throws(() => rules.endGame('timeout'), /^TypeError: endGame\(result\): result is "timeout"\. Use "win" or "lose"\./);
  assert.throws(() => rules.on('object:accepted', 3, () => {}), /^TypeError: on\("object:accepted", id, action\): id is 3\./);
  assert.throws(() => rules.on('object:accepted', 'lock'), /^TypeError: on\("object:accepted", "lock", action\): action is undefined, not a function\./);
  assert.throws(() => rules.on('objectAccepted', 'lock', () => {}), /the event name "objectAccepted" isn't valid/);
});

test('an action that options.actions doesn\'t provide throws, saying where it goes', () => {
  const { rules } = setup(['open']);
  assert.throws(() => rules.setText('sign', 'hi'), /^TypeError: setText\(\): there's no setText action\. Add setText to options\.actions/);
  assert.doesNotThrow(() => rules.open('door'));
});

test('endGame is ignored after the game ended, until the next scene loads', () => {
  const { events, calls, rules } = setup();
  events.emit('game:ended', { result: 'timeout' });
  rules.endGame('win');
  assert.deepEqual(calls, []);
  events.emit('scene:loaded', { id: 'kitchen-fire' });
  rules.endGame('win');
  rules.endGame('lose');
  assert.deepEqual(calls, [['endGame', 'win']], 'a second endGame in the same scene is ignored too');
});

test('stop removes every rule and listener', () => {
  const { events, calls, rules } = setup();
  let count = 0;
  rules.on('object:opened', () => count++);
  rules.on('object:opened', 'drawer', () => count++);
  rules.stop();
  events.emit('object:opened', { id: 'drawer' });
  assert.equal(count, 0);
  events.emit('game:ended', { result: 'lose' });
  rules.endGame('win');
  assert.deepEqual(calls, [['endGame', 'win']], 'after stop, the helpers no longer hear game:ended');
});

test('createRules needs a bus and an actions object', () => {
  const events = createEvents();
  assert.throws(() => createRules({ actions: {} }), /^TypeError: createRules\(\{ events, actions \}\): events is undefined, not an events bus\./);
  assert.throws(() => createRules({ events }), /^TypeError: createRules\(\{ events, actions \}\): actions is undefined, not an object\./);
  assert.throws(() => createRules(), /events is undefined/);
});
