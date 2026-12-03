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
    { id: 'study-door', ...box, abilities: { accept: { accepts: ['brass-key'], hint: 'Locked.' }, open: { locked: true, hint: 'Locked.' } } },
    { id: 'brass-key', ...box, abilities: { pickUp: true } },
    { id: 'safe', ...box, abilities: { accept: { accepts: ['key', 'brass-key'], hint: 'Locked.' }, open: { locked: true, hint: 'Locked.' } } },
    { id: 'gate', ...box, abilities: { accept: { accepts: ['key'], hint: 'Locked.' }, open: { hint: 'Open.' } } },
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

test('a locked door that takes a key says what it needs, until the player holds the key', () => {
  const state = fresh();
  assert.equal(gestureLabel(state, 'study-door', 'hand'), 'Study door: locked, needs the brass key');
  assert.equal(gestureLabel(state, 'study-door', 'touch'), 'Study door: locked, needs the brass key', 'the same for touch and mouse');
  handleGesture(state, 'held', 'brass-key');
  assert.equal(gestureLabel(state, 'study-door', 'hand'), 'Study door: pinch to give the brass key');
  assert.equal(gestureLabel(state, 'study-door', 'touch'), 'Study door: tap to give the brass key');
  // Holding the wrong item doesn't change it.
  const other = fresh();
  handleGesture(other, 'held', 'key');
  assert.equal(gestureLabel(other, 'study-door', 'hand'), 'Study door: locked, needs the brass key');
});

test('a locked thing that takes either of two items names both; an unlocked one, or one with no accept, says what it did before', () => {
  assert.equal(gesturePhrase(fresh(), 'safe', 'hand'), 'locked, needs the key or the brass key');
  assert.equal(gesturePhrase(fresh(), 'gate', 'hand'), 'pinch to open', 'not locked, so it just opens');
  assert.equal(gesturePhrase(fresh(), 'door', 'hand'), 'pinch to open', 'locked, but nothing is said to unlock it');
  assert.equal(gesturePhrase(fresh(), 'locked-drawer', 'hand'), 'pinch to open');
});

test('once the door has the key, or is open, the label stops saying it is locked', () => {
  const state = fresh();
  handleGesture(state, 'held', 'brass-key');
  handleGesture(state, 'released', 'study-door');
  assert.equal(state.objects.get('study-door').accepted.includes('brass-key'), true, 'the door took the key');
  assert.equal(gesturePhrase(state, 'study-door', 'hand'), 'pinch to open', 'nothing left to need');
  applyAction(state, 'open', 'study-door');
  assert.equal(gesturePhrase(state, 'study-door', 'hand'), '');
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
