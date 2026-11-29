// Tests for the CSP and import map hash check.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCsp, checkPageCsp, scriptHash } from '../scripts/checks/csp.mjs';
import { fixture, messagesFor } from './check-helpers.mjs';

test('scriptHash matches an independently computed hash, with LF or CRLF', () => {
  // sha256 of "\n{}\n", base64, computed separately with node:crypto.
  const expected = "'sha256-mStsuk6tXQZUQnBANrxib2jrZTl4uAW3mHJbbb97898='";
  assert.equal(scriptHash('\n{}\n'), expected);
  assert.equal(scriptHash('\r\n{}\r\n'), expected);
});

test('the good fixture passes', () => {
  const { problems, summary } = checkCsp(fixture('good'));
  assert.deepEqual(problems, []);
  assert.equal(summary, '2 pages');
});

test('a page without a CSP fails', () => {
  const { problems } = checkCsp(fixture('bad'));
  assert.match(messagesFor(problems, 'csp-missing.html').join(), /has no Content-Security-Policy/);
});

test('an edited import map with an old hash fails, and the message gives the new hash', () => {
  const messages = messagesFor(checkCsp(fixture('bad')).problems, 'csp-wrong-hash.html');
  assert.equal(messages.length, 2);
  assert.match(messages[0], /hash isn't in the CSP.*'sha256-[A-Za-z0-9+/]+=*'/);
  assert.match(messages[1], /matches no import map/);
});

test('a hash with no import map fails', () => {
  assert.match(messagesFor(checkCsp(fixture('bad')).problems, 'csp-stale-hash.html').join(), /matches no import map/);
});

test('other sites, unsafe-inline and data: fail', () => {
  const messages = messagesFor(checkCsp(fixture('bad')).problems, 'csp-other-site.html');
  assert.equal(messages.length, 3);
  assert.match(messages[0], /https:\/\/cdn\.example\.com in script-src/);
  assert.match(messages[1], /'unsafe-inline' in script-src/);
  assert.match(messages[2], /data: in img-src/);
});

test('a CSP after a stylesheet fails', () => {
  assert.match(messagesFor(checkCsp(fixture('bad')).problems, 'csp-late.html').join(), /comes after a <link> on line 5/);
});

test('a CSP outside <head> or without default-src fails', () => {
  const outside = checkPageCsp('p.html', '<html><head></head><body><meta http-equiv="Content-Security-Policy" content="default-src \'self\'"></body></html>');
  assert.match(outside.map((p) => p.message).join(), /must be inside <head>/);
  const noDefault = checkPageCsp('p.html', '<head><meta http-equiv="Content-Security-Policy" content="img-src \'self\'"></head>');
  assert.match(noDefault.map((p) => p.message).join(), /must start with default-src 'self'/);
});
