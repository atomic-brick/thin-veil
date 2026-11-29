// Tests for the readers the checks share: the JS lexer, the HTML reader,
// the CSS reader and the path helpers.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lexJs, jsImports, isGlobalReference } from '../scripts/checks/js.mjs';
import { parseHtml, parseCsp, readImportMap, htmlRefs, decodeEntities } from '../scripts/checks/html.mjs';
import { cssRefs } from '../scripts/checks/css.mjs';
import { classifyRef, resolveRef } from '../scripts/checks/project.mjs';

test('the lexer finds static, re-export, side-effect and dynamic imports', () => {
  const { tokens, error } = lexJs([
    "import { a } from './a.js';",
    'import b, { c as d } from "../b.js";',
    "export { e } from './e.js';",
    "export * from './f.js';",
    "import './side.js';",
    "const lazy = import('./lazy.js');",
    'const computed = import(name);',
  ].join('\n'));
  assert.equal(error, null);
  assert.deepEqual(
    jsImports(tokens).map(({ specifier, line, dynamic }) => [specifier, line, dynamic]),
    [['./a.js', 1, false], ['../b.js', 2, false], ['./e.js', 3, false], ['./f.js', 4, false], ['./side.js', 5, false], ['./lazy.js', 6, true]],
  );
});

test('the lexer skips comments and strings that only look like imports', () => {
  const { tokens } = lexJs([
    "// import x from 'line-comment.js';",
    "/* import y from 'block-comment.js'; */",
    "const text = \"import z from 'inside-a-string.js'\";",
    "const obj = { from: 'not-an-import.js' };",
    "Array.from('abc');",
  ].join('\n'));
  assert.deepEqual(jsImports(tokens), []);
});

test('the lexer tells regular expressions from division', () => {
  const { tokens, error } = lexJs([
    "const re = /(['\"])(.*?)\\1/g;",
    'const half = (x + y) / 2 / 3;',
    "if (/^x/.test(s)) { done('/'); }",
  ].join('\n'));
  assert.equal(error, null);
  assert.deepEqual(tokens.filter((t) => t.type === 'regex').map((t) => t.value), ["/(['\"])(.*?)\\1/g", '/^x/']);
  assert.deepEqual(tokens.filter((t) => t.type === 'str').map((t) => t.value), ['/']);
});

test('the lexer reads nested template literals', () => {
  const { tokens, error } = lexJs('const t = `a ${ { k: `inner ${1}` }.k } b`; const u = `/plain`;');
  assert.equal(error, null);
  const templates = tokens.filter((t) => t.type === 'tpl');
  assert.deepEqual(templates.map((t) => [t.value, t.complete]), [['a ', false], ['inner ', false], ['/plain', true]]);
});

test('the lexer reports an unclosed string with its line', () => {
  const { error } = lexJs("const ok = 1;\nconst broken = 'never closed;\n");
  assert.deepEqual(error, { message: 'a string is never closed', line: 2 });
});

test('isGlobalReference ignores properties, object keys and declarations', () => {
  const { tokens } = lexJs('a.window; ({ window: 1 }); const window = 2; use(window);');
  const flags = tokens.map((t, k) => (t.value === 'window' ? isGlobalReference(tokens, k) : null)).filter((f) => f !== null);
  assert.deepEqual(flags, [false, false, false, true]);
});

test('the HTML reader finds tags, attributes, script text and line numbers', () => {
  const elements = parseHtml('<!doctype html>\r\n<head>\r\n<!-- <script src="hidden.js"></script> -->\r\n<script type="importmap">\r\n{"imports":{}}\r\n</script>\r\n<img alt=x src=\'a.jpg\'>');
  const tags = elements.map((e) => `${e.end ? '/' : ''}${e.tag}@${e.line}`);
  assert.deepEqual(tags, ['head@2', 'script@4', '/script@6', 'img@7']);
  assert.equal(elements[1].text, '\n{"imports":{}}\n', 'CRLF becomes LF, as in the browser');
  assert.deepEqual(elements[3].attrs, { alt: 'x', src: 'a.jpg' });
});

test('the HTML reader decodes character references in attributes', () => {
  assert.equal(decodeEntities('a &amp; b &#39;c&#x27; &quot;d&quot; &unknown;'), 'a & b \'c\' "d" &unknown;');
});

test('htmlRefs separates links from files the page loads', () => {
  const refs = htmlRefs(parseHtml('<a href="x/">x</a><link href="s.css"><img srcset="a.jpg 1x, b.jpg 2x">'));
  assert.deepEqual(refs.map((r) => [r.ref, r.loads]), [['x/', false], ['s.css', true], ['a.jpg', true], ['b.jpg', true]]);
});

test('parseCsp splits directives and keeps the first copy of a repeated one', () => {
  const policy = parseCsp("default-src 'self'; script-src 'self' 'sha256-x='; script-src *;");
  assert.deepEqual([...policy], [['default-src', ["'self'"]], ['script-src', ["'self'", "'sha256-x='"]]]);
});

test('readImportMap reads imports and explains bad JSON', () => {
  assert.deepEqual(readImportMap('{"imports":{"three":"./t.js"}}'), { imports: { three: './t.js' } });
  assert.match(readImportMap('{ not json').error, /isn't valid JSON/);
  assert.match(readImportMap('{"scopes":{}}').error, /only use "imports"/);
});

test('cssRefs finds url() and @import, skipping comments', () => {
  const refs = cssRefs('/* url(/skip.png) */\n@import "base.css";\na { b: url(x.png); c: url( "y.png" ); }');
  assert.deepEqual(refs, [{ ref: 'base.css', line: 2 }, { ref: 'x.png', line: 3 }, { ref: 'y.png', line: 3 }]);
});

test('classifyRef sorts references by kind', () => {
  const kinds = ['', '#top', 'a.js', '../a.js', '/a.js', '//cdn.example.com/a.js', 'https://example.com', 'data:,', 'blob:x', 'javascript:go()', 'mailto:a@b.c', 'ftp://x']
    .map(classifyRef);
  assert.deepEqual(kinds, ['empty', 'fragment', 'relative', 'relative', 'root', 'other-site', 'other-site', 'data', 'blob', 'javascript', 'contact', 'other-scheme']);
});

test('resolveRef resolves like a browser and refuses paths outside the project', () => {
  assert.deepEqual(resolveRef('apps/demo/index.html', '../../vendor/three/build/three.module.js'), { path: 'vendor/three/build/three.module.js', folder: false });
  assert.deepEqual(resolveRef('apps/demo/index.html', '../../'), { path: '', folder: true });
  assert.deepEqual(resolveRef('index.html', 'apps/escape-room/?x=1#top'), { path: 'apps/escape-room', folder: true });
  assert.deepEqual(resolveRef('a/b.html', 'my%20file.js'), { path: 'a/my file.js', folder: false });
  assert.equal(resolveRef('index.html', '../outside.js'), null);
});
