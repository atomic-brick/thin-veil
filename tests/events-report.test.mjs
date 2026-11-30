// Tests for the session report (spec events-ui, 3.1-3.10).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEvents } from '../sdk/events/core/bus.js';
import {
  createReportState, recordEvent, summarize, trackReport, reportToJson, reportToCsv, csvField,
} from '../sdk/events/core/report.js';

/** Replays [time, name, detail] events into a new report. */
function replay(log) {
  const state = createReportState();
  for (const [time, name, detail] of log) recordEvent(state, name, detail, time);
  return state;
}

/** A training session: one scene won, then a second one in progress. Times in ms. */
const SESSION = [
  [1000, 'scene:loaded', { id: 'kitchen-fire' }],
  [3000, 'object:picked', { id: 'extinguisher' }],
  [4500, 'object:rejected', { id: 'door', item: 'extinguisher', hint: 'Feel the door first' }],
  // The space sends the rejection's hint too. The rejection already counted it.
  [4500, 'hint:shown', { id: 'door', text: 'Feel the door first', kind: 'rejected' }],
  [5000, 'steps:taken', { count: 3, source: 'sensor' }],
  [6000, 'steps:taken', { count: 5, source: 'button' }],
  [7000, 'object:accepted', { id: 'door', item: 'extinguisher' }],
  [8000, 'object:opened', { id: 'door' }],
  [8500, 'hint:shown', { id: 'sign', text: 'Exit this way', kind: 'clue' }],
  [9050, 'object:turned', { id: 'valve' }],
  [11000, 'game:ended', { result: 'win' }],
  [12000, 'object:picked', { id: 'after-the-end' }],
  [12500, 'steps:taken', { count: 7, source: 'keys' }],
  [13000, 'scene:loaded', { id: 'office' }],
  [14000, 'steps:taken', { count: 9, source: 'keys' }],
  [15000, 'hint:shown', { text: 'Use the stairs' }],
];

test('a replayed session gives each scene its time, result, steps done, mistakes, hints, clues and walking', () => {
  const report = summarize(replay(SESSION), 20000);
  assert.deepEqual(report.scenes, [
    {
      number: 1, id: 'kitchen-fire', result: 'win', seconds: 10, stepsDone: 4, mistakes: 1, hints: 0, clues: 1,
      walking: { total: 5, sensor: 3, button: 2, keys: 0 },
    },
    {
      number: 2, id: 'office', result: '', seconds: 7, stepsDone: 0, mistakes: 0, hints: 1, clues: 0,
      walking: { total: 2, sensor: 0, button: 0, keys: 2 },
    },
  ]);
  assert.deepEqual(report.totals, {
    seconds: 17, stepsDone: 4, mistakes: 1, hints: 1, clues: 1, walking: { total: 7, sensor: 3, button: 2, keys: 2 },
  });
});

test('the timeline lists steps done, mistakes, hints and clues, with the scene and the seconds since it started', () => {
  const { timeline } = summarize(replay(SESSION), 20000);
  const entry = (sceneNumber, scene, seconds, event, id, item = '', text = '', kind = '') => ({ sceneNumber, scene, seconds, event, id, item, text, kind });
  assert.deepEqual(timeline, [
    entry(1, 'kitchen-fire', 2, 'object:picked', 'extinguisher'),
    entry(1, 'kitchen-fire', 3.5, 'object:rejected', 'door', 'extinguisher', 'Feel the door first'),
    entry(1, 'kitchen-fire', 6, 'object:accepted', 'door', 'extinguisher'),
    entry(1, 'kitchen-fire', 7, 'object:opened', 'door'),
    entry(1, 'kitchen-fire', 7.5, 'hint:shown', 'sign', '', 'Exit this way', 'clue'),
    entry(1, 'kitchen-fire', 8.1, 'object:turned', 'valve'),
    entry(2, 'office', 2, 'hint:shown', '', '', 'Use the stairs'),
  ]);
});

test('each event counts once: a rejection is a mistake, a clue is a clue, and other hints are hints', () => {
  const report = summarize(replay([
    [0, 'scene:loaded', { id: 'hall' }],
    [100, 'object:rejected', { id: 'lock', item: 'spoon', hint: 'It needs a key' }],
    [100, 'hint:shown', { id: 'lock', text: 'It needs a key', kind: 'rejected' }],
    [200, 'hint:shown', { id: 'door', text: 'It\'s locked', kind: 'locked' }],
    [300, 'hint:shown', { id: 'note', text: 'The code is 42', kind: 'clue' }],
    [400, 'hint:shown', { id: 'note', text: 'The code is 42', kind: 'clue' }],
    [500, 'hint:shown', { text: 'Try the drawer' }],
  ]), 1000);
  const { mistakes, hints, clues } = report.scenes[0];
  assert.deepEqual({ mistakes, hints, clues }, { mistakes: 1, hints: 2, clues: 2 });
  assert.deepEqual(report.timeline.map(({ event, kind }) => [event, kind]), [
    ['object:rejected', ''],
    ['hint:shown', 'locked'],
    ['hint:shown', 'clue'],
    ['hint:shown', 'clue'],
    ['hint:shown', ''],
  ]);
});

test('events after game:ended are ignored until the next scene:loaded, but the step total is still read', () => {
  const report = summarize(replay(SESSION), 20000);
  assert.equal(report.timeline.some((entry) => entry.id === 'after-the-end'), false);
  assert.equal(report.scenes[1].walking.keys, 2, 'the 2 steps walked after the end are not counted in the next scene');
});

test('events before any scene:loaded go to "scene 1", and scenes without an id are numbered', () => {
  const state = replay([
    [0, 'object:picked', { id: 'key' }],
    [2000, 'scene:loaded', {}],
    [2500, 'object:opened', { id: 'drawer' }],
  ]);
  const report = summarize(state, 4000);
  assert.deepEqual(report.scenes.map(({ number, id, result, seconds, stepsDone }) => ({ number, id, result, seconds, stepsDone })), [
    { number: 1, id: 'scene 1', result: '', seconds: 2, stepsDone: 1 },
    { number: 2, id: 'scene 2', result: '', seconds: 2, stepsDone: 1 },
  ]);
  assert.deepEqual(report.timeline.map((entry) => [entry.scene, entry.seconds]), [['scene 1', 0], ['scene 2', 0.5]]);
});

test('a scene:loaded during a scene ends it with no result', () => {
  const report = summarize(replay([
    [0, 'scene:loaded', { id: 'stairs' }],
    [4000, 'scene:loaded', { id: 'stairs' }],
  ]), 10000);
  assert.deepEqual(report.scenes.map(({ number, id, result, seconds }) => [number, id, result, seconds]), [
    [1, 'stairs', '', 4],
    [2, 'stairs', '', 6],
  ]);
});

test('a step total lower than the last one counts as a counter that restarted from 0', () => {
  const report = summarize(replay([
    [0, 'scene:loaded', { id: 'hall' }],
    [1, 'steps:taken', { count: 10, source: 'sensor' }],
    [2, 'steps:taken', { count: 12, source: 'sensor' }],
    [3, 'steps:taken', { count: 2, source: 'sensor' }],
    [4, 'steps:taken', { count: 3, source: 'sensor' }],
  ]), 5);
  assert.equal(report.scenes[0].walking.sensor, 15);
});

test('steps from an unknown source count in the total only, and a bad count adds nothing', () => {
  const report = summarize(replay([
    [0, 'steps:taken', { count: 4, source: 'joystick' }],
    [1, 'steps:taken', { count: 'six', source: 'keys' }],
    [2, 'steps:taken', { source: 'keys' }],
    [3, 'steps:taken', { count: -1, source: 'keys' }],
  ]), 5);
  assert.deepEqual(report.scenes[0].walking, { total: 4, sensor: 0, button: 0, keys: 0 });
});

test('other events, and details that are missing or have the wrong types, don\'t break the report', () => {
  const report = summarize(replay([
    [0, 'hand:tapped', {}],
    [0, 'scene:loaded', { id: 42 }],
    [1000, 'object:accepted', undefined],
    [2000, 'object:rejected', { id: 'lock', hint: 7 }],
    [3000, 'game:ended', {}],
  ]), 5000);
  assert.deepEqual(report.scenes.map(({ id, result, stepsDone, mistakes }) => [id, result, stepsDone, mistakes]), [['scene 1', '', 1, 1]]);
  assert.deepEqual(report.timeline.map(({ event, id, item, text }) => [event, id, item, text]), [
    ['object:accepted', '', '', ''],
    ['object:rejected', 'lock', '', ''],
  ]);
});

test('summarize doesn\'t change the report, and times a scene in progress up to now', () => {
  const state = replay(SESSION.slice(0, 3));
  const before = structuredClone(state);
  assert.equal(summarize(state, 4000).scenes[0].seconds, 3);
  assert.equal(summarize(state, 61000).scenes[0].seconds, 60);
  assert.deepEqual(state, before);
});

test('trackReport records events from the bus with the clock it is given, until stop', () => {
  const events = createEvents({ onError: (error) => { throw error; } });
  let time = 1000;
  const tracker = trackReport({ events, now: () => time });
  events.emit('scene:loaded', { id: 'kitchen-fire' });
  time = 2500;
  events.emit('object:picked', { id: 'extinguisher' });
  time = 4000;
  assert.deepEqual(tracker.getReport().scenes.map(({ id, seconds, stepsDone }) => [id, seconds, stepsDone]), [['kitchen-fire', 3, 1]]);
  tracker.stop();
  events.emit('object:opened', { id: 'door' });
  assert.equal(tracker.getReport().totals.stepsDone, 1);
});

test('trackReport needs a bus and a clock', () => {
  assert.throws(() => trackReport({ now: () => 0 }), /^TypeError: trackReport\(\{ events, now \}\): events is undefined, not an events bus\./);
  assert.throws(() => trackReport({ events: createEvents(), now: 5 }), /^TypeError: trackReport\(\{ events, now \}\): now is 5, not a function\./);
});

test('the JSON has the time it was made, the totals, the scenes and the timeline', () => {
  const report = summarize(replay(SESSION), 20000);
  const json = reportToJson(report, '2026-11-30T10:00:00.000Z');
  const parsed = JSON.parse(json);
  assert.deepEqual(Object.keys(parsed), ['generatedAt', 'totals', 'scenes', 'timeline']);
  assert.deepEqual(parsed, { generatedAt: '2026-11-30T10:00:00.000Z', ...report });
});

test('the CSV has the scenes table with a total row, an empty line, and the timeline table', () => {
  const report = summarize(replay(SESSION.slice(0, 11)), 20000);
  assert.equal(reportToCsv(report), [
    'number,scene,result,seconds,steps_done,mistakes,hints,clues,walking_steps,walking_sensor,walking_button,walking_keys',
    '1,kitchen-fire,win,10,4,1,0,1,5,3,2,0',
    'total,,,10,4,1,0,1,5,3,2,0',
    '',
    'scene_number,scene,seconds,event,kind,id,item,text',
    '1,kitchen-fire,2,object:picked,,extinguisher,,',
    '1,kitchen-fire,3.5,object:rejected,,door,extinguisher,Feel the door first',
    '1,kitchen-fire,6,object:accepted,,door,extinguisher,',
    '1,kitchen-fire,7,object:opened,,door,,',
    '1,kitchen-fire,7.5,hint:shown,clue,sign,,Exit this way',
    '1,kitchen-fire,8.1,object:turned,,valve,,',
    '',
  ].join('\r\n'));
});

test('an empty report still has both headers and a total row', () => {
  const lines = reportToCsv(summarize(createReportState(), 0)).split('\r\n');
  assert.deepEqual(lines.slice(1), ['total,,,0,0,0,0,0,0,0,0,0', '', 'scene_number,scene,seconds,event,kind,id,item,text', '']);
});

test('CSV fields with commas, quotes or line breaks are quoted', () => {
  assert.equal(csvField('Feel the door, then open it'), '"Feel the door, then open it"');
  assert.equal(csvField('The "red" valve'), '"The ""red"" valve"');
  assert.equal(csvField('two\nlines'), '"two\nlines"');
  assert.equal(csvField('plain'), 'plain');
  assert.equal(csvField(3.5), '3.5');
});

test('CSV text that a spreadsheet could run as a formula gets a \' in front, but numbers don\'t', () => {
  assert.equal(csvField('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvField('+1'), '\'+1');
  assert.equal(csvField('-1'), '\'-1');
  assert.equal(csvField('@SUM(A1)'), '\'@SUM(A1)');
  assert.equal(csvField('\tcmd'), '\'\tcmd');
  assert.equal(csvField('\rcmd'), '"\'\rcmd"');
  assert.equal(csvField(-1), '-1');
});

test('a hint with a formula in it can\'t run when the CSV is opened', () => {
  const report = summarize(replay([[0, 'hint:shown', { text: '=1+1' }]]), 1000);
  assert.match(reportToCsv(report), /\r\n1,scene 1,0,hint:shown,,,,'=1\+1\r\n$/);
});
