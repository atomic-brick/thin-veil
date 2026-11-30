// Runs the space demo's scripted check (index.html?auto) in a headless Edge
// or Chrome with software WebGL, and prints each check. It drives the
// browser through the DevTools protocol, so the page runs in real time with
// real animation frames. Exits with code 1 when a check fails. Not part of
// npm test, because it needs a browser.
//
//   node tests/fixtures/space-demo/headless.mjs
//   node tests/fixtures/space-demo/headless.mjs --screenshot shot.png
//   node tests/fixtures/space-demo/headless.mjs --screenshot shot.png --scene scan
//   node tests/fixtures/space-demo/headless.mjs --page tests/fixtures/watcher-demo/
//
// Set BROWSER to the browser's executable if it isn't found.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../../../scripts/serve.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const candidates = [
  process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/microsoft-edge',
].filter(Boolean);
const browser = candidates.find((path) => existsSync(path));
if (!browser) {
  console.error('No Edge or Chrome found. Set BROWSER to the browser\'s executable and run again.');
  process.exit(1);
}

const option = (name) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? null : process.argv[at + 1] ?? '';
};
const screenshot = option('--screenshot') === null ? null : resolve(option('--screenshot') || 'space-demo.png');
const scene = option('--scene');
/** Another demo page that follows the same ?auto convention, such as tests/fixtures/watcher-demo/. */
const page = (option('--page') || 'tests/fixtures/space-demo/').replace(/^\/+/, '');
const port = Number(process.env.PORT ?? 8093);
const debugPort = port + 1;
const url = `http://localhost:${port}/${page}?auto${scene ? `&scene=${encodeURIComponent(scene)}` : ''}`;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** A minimal DevTools protocol client over the page's WebSocket. */
async function connect(socketUrl) {
  const socket = new WebSocket(socketUrl);
  await new Promise((done, fail) => {
    socket.addEventListener('open', done, { once: true });
    socket.addEventListener('error', () => fail(new Error(`Couldn't connect to ${socketUrl}`)), { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const listeners = [];
  socket.addEventListener('message', (message) => {
    const data = JSON.parse(String(message.data));
    if (data.id && pending.has(data.id)) {
      pending.get(data.id)(data);
      pending.delete(data.id);
    } else if (data.method) {
      for (const listener of listeners) listener(data);
    }
  });
  return {
    send(method, params = {}) {
      const id = nextId++;
      socket.send(JSON.stringify({ id, method, params }));
      return new Promise((done) => pending.set(id, done));
    },
    on(listener) {
      listeners.push(listener);
    },
    close: () => socket.close(),
  };
}

const servers = await startServer({ root, port, log: false });
const profile = mkdtempSync(join(tmpdir(), 'space-demo-'));
const child = spawn(browser, [
  '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', `--user-data-dir=${profile}`,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=420,860', `--remote-debugging-port=${debugPort}`, 'about:blank',
], { stdio: 'ignore' });

let failed = true;
try {
  let page = null;
  for (let tries = 0; tries < 100 && !page; tries++) {
    await sleep(200);
    try {
      const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
      page = list.find((target) => target.type === 'page');
    } catch {
      // The browser isn't listening yet.
    }
  }
  if (!page) throw new Error(`${browser} didn't open a page to drive.`);
  const client = await connect(page.webSocketDebuggerUrl);
  const problems = [];
  client.on(({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === 'Runtime.consoleAPICalled' && (params.type === 'error' || params.type === 'warning')) {
      problems.push(`console.${params.type}: ${params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ')}`);
    }
  });
  await client.send('Runtime.enable');
  await client.send('Page.navigate', { url });
  const evaluate = async (expression) => (await client.send('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;
  let title = '';
  for (let waited = 0; waited < 120_000 && title !== 'PASS' && title !== 'FAIL'; waited += 250) {
    await sleep(250);
    title = await evaluate('document.title');
  }
  if (title !== 'PASS' && title !== 'FAIL') throw new Error(`The demo didn't finish in 2 minutes.\n${problems.join('\n')}`);
  const result = JSON.parse(await evaluate('document.querySelector("#result").textContent'));
  for (const check of result.checks) {
    console.log(`${check.pass ? 'PASS' : 'FAIL'}  ${check.name}${check.pass || check.details === undefined ? '' : `\n      ${JSON.stringify(check.details)}`}`);
  }
  console.log(`\nEvents:\n  ${result.events.join('\n  ')}`);
  if (problems.length > 0) console.log(`\nConsole errors and warnings:\n  ${problems.join('\n  ')}`);
  if (screenshot) {
    const shot = await client.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(screenshot, Buffer.from(shot.result.data, 'base64'));
    console.log(`\nScreenshot: ${screenshot}`);
  }
  failed = !result.ok;
  console.log(`\n${result.ok ? 'All' : 'Not all'} ${result.checks.length} checks passed, in ${browser.split(/[\\/]/).pop()}.`);
  await client.send('Browser.close').catch(() => {});
  client.close();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
} finally {
  const exited = new Promise((done) => child.once('exit', done));
  child.kill();
  await Promise.race([exited, sleep(5000)]);
  for (const server of servers) server.close();
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch {
    console.log(`\nCouldn't remove the browser's temporary profile at ${profile}. It's safe to delete.`);
  }
}
process.exitCode = failed ? 1 : 0;
