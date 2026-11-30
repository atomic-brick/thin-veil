// Tests for the steering files' front matter. Kiro reads front matter only
// when it comes first in the file, and its inclusion value decides when the
// file loads: the four project files in every chat, and the new-app
// interview only when a developer asks for it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const STEERING = new URL('../.kiro/steering/', import.meta.url);
const INCLUSION_MODES = ['always', 'fileMatch', 'manual', 'auto'];

/**
 * Reads the front matter at the very start of a file.
 * Returns null when the file doesn't start with it.
 * @param {string} text
 * @returns {Record<string, string> | null}
 */
function parseFrontMatter(text) {
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text.replace(/\r\n?/g, '\n'));
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split('\n')) {
    const field = /^([A-Za-z]+):\s*(.*)$/.exec(line.trim());
    if (field) fields[field[1]] = field[2].trim().replace(/^(["'])(.*)\1$/, '$2');
  }
  return fields;
}

/** The front matter of one file in .kiro/steering/. */
const frontMatterOf = (name) => parseFrontMatter(readFileSync(new URL(name, STEERING), 'utf8'));

test('front matter counts only at the very start of the file', () => {
  assert.deepEqual(parseFrontMatter('---\ninclusion: manual\n---\n# Title'), { inclusion: 'manual' });
  assert.deepEqual(parseFrontMatter('---\r\ninclusion: "always"\r\n---\r\n'), { inclusion: 'always' });
  assert.equal(parseFrontMatter('\n---\ninclusion: manual\n---\n'), null, 'a blank line first');
  assert.equal(parseFrontMatter('\uFEFF---\ninclusion: manual\n---\n'), null, 'a byte order mark first');
  assert.equal(parseFrontMatter('# Title\n---\ninclusion: manual\n---\n'), null, 'a heading first');
});

test('every steering file starts with front matter and a known inclusion mode', () => {
  const files = readdirSync(STEERING).filter((name) => name.endsWith('.md'));
  assert.ok(files.length >= 5, `expected at least 5 steering files, found ${files.length}`);
  for (const name of files) {
    const fields = frontMatterOf(name);
    assert.ok(fields, `${name} must start with front matter between --- lines, with nothing before it`);
    assert.ok(INCLUSION_MODES.includes(fields.inclusion), `${name} has inclusion "${fields.inclusion}", which isn't one of ${INCLUSION_MODES.join(', ')}`);
  }
});

test('the four project steering files load in every chat', () => {
  for (const name of ['product.md', 'tech.md', 'structure.md', 'conventions.md']) {
    assert.equal(frontMatterOf(name)?.inclusion, 'always', `${name} must keep inclusion: always`);
  }
});

test('the new-app interview loads only when a developer asks for it', () => {
  assert.equal(
    frontMatterOf('new-experience-interview.md')?.inclusion,
    'manual',
    'new-experience-interview.md must keep inclusion: manual, or it starts in every chat',
  );
});
