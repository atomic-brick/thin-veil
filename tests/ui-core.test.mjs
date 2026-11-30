// Tests for the ui component's pure parts (spec events-ui, 4.4, 4.7, 4.9, 4.10, 5.1, 5.5).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SETTING_NAMES, DEFAULT_SETTINGS, PRIVACY_MESSAGE, parseSettings, serializeSettings, checkSetting, displayTime,
  formatDuration, resultTitle, resultLabel, calibrationText, sceneRows, timelineRows, describeEntry, SCENE_HEADINGS,
} from '../sdk/ui/core.js';

test('the settings are calm, reduce motion, seated, captions and sound, with captions and sound on by default', () => {
  assert.deepEqual(SETTING_NAMES, ['calm', 'reduceMotion', 'seated', 'captions', 'sound']);
  assert.deepEqual({ ...DEFAULT_SETTINGS }, { calm: false, reduceMotion: false, seated: false, captions: true, sound: true });
});

test('the privacy message is the one in product.md', () => {
  assert.equal(PRIVACY_MESSAGE, 'Your camera is processed on your device. This app sends nothing, and your browser blocks it from contacting any other site.');
});

test('parseSettings reads saved booleans and keeps the defaults for the rest', () => {
  const saved = JSON.stringify({ calm: true, seated: true, sound: false, captions: 'no', extra: true });
  assert.deepEqual(parseSettings(saved, { ...DEFAULT_SETTINGS, reduceMotion: true }), {
    calm: true, reduceMotion: true, seated: true, captions: true, sound: false,
  });
});

test('parseSettings falls back to the defaults for nothing saved, broken JSON and non-objects', () => {
  for (const text of [null, '', '{broken', '[true]', '42', 'null', '"calm"']) {
    assert.deepEqual(parseSettings(text), { ...DEFAULT_SETTINGS }, String(text));
  }
  assert.equal(parseSettings(null, { reduceMotion: true }).reduceMotion, true, 'the device\'s reduce-motion default');
  assert.equal(parseSettings(null, { captions: 'yes' }).captions, true, 'a default that isn\'t a boolean is ignored');
});

test('serializeSettings keeps only the five known settings, and parseSettings reads it back', () => {
  const settings = { calm: true, reduceMotion: false, seated: true, captions: false, sound: true, secret: 'x' };
  const text = serializeSettings(settings);
  assert.deepEqual(JSON.parse(text), { calm: true, reduceMotion: false, seated: true, captions: false, sound: true });
  assert.deepEqual(parseSettings(text), { calm: true, reduceMotion: false, seated: true, captions: false, sound: true });
});

test('checkSetting throws for unknown names and values that aren\'t booleans', () => {
  assert.doesNotThrow(() => checkSetting('sound', false));
  assert.throws(() => checkSetting('volume', true), /^TypeError: setSetting\(name, value\): there's no setting "volume"\. Use calm, reduceMotion, seated, captions, sound\./);
  assert.throws(() => checkSetting('seated', 'yes'), /^TypeError: setSetting\("seated", value\): value is "yes"\. Use true or false\./);
  assert.throws(() => checkSetting('calm', 1), /value is 1\./);
});

test('captions and hints show longer for longer text, from 2.5 s up to 8 s', () => {
  assert.equal(displayTime(''), 2500);
  assert.equal(displayTime('Lock clicks.'), 2500 + 60 * 12);
  assert.equal(displayTime('x'.repeat(500)), 8000);
  assert.equal(displayTime(undefined), 2500);
});

test('formatDuration shows minutes and seconds, rounding down', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(9.9), '0:09');
  assert.equal(formatDuration(75.2), '1:15');
  assert.equal(formatDuration(3600), '60:00');
  assert.equal(formatDuration(-3), '0:00');
  assert.equal(formatDuration(NaN), '0:00');
});

test('the end screen has a title for each result', () => {
  assert.equal(resultTitle('win'), 'Well done');
  assert.equal(resultTitle('lose'), 'Not this time');
  assert.equal(resultTitle('timeout'), 'Time\'s up');
  assert.equal(resultTitle('other'), 'The end');
  assert.equal(resultLabel(''), 'Not finished');
  assert.equal(resultLabel('timeout'), 'Time ran out');
});

test('the calibration prompt has seated wording when seated play is on', () => {
  assert.match(calibrationText(false), /^Stand in the middle of your room/);
  assert.match(calibrationText(true), /^Sit comfortably/);
  for (const seated of [false, true]) assert.match(calibrationText(seated), /Then tap Calibrate\.$/);
});

const walking = (total) => ({ total, sensor: total, button: 0, keys: 0 });
const REPORT = {
  totals: { seconds: 95.5, stepsDone: 5, mistakes: 1, hints: 2, clues: 1, walking: walking(30) },
  scenes: [
    { number: 1, id: 'kitchen-fire', result: 'win', seconds: 75.2, stepsDone: 4, mistakes: 1, hints: 1, clues: 1, walking: walking(20) },
    { number: 2, id: 'office', result: '', seconds: 20.3, stepsDone: 1, mistakes: 0, hints: 1, clues: 0, walking: walking(10) },
  ],
  timeline: [
    { sceneNumber: 1, scene: 'kitchen-fire', seconds: 4.2, event: 'object:picked', kind: '', id: 'extinguisher', item: '', text: '' },
    { sceneNumber: 1, scene: 'kitchen-fire', seconds: 9, event: 'object:rejected', kind: '', id: 'door', item: 'extinguisher', text: 'Feel it first' },
    { sceneNumber: 1, scene: 'kitchen-fire', seconds: 12, event: 'hint:shown', kind: 'clue', id: 'sign', item: '', text: 'Exit this way' },
    { sceneNumber: 2, scene: 'office', seconds: 65, event: 'hint:shown', kind: '', id: '', item: '', text: 'Use the stairs' },
  ],
};

test('the scenes table has one row per scene, and a total row when there is more than one', () => {
  assert.deepEqual(SCENE_HEADINGS, ['Scene', 'Result', 'Time', 'Steps done', 'Mistakes', 'Hints', 'Clues', 'Walking steps']);
  assert.deepEqual(sceneRows(REPORT), [
    ['kitchen-fire', 'Won', '1:15', '4', '1', '1', '1', '20'],
    ['office', 'Not finished', '0:20', '1', '0', '1', '0', '10'],
    ['Total', '', '1:35', '5', '1', '2', '1', '30'],
  ]);
  assert.equal(sceneRows({ ...REPORT, scenes: REPORT.scenes.slice(0, 1) }).length, 1);
});

test('the timeline shows the scene, the time in it and what happened', () => {
  assert.deepEqual(timelineRows(REPORT), [
    ['kitchen-fire', '0:04', 'Picked up extinguisher'],
    ['kitchen-fire', '0:09', 'Mistake: door rejected extinguisher'],
    ['kitchen-fire', '0:12', 'Clue: Exit this way'],
    ['office', '1:05', 'Hint: Use the stairs'],
  ]);
  assert.equal(describeEntry({ event: 'object:accepted', id: 'lock', item: 'brass-key', text: '' }), 'lock accepted brass-key');
  assert.equal(describeEntry({ event: 'object:accepted', id: 'lock', item: '', text: '' }), 'lock accepted');
  assert.equal(describeEntry({ event: 'object:opened', id: 'door', item: '', text: '' }), 'Opened door');
  assert.equal(describeEntry({ event: 'object:turned', id: 'valve', item: '', text: '' }), 'Turned valve');
  assert.equal(describeEntry({ event: 'object:rejected', id: 'door', item: '', text: '' }), 'Mistake: door');
});
