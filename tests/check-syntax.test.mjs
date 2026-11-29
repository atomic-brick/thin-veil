// Tests for the syntax check, which runs node --check.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSyntax, summarizeNodeCheck } from '../scripts/checks/syntax.mjs';
import { fixture } from './check-helpers.mjs';

test('the good fixture passes, and vendor files are skipped', async () => {
  const { problems, summary } = await checkSyntax(fixture('good'));
  assert.deepEqual(problems, []);
  assert.equal(summary, '9 files');
});

test('a syntax error fails with its line number', async () => {
  const { problems } = await checkSyntax(fixture('bad'));
  assert.equal(problems.length, 1);
  assert.equal(problems[0].file, 'broken.js');
  assert.equal(problems[0].line, 2);
  assert.match(problems[0].message, /SyntaxError/);
});

test('summarizeNodeCheck keeps the error line and the line number', () => {
  const output = 'C:\\x\\broken.js:2\nexport const = 1;\n             ^\n\nSyntaxError: Unexpected token \'=\'\n    at wrapSafe (node:internal)\n\nNode.js v26.0.0\n';
  assert.deepEqual(summarizeNodeCheck(output), { line: 2, message: "SyntaxError: Unexpected token '='. Fix the syntax error." });
});
