// Tests for the local server: content types, folders, exact case, and the
// safety rules (localhost only, nothing outside the repo, never .git).
// The files are created in a temporary folder, because Git can't commit a
// folder named .git as a fixture.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { startServer, contentType } from '../scripts/serve.mjs';

let base;
let servers;
let port;

before(async () => {
  base = mkdtempSync(join(tmpdir(), 'thin-veil-serve-'));
  const root = join(base, 'repo');
  const files = {
    'index.html': '<!doctype html><title>home</title>',
    'apps/demo/index.html': '<!doctype html><title>demo</title>',
    'apps/demo/model.glb': 'glb',
    'vendor/x.wasm': 'wasm',
    'vendor/x.task': 'task',
    'vendor/x.mjs': 'export {};',
    'empty/readme.txt': 'no index here',
    '.git/config': '[core]',
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  writeFileSync(join(base, 'secret.txt'), 'outside the repo');
  servers = await startServer({ root, port: 0, hosts: ['127.0.0.1'], log: false });
  port = servers[0].address().port;
});

after(() => {
  for (const server of servers ?? []) server.close();
  rmSync(base, { recursive: true, force: true });
});

/** Sends a raw request path, so nothing normalizes it on the way. */
function get(path, method = 'GET') {
  return new Promise((done, fail) => {
    const req = request({ host: '127.0.0.1', port, path, method }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => done({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', fail);
    req.end();
  });
}

test('it listens on 127.0.0.1 only', () => {
  assert.equal(servers[0].address().address, '127.0.0.1');
});

test('it serves files with the right content types', async () => {
  const cases = [
    ['/vendor/x.wasm', 'application/wasm'],
    ['/apps/demo/model.glb', 'model/gltf-binary'],
    ['/vendor/x.mjs', 'text/javascript; charset=utf-8'],
    ['/vendor/x.task', 'application/octet-stream'],
    ['/index.html', 'text/html; charset=utf-8'],
  ];
  for (const [path, type] of cases) {
    const res = await get(path);
    assert.equal(res.status, 200, path);
    assert.equal(res.headers['content-type'], type, path);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
  }
  assert.equal(contentType('a.MP3'), 'audio/mpeg');
  assert.equal(contentType('alarm.wav'), 'audio/wav');
  assert.equal(contentType('alarm.OGG'), 'audio/ogg');
});

test('a folder serves its index.html, and a folder without a slash redirects', async () => {
  assert.match((await get('/')).body, /home/);
  assert.match((await get('/apps/demo/')).body, /demo/);
  const redirect = await get('/apps/demo?x=1');
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.location, '/apps/demo/?x=1');
  assert.equal((await get('/empty/')).status, 404, 'no folder listings');
});

test('names are case-sensitive, like GitHub Pages', async () => {
  assert.equal((await get('/Index.html')).status, 404);
  assert.equal((await get('/apps/Demo/')).status, 404);
});

test('it never serves .git', async () => {
  assert.equal((await get('/.git/config')).status, 404);
  assert.equal((await get('/.GIT/config')).status, 404);
  assert.equal((await get('/%2egit/config')).status, 404);
});

test('it refuses paths that step outside the repo', async () => {
  for (const path of ['/../secret.txt', '/..%2Fsecret.txt', '/..%5Csecret.txt', '/apps/..%2F..%2Fsecret.txt', '/C:%5CWindows%5Cwin.ini']) {
    const res = await get(path);
    assert.ok(res.status === 400 || res.status === 404, `${path} gave ${res.status}`);
    assert.doesNotMatch(res.body, /outside the repo/, path);
  }
});

test('only GET and HEAD are allowed', async () => {
  const head = await get('/index.html', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  const post = await get('/index.html', 'POST');
  assert.equal(post.status, 405);
  assert.equal(post.headers.allow, 'GET, HEAD');
});
