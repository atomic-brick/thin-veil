// Runs the space demo's scripted check (index.html?auto) in a headless Edge
// or Chrome with software WebGL, and prints each check. Exits with code 1
// when a check fails. Not part of npm test, because it needs a browser.
//
//   node tests/fixtures/space-demo/headless.mjs
//   node tests/fixtures/space-demo/headless.mjs --screenshot shot.png
//   node tests/fixtures/space-demo/headless.mjs --screenshot shot.png --scene scan
//
// Set BROWSER to the browser's executable if it isn't found.

import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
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
const port = Number(process.env.PORT ?? 8093);
const servers = await startServer({ root, port, log: false });
const profile = mkdtempSync(join(tmpdir(), 'space-demo-'));
const url = `http://localhost:${port}/tests/fixtures/space-demo/?auto${scene ? `&scene=${encodeURIComponent(scene)}` : ''}`;
const common = [
  '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', `--user-data-dir=${profile}`,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=420,860', '--virtual-time-budget=60000',
];

const run = (args) => new Promise((done) => {
  execFile(browser, [...common, ...args], { timeout: 180_000, maxBuffer: 50 * 1024 * 1024, windowsHide: true }, (error, stdout, stderr) => done({ error, stdout, stderr }));
});

const unescape = (text) => text.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

let failed = false;
try {
  const { error, stdout, stderr } = await run(['--dump-dom', url]);
  const match = /<pre id="result" class="result">([\s\S]*?)<\/pre>/.exec(stdout);
  if (!match || match[1].trim() === '') {
    failed = true;
    console.error(`The demo didn't write a result. ${error ? `${error.message}\n` : ''}${stderr.slice(-2000)}`);
  } else {
    const result = JSON.parse(unescape(match[1]));
    for (const check of result.checks) {
      console.log(`${check.pass ? 'PASS' : 'FAIL'}  ${check.name}${check.pass || check.details === undefined ? '' : `\n      ${JSON.stringify(check.details)}`}`);
    }
    console.log(`\nEvents:\n  ${result.events.join('\n  ')}`);
    failed = !result.ok;
    console.log(`\n${result.ok ? 'All' : 'Not all'} ${result.checks.length} checks passed, in ${browser.split(/[\\/]/).pop()}.`);
  }
  if (screenshot) {
    await run([`--screenshot=${screenshot}`, url]);
    console.log(`Screenshot: ${screenshot}`);
  }
} finally {
  for (const server of servers) server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
}
process.exitCode = failed ? 1 : 0;
