// Tests for the aiming label: the name of the target and its gesture, from its abilities.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAbilityState, handleGesture, applyAction } from '../sdk/space/core/abilities.js';
import { gestureLabel, gesturePhrase, humanize } from '../sdk/space/core/label.js';

const box = { shape: 'box', size: [0.2, 0.2, 0.2], position: [0, 1, -1] };
const entry = {
  id: 'room',
  title: 'Room',
  room: { size: [4, 2.6, 4] },
  objects: [
    { id: 'music-box', ...box, abilities: { turn: { steps: 4 } } },
    { id: 'key', ...box, abilities: { pickUp: true } },
    { id: 'lock', ...box, abilities: { accept: { accepts: ['key'], hint: 'It needs a key.' } } },
    { id: 'door', ...box, abilities: { open: { locked: true, hint: 'Locked.' } } },
    { id: 'drawer', ...box, abilities: { open: { slide: [0, 0, 0.3] }, pull: { hint: 'Pull it.' } } },
    { id: 'locked-drawer', ...box, abilities: { open: { slide: [0, 0, 0.3], locked: true, hint: 'Locked.' }, pull: { hint: 'Pull it.' } } },
    { id: 'lever', ...box, abilities: { pull: { hint: 'Pull it.' } } },
    { id: 'note', ...box, abilities: { clue: { text: 'Hello.' } } },
    { id: 'fire', ...box, abilities: { use: { items: ['extinguisher'], seconds: 3, wrongHint: 'Use it.' } } },
    { id: 'extinguisher', ...box, abilities: { pickUp: true } },
    { id: 'rock', ...box },
    { id: 'bird-cage-door', ...box, abilities: { clue: { text: 'Hello.' } } },
  ],
};
const fresh = () => createAbilityState(entry);

test('humanize turns an id into words', () => {
  assert.equal(humanize('music-box'), 'Music box');
  assert.equal(humanize('key'), 'Key');
  assert.equal(humanize('bird-cage-door'), 'Bird cage door');
  assert.equal(humanize(''), '');
});

test('the examples in the spec', () => {
  const state = fresh();
  assert.equal(gestureLabel(state, 'music-box', 'hand'), 'Music box: pinch and twist');
  assert.equal(gestureLabel(state, 'key', 'hand'), 'Key: pinch and hold to pick up');
});

test('no target gives no label, and an unknown id too', () => {
  assert.equal(gestureLabel(fresh(), null), '');
  assert.equal(gestureLabel(fresh(), 'nothing'), '');
});

test('each ability has its gesture', () => {
  const state = fresh();
  assert.equal(gesturePhrase(state, 'lever', 'hand'), 'pinch and pull toward you');
  assert.equal(gesturePhrase(state, 'door', 'hand'), 'pinch to open');
  assert.equal(gesturePhrase(state, 'note', 'hand'), 'pinch to read');
});

test('a pullable drawer says pull, not open, until it is pulled; a locked one says open', () => {
  const state = fresh();
  assert.equal(gesturePhrase(state, 'drawer', 'hand'), 'pinch and pull toward you');
  assert.equal(gesturePhrase(state, 'locked-drawer', 'hand'), 'pinch to open');
});

test('touch and mouse get their own words', () => {
  const state = fresh();
  assert.equal(gestureLabel(state, 'music-box', 'touch'), 'Music box: tap to turn, or press and drag sideways to twist');
  assert.equal(gestureLabel(state, 'key', 'touch'), 'Key: press and hold to pick up');
  assert.equal(gesturePhrase(state, 'lever', 'touch'), 'press and drag down to pull');
  assert.equal(gesturePhrase(state, 'door', 'touch'), 'tap to open');
  assert.equal(gesturePhrase(state, 'note', 'touch'), 'tap to read');
  for (const word of ['pinch']) {
    for (const id of ['music-box', 'key', 'lever', 'door', 'note']) assert.ok(!gesturePhrase(state, id, 'touch').includes(word), `${id} touch label has "${word}"`);
  }
});

test('holding an item changes the label of what takes it', () => {
  const state = fresh();
  assert.equal(gesturePhrase(state, 'lock', 'hand'), 'takes the key', 'with nothing held');
  handleGesture(state, 'held', 'key');
  assert.equal(gesturePhrase(state, 'lock', 'hand'), 'pinch to give the key');
  assert.equal(gesturePhrase(state, 'lock', 'touch'), 'tap to give the key');
});

test('holding the right item makes a use target say how to use it', () => {
  const state = fresh();
  assert.equal(gesturePhrase(state, 'fire', 'hand'), 'needs the extinguisher');
  handleGesture(state, 'held', 'extinguisher');
  assert.equal(gesturePhrase(state, 'fire', 'hand'), 'keep pinching to use the extinguisher');
  assert.equal(gesturePhrase(state, 'fire', 'touch'), 'press and hold to use the extinguisher');
});

test('an object with nothing to say gets just its name', () => {
  assert.equal(gestureLabel(fresh(), 'rock'), 'Rock');
});

test('the label follows the object\'s state: once opened there is nothing left to say', () => {
  const state = fresh();
  assert.equal(gesturePhrase(state, 'door', 'hand'), 'pinch to open');
  handleGesture(state, 'tapped', 'door');
  assert.equal(gesturePhrase(state, 'door', 'hand'), 'pinch to open', 'a locked door stays closed');
  applyAction(state, 'open', 'door');
  assert.equal(gesturePhrase(state, 'door', 'hand'), '');
  applyAction(state, 'open', 'drawer');
  assert.equal(gestureLabel(state, 'drawer', 'hand'), 'Drawer');
});
