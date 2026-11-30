// Tests for custom endings: the scene format's check (spec integration, 10.4)
// and the ui's choice of words and delay (10.1-10.3, 11.1).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateScene, ENDING_RESULTS, MAX_ENDING_DELAY } from '../sdk/space/core/scene-format.js';
import { endingFor, MAX_END_DELAY } from '../sdk/ui/core.js';

/** A valid one-scene app, with endings at the app level and for the scene. */
function app(endings, sceneEndings) {
  const entry = { id: 'hall', title: 'Hall', room: { size: [4, 2.6, 4] } };
  if (sceneEndings !== undefined) entry.endings = sceneEndings;
  const file = { scenes: [entry] };
  if (endings !== undefined) file.endings = endings;
  return file;
}

const wheres = (problems) => problems.map((problem) => problem.where);
const messageAt = (problems, where) => problems.find((problem) => problem.where === where)?.message;

test('endings for win, lose and timeout, with a delay, are valid at the app level and for a scene', () => {
  const endings = {
    win: { title: 'You got out', text: 'The door swings open.' },
    lose: { title: 'Not this time' },
    timeout: { text: 'The lights go out.' },
    delaySeconds: 3,
  };
  assert.deepEqual(validateScene(app(endings)), []);
  assert.deepEqual(validateScene(app(undefined, endings)), []);
  assert.deepEqual(validateScene(app({}, { delaySeconds: 0 })), []);
  assert.deepEqual([...ENDING_RESULTS], ['win', 'lose', 'timeout']);
});

test('endings that are not an object fail, with an example', () => {
  for (const bad of ['You got out', 5, null, ['win']]) {
    const problems = validateScene(app(bad));
    assert.deepEqual(wheres(problems), ['endings'], JSON.stringify(bad));
    assert.match(problems[0].message, /^must be an object, such as \{ win: \{ title: 'You got out'/);
  }
});

test('a field that is not win, lose, timeout or delaySeconds fails, with a suggestion', () => {
  const problems = validateScene(app({ won: { title: 'Out' }, seconds: 3 }));
  assert.deepEqual(wheres(problems), ['endings, won', 'endings, seconds']);
  assert.match(messageAt(problems, 'endings, won'), /"won" isn't a field here\. Did you mean "win"\? Fields here: win, lose, timeout, delaySeconds\./);
});

test('an ending must be an object with a known field, and a title or text', () => {
  assert.match(messageAt(validateScene(app({ win: 'You got out' })), 'endings.win'), /^must be an object with a title and some text, such as \{ title: 'You got out'/);
  assert.match(messageAt(validateScene(app({ win: {} })), 'endings.win'), /^needs a title, some text, or both/);
  const problems = validateScene(app({ win: { title: 'Out', body: 'x' } }));
  assert.deepEqual(wheres(problems), ['endings.win, body']);
  assert.match(problems[0].message, /"body" isn't a field here\. Fields here: title, text\./);
});

test('a title or text must be some text', () => {
  const problems = validateScene(app({ win: { title: '', text: 4 }, timeout: { title: '   ' } }));
  assert.deepEqual(wheres(problems), ['endings.win.title', 'endings.win.text', 'endings.timeout.title']);
  assert.match(messageAt(problems, 'endings.win.title'), /^must be some text, such as 'You got out'\. Got ""\./);
  assert.match(messageAt(problems, 'endings.win.text'), /^must be some text, such as 'The door swings open\.'\. Got 4\./);
});

test('delaySeconds must be a number from 0 to 60', () => {
  for (const good of [0, 0.5, 3, MAX_ENDING_DELAY]) assert.deepEqual(validateScene(app({ delaySeconds: good })), [], String(good));
  for (const bad of [-1, 61, '3', null, Number.NaN, Infinity]) {
    const problems = validateScene(app({ delaySeconds: bad }));
    assert.deepEqual(wheres(problems), ['endings.delaySeconds'], String(bad));
    assert.match(problems[0].message, /^must be a number of seconds from 0 to 60, such as 3, to wait before the end screen\./);
  }
});

test('each scene\'s endings are checked too, and the problem names the scene', () => {
  const problems = validateScene(app(undefined, { win: { title: 7 }, delaySeconds: 99 }));
  assert.deepEqual(wheres(problems), ['scene "hall", endings.win.title', 'scene "hall", endings.delaySeconds']);
});

test('the ui and the scene format agree on the longest delay', () => {
  assert.equal(MAX_END_DELAY, MAX_ENDING_DELAY);
});

test('the end screen uses its own titles, and no text, without endings', () => {
  assert.deepEqual(endingFor(undefined, undefined, 'win'), { title: 'Well done', text: '', delaySeconds: 0 });
  assert.deepEqual(endingFor(null, null, 'lose'), { title: 'Not this time', text: '', delaySeconds: 0 });
  assert.deepEqual(endingFor({}, {}, 'timeout'), { title: 'Time\'s up', text: '', delaySeconds: 0 });
  assert.equal(endingFor(null, null, 'something-else').title, 'The end');
});

test('an ending gives its title and text for its result only', () => {
  const endings = { win: { title: 'You got out', text: 'The door swings open.' }, timeout: { title: 'Out of time' }, delaySeconds: 2 };
  assert.deepEqual(endingFor(endings, null, 'win'), { title: 'You got out', text: 'The door swings open.', delaySeconds: 2 });
  assert.deepEqual(endingFor(endings, null, 'timeout'), { title: 'Out of time', text: '', delaySeconds: 2 });
  assert.deepEqual(endingFor(endings, null, 'lose'), { title: 'Not this time', text: '', delaySeconds: 2 });
});

test('a scene\'s endings override the app\'s field by field, and its delay replaces the app\'s', () => {
  const appEndings = { win: { title: 'You got out', text: 'The door swings open.' }, lose: { title: 'Caught' }, delaySeconds: 3 };
  const sceneEndings = { win: { title: 'Hall cleared' }, delaySeconds: 0 };
  assert.deepEqual(endingFor(appEndings, sceneEndings, 'win'), { title: 'Hall cleared', text: 'The door swings open.', delaySeconds: 0 });
  assert.deepEqual(endingFor(appEndings, sceneEndings, 'lose'), { title: 'Caught', text: '', delaySeconds: 0 });
  // A scene that sets no delay keeps the app's.
  assert.equal(endingFor(appEndings, { win: { text: 'Quiet.' } }, 'win').delaySeconds, 3);
  assert.equal(endingFor(appEndings, { win: { text: 'Quiet.' } }, 'win').text, 'Quiet.');
});

test('bad values in endings are skipped, and the delay is kept in range', () => {
  const sloppy = { win: { title: '', text: 5 }, delaySeconds: 500 };
  assert.deepEqual(endingFor(sloppy, null, 'win'), { title: 'Well done', text: '', delaySeconds: MAX_END_DELAY });
  assert.equal(endingFor({ delaySeconds: -2 }, { delaySeconds: 'soon' }, 'win').delaySeconds, 0);
  assert.equal(endingFor({ delaySeconds: 4 }, { delaySeconds: -1 }, 'win').delaySeconds, 4, 'a bad scene delay falls back to the app\'s');
});

test('a result named like an object method gets no ending', () => {
  assert.deepEqual(endingFor({ delaySeconds: 1 }, null, 'constructor'), { title: 'The end', text: '', delaySeconds: 1 });
  assert.deepEqual(endingFor({ delaySeconds: 1 }, null, '__proto__'), { title: 'The end', text: '', delaySeconds: 1 });
});
