// Tests for the inline code check.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkInline } from '../scripts/checks/inline.mjs';
import { fixture, messagesFor } from './check-helpers.mjs';

test('the good fixture passes, including its inline import map', () => {
  assert.deepEqual(checkInline(fixture('good')).problems, []);
});

test('inline scripts, handlers, styles and javascript: URLs fail, but comments don\'t', () => {
  const problems = checkInline(fixture('bad')).problems.filter((p) => p.file === 'inline.html');
  assert.deepEqual(problems.map((p) => p.line), [7, 10, 11, 12, 13]);
  const messages = messagesFor(problems, 'inline.html');
  assert.match(messages[0], /Inline <style> block/);
  assert.match(messages[1], /Inline <script>/);
  assert.match(messages[2], /Inline event handler onclick=/);
  assert.match(messages[3], /Inline style attribute on <p>/);
  assert.match(messages[4], /javascript: URL/);
});
