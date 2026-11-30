// Runs the SDK demo in a headless Edge or Chrome with software WebGL, and
// plays it through like a player would, with real mouse clicks, drags,
// long presses and keys sent over the DevTools protocol: Start, Calibrate,
// the scenario menu, a clue, picking up the key, a wrong box, the chest, the
// end screen with its report, then the second scenario, walking and the
// arrow keys. Prints each check, and exits with code 1 when one fails. Not
// part of npm test, because it needs a browser.
//
//   node tests/fixtures/sdk-demo/headless.mjs
//   node tests/fixtures/sdk-demo/headless.mjs --screenshot shot.png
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
const screenshot = option('--screenshot') === null ? null : resolve(option('--screenshot') || 'sdk-demo.png');
const port = Number(process.env.PORT ?? 8095);
const debugPort = port + 1;
const url = `http://localhost:${port}/tests/fixtures/sdk-demo/`;
const WIDTH = 420;
const HEIGHT = 860;
const DEG = Math.PI / 180;
/** orientation's drag: radians per CSS pixel, and the 8 px before a drag starts. */
const RADIANS_PER_PX = 0.005;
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
const profile = mkdtempSync(join(tmpdir(), 'sdk-demo-'));
const child = spawn(browser, [
  '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', `--user-data-dir=${profile}`,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--window-size=${WIDTH},${HEIGHT}`, `--remote-debugging-port=${debugPort}`, 'about:blank',
], { stdio: 'ignore' });

const checks = [];
const check = (name, pass, details) => {
  checks.push({ name, pass: Boolean(pass), details });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass || details === undefined ? '' : `\n      ${JSON.stringify(details)}`}`);
};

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
  const errors = [];
  const warnings = [];
  client.on(({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
    if (method === 'Runtime.consoleAPICalled' && (params.type === 'error' || params.type === 'warning')) {
      (params.type === 'error' ? errors : warnings).push(params.args.map((arg) => arg.value ?? arg.description ?? '').join(' '));
    }
  });
  await client.send('Runtime.enable');
  await client.send('Page.navigate', { url });

  const evaluate = async (expression) => {
    const reply = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (reply.result?.exceptionDetails) throw new Error(`${expression}: ${reply.result.exceptionDetails.exception?.description ?? reply.result.exceptionDetails.text}`);
    return reply.result?.result?.value;
  };
  /** Waits until the expression is truthy, and returns its value, or null after `ms`. */
  const waitFor = async (expression, ms = 10_000) => {
    for (let waited = 0; waited <= ms; waited += 100) {
      const value = await evaluate(expression);
      if (value) return value;
      await sleep(100);
    }
    return null;
  };
  const mouse = (type, x, y, extra = {}) => client.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
  /** What the page did with the pointer: the last events, to read when a check fails. */
  const pointerLog = () => evaluate('window.ptr ? window.ptr.slice(-60).map((p) => p.join(" ")) : []');
  const countOf = (name) => evaluate(`window.thinVeilDemo.seen.filter((e) => e.name === ${JSON.stringify(name)}).length`);
  /** A real click on the open screen's button with this text. */
  const clickButton = async (text) => {
    const box = await waitFor(`(() => {
      const found = [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)});
      if (!found) return null;
      const r = found.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!box) {
      const open = await evaluate('[...document.querySelectorAll("dialog[open]")].map((d) => d.innerText).join(" | ")');
      throw new Error(`No "${text}" button on the open screen. Open screens: ${open || 'none'}.\nConsole errors:\n  ${errors.join('\n  ')}`);
    }
    await mouse('mousePressed', box.x, box.y);
    await mouse('mouseReleased', box.x, box.y);
  };
  const center = { x: WIDTH / 2, y: HEIGHT / 2 };
  // Software WebGL draws slowly, and pointer events wait for the next frame,
  // so a tap is pressed and released at once, or it could outlast the hold time.
  const tap = async () => {
    await mouse('mousePressed', center.x, center.y);
    await mouse('mouseReleased', center.x, center.y);
  };
  // A hold lasts until the page says it saw the hold, however slow the page is.
  const hold = async () => {
    const before = await countOf('hand:held');
    await mouse('mousePressed', center.x, center.y);
    await waitFor(`window.thinVeilDemo.seen.filter((e) => e.name === "hand:held").length > ${before}`, 8000);
    await sleep(100);
    await mouse('mouseReleased', center.x, center.y);
    await sleep(100);
  };
  /** Drags sideways to turn the view: right turns left. Long turns take several strokes, each starting with the 8 px threshold. */
  const turn = async (radians) => {
    let pixels = radians / RADIANS_PER_PX;
    while (Math.abs(pixels) > 0.01) {
      const stroke = Math.sign(pixels) * Math.min(Math.abs(pixels), 280);
      const start = stroke > 0 ? 60 : WIDTH - 60;
      const y = HEIGHT / 2 + 100;
      await mouse('mousePressed', start, y);
      let x = start + Math.sign(stroke) * 10;
      await mouse('mouseMoved', x, y, { buttons: 1 });
      const steps = 10;
      for (let k = 1; k <= steps; k++) {
        x = start + Math.sign(stroke) * 10 + (stroke * k) / steps;
        await mouse('mouseMoved', x, y, { buttons: 1 });
        await sleep(16);
      }
      await mouse('mouseReleased', x, y);
      pixels -= stroke;
      await sleep(50);
    }
    await sleep(150);
  };
  const key = async (code, keyName, keyCode, ms) => {
    await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key: keyName, windowsVirtualKeyCode: keyCode });
    await sleep(ms);
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName, windowsVirtualKeyCode: keyCode });
  };
  const seen = (name) => evaluate(`window.thinVeilDemo.seen.filter((e) => e.name === ${JSON.stringify(name)}).map((e) => e.detail)`);
  const heading = () => evaluate('window.thinVeilDemo.app.orientation.getHeading()');
  const target = () => evaluate('window.thinVeilDemo.app.space.getTarget()');

  // The start screen.
  const ready = await waitFor('window.thinVeilDemo && document.querySelector("dialog[open]") && document.querySelector("dialog[open]").innerText', 20_000);
  check('the start screen shows the title, the content notice and the privacy message', ready
    && ready.includes('SDK demo') && ready.includes('A test page made of shapes') && ready.includes('Your camera is processed on your device'), ready);
  check('the start screen offers calm mode, because scene.calmMode is true', await evaluate('[...document.querySelectorAll("dialog[open] label")].some((l) => /Calm mode/.test(l.textContent))'));
  check('support.js found WebGL2, import maps and modules', await evaluate('window.ThinVeilSupport.ok === true'));
  // Note when an end screen opens, on the page's clock, to time the wait before it.
  await evaluate(`(() => {
    window.endShownAt = null;
    new MutationObserver(() => {
      if (window.endShownAt === null && document.querySelector('dialog.tv-ui-end[open]')) window.endShownAt = performance.now();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    return true;
  })()`);
  // Log every pointer event the page gets, for reading when a check fails.
  await evaluate(`(() => {
    window.ptr = [];
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture']) {
      window.addEventListener(type, (e) => window.ptr.push([type, e.pointerId, Math.round(e.clientX), Math.round(e.clientY), Math.round(e.timeStamp), e.target.className || e.target.tagName]), true);
    }
    return true;
  })()`);
  // Captions and hints fade after a few seconds, which a slow page can outlast, so record each one as it shows.
  await evaluate(`(() => {
    window.shown = { caption: [], hint: [] };
    for (const kind of ['caption', 'hint']) {
      const node = document.querySelector('.tv-ui-' + kind);
      new MutationObserver(() => { if (node.textContent) window.shown[kind].push(node.textContent); })
        .observe(node, { childList: true, characterData: true, subtree: true });
    }
    return true;
  })()`);
  const shown = (kind) => evaluate(`window.shown.${kind}`);

  // The timer is optional: its toggle is on the start screen, off to start with.
  const toggle = (text) => evaluate(`(() => {
    const label = [...document.querySelectorAll('dialog[open] label')].find((l) => l.textContent.trim() === ${JSON.stringify(text)});
    if (!label) return null;
    const r = label.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, checked: label.querySelector('input').checked };
  })()`);
  const pressure = await toggle('Pressure mode');
  const idle = await evaluate('window.thinVeilDemo.app.addons.timer.getRemaining()');
  check('the start screen has the Pressure mode toggle, off to start with, and the timer isn\'t counting', pressure && pressure.checked === false && idle === null, { pressure, idle });
  const handToggle = await toggle('Hand mode (uses the camera)');
  const cameraOn = await evaluate('window.thinVeilDemo.app.hand.camera.isOn()');
  check('the start screen has the Hand mode toggle, off to start with, and the camera is off', handToggle && handToggle.checked === false && cameraOn === false, { handToggle, cameraOn });
  await mouse('mousePressed', pressure.x, pressure.y);
  await mouse('mouseReleased', pressure.x, pressure.y);
  const saved = await waitFor('window.thinVeilDemo.app.settings.timer === true && Object.keys(localStorage).filter((k) => k.startsWith("thin-veil:settings"))', 5000);
  const savedTimer = Array.isArray(saved) ? await evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(saved[0])})).timer`) : null;
  check('turning it on is saved, under a key with this app\'s folder in it, and no other key', Array.isArray(saved) && saved.join() === 'thin-veil:settings:tests/fixtures/sdk-demo' && savedTimer === true, { saved, savedTimer });
  await clickButton('Start');
  const calibrating = await waitFor('document.querySelector("dialog[open]")?.innerText.includes("Calibrate") && document.querySelector("dialog[open]").innerText');
  check('Start leads to the calibration prompt', calibrating, calibrating);
  await clickButton('Calibrate');
  check('Calibrate emits calibration:completed', await waitFor('window.thinVeilDemo.seen.some((e) => e.name === "calibration:completed")'));
  const menu = await waitFor('document.querySelector("dialog[open]")?.innerText.includes("Hall") && document.querySelector("dialog[open]").innerText');
  check('with two scenes, the scenario menu shows after calibrating', menu && menu.includes('Study'), menu);
  check('the timer addon started, and its countdown runs after calibrating', (await evaluate('window.thinVeilDemo.app.addons.timer.getRemaining()')) > 590);

  await clickButton('Study');
  check('picking Study loads it', await waitFor('window.thinVeilDemo.seen.some((e) => e.name === "scene:loaded" && e.detail.id === "study")', 30_000));
  check('the loading indicator hides once the scene is in', await waitFor('!document.querySelector(".tv-ui-loading") || document.querySelector(".tv-ui-loading").hidden || !document.querySelector(".tv-ui-loading").isConnected || getComputedStyle(document.querySelector(".tv-ui-loading")).opacity === "0"', 5000));
  check('the autoplay sound shows its caption', await waitFor('window.shown.caption.includes("A quiet hum")', 5000),
    { played: await seen('sound:played'), captions: await shown('caption') });
  const movementState = await evaluate('(() => { const p = window.thinVeilDemo.app.movement.getPosition(); return p; })()');
  check('movement exists, because scene.walking is true, and starts at the centre', movementState && movementState.x === 0 && movementState.z === 0, movementState);
  await sleep(500);

  // A tap on the note, straight ahead.
  check('the note is targeted straight ahead', (await waitFor('window.thinVeilDemo.app.space.getTarget() === "note"', 5000)), await target());
  await tap();
  const clues = await waitFor('window.thinVeilDemo.seen.filter((e) => e.name === "hint:shown" && e.detail.kind === "clue").length', 3000);
  const taps = (await seen('hand:tapped')).length;
  check('a click on the note is a tap, and shows its clue', taps === 1 && clues === 1 && (await shown('hint')).includes('The key is on your left.'),
    { taps, hints: await seen('hint:shown'), toasts: await shown('hint'), names: await evaluate('window.thinVeilDemo.seen.map((e) => e.name)') });

  // Turn 45° left to the key, and hold to pick it up.
  await turn(45 * DEG);
  const h1 = await heading();
  check('dragging right by 157 px turns the view 45° left', Math.abs(h1 - 45 * DEG) < 1 * DEG, h1 / DEG);
  check('the key is targeted', (await target()) === 'key', await target());
  await hold();
  check('a long press holds, and picks up the key', await waitFor('window.thinVeilDemo.app.space.getHeld() === "key"', 3000), await seen('object:picked'));
  check('a drag doesn\'t count as a tap', (await seen('hand:tapped')).length === 1, await evaluate('window.thinVeilDemo.seen.map((e) => e.name)'));

  // Turn to the box on the right, which takes something else: a mistake, with its hint shown once.
  await turn(-135 * DEG);
  check('the box is targeted', (await target()) === 'box', {
    target: await target(), heading: (await heading()) / DEG, held: await evaluate('window.thinVeilDemo.app.space.getHeld()'),
    rotation: await evaluate('window.thinVeilDemo.app.orientation.getRotation()'), position: await evaluate('window.thinVeilDemo.app.movement.getPosition()'),
  });
  await hold();
  const rejected = await waitFor('window.thinVeilDemo.seen.some((e) => e.name === "object:rejected")', 3000);
  const rejectionHints = (await seen('hint:shown')).filter((detail) => detail.text === 'This box takes a coin, not a key.');
  check('offering the key to the box is rejected', rejected, await seen('object:rejected'));
  await sleep(300);
  const rejectionToasts = (await shown('hint')).filter((text) => text === 'This box takes a coin, not a key.');
  check('the rejection\'s hint shows, once', rejectionHints.length === 1 && rejectionToasts.length === 1, { rejectionHints, toasts: await shown('hint') });

  // Turn to the chest, and hold: it takes the key, main.js opens the door, and the door ends the game.
  await turn(45 * DEG);
  check('the chest is targeted', (await target()) === 'chest', { target: await target(), heading: (await heading()) / DEG });
  await hold();
  check('the chest takes the key', await waitFor('window.thinVeilDemo.seen.some((e) => e.name === "object:accepted" && e.detail.id === "chest")', 3000));
  check('a rule added with on() before startApp() opens the door', await waitFor('window.thinVeilDemo.seen.some((e) => e.name === "object:opened" && e.detail.id === "door")', 3000));
  check('a rule from startApp({ rules }) ends the game with a win', await waitFor('window.thinVeilDemo.seen.some((e) => e.name === "game:ended" && e.detail.result === "win")', 3000));

  // The study's ending waits 3 seconds, with input blocked.
  const blocked = await waitFor('document.querySelector(".tv-ui-block") !== null', 2000);
  const early = await evaluate('document.querySelector("dialog.tv-ui-end") === null');
  check('after game:ended, input is blocked and the end screen waits', blocked && early, { blocked, early });
  const headingBefore = await heading();
  await turn(30 * DEG);
  await key('ArrowLeft', 'ArrowLeft', 37, 300);
  await sleep(100);
  const headingAfter = await heading();
  check('while it waits, dragging and the arrow keys do nothing', Math.abs(headingAfter - headingBefore) < 0.5 * DEG, { before: headingBefore / DEG, after: headingAfter / DEG });
  const end = await waitFor('document.querySelector("dialog.tv-ui-end[open]")?.innerText', 20_000);
  check('the end screen shows the study\'s own words, the session report and Back to scenarios',
    end && end.includes('You got out') && end.includes('The door swings open.') && end.includes('Back to scenarios') && end.includes('Clues') && !end.includes('Well done'), end);
  const times = await evaluate('({ loaded: window.thinVeilDemo.seen.find((e) => e.name === "scene:loaded").at, ended: window.thinVeilDemo.seen.find((e) => e.name === "game:ended").at, shown: window.endShownAt })');
  check('the end screen waited the 3 seconds', times.shown - times.ended >= 2900, times);
  check('the input block is gone once the end screen shows', await evaluate('document.querySelector(".tv-ui-block") === null'));
  const report = await evaluate('window.thinVeilDemo.app.report.getReport()');
  const study = report?.scenes?.[0];
  check('the report timed the study up to game:ended, not up to the end screen', study && Math.abs(study.seconds - (times.ended - times.loaded) / 1000) < 0.3, { study, times });
  check('the report counts the mistake once, the clue as a clue, and no other hints', study && study.mistakes === 1 && study.clues === 1 && study.hints === 0, { study, timeline: report?.timeline });
  check('the report has the study won, with three steps done', study && study.id === 'study' && study.result === 'win' && study.stepsDone === 3, study);

  // The second scenario, walking and the arrow keys.
  await clickButton('Back to scenarios');
  await clickButton('Hall');
  check('picking Hall loads it', await waitFor('window.thinVeilDemo.seen.some((e) => e.name === "scene:loaded" && e.detail.id === "hall")', 30_000));
  await sleep(300);
  const start = await evaluate('window.thinVeilDemo.app.movement.getPosition()');
  check('a new scene puts the player back at the centre', start && Math.abs(start.x) < 1e-9 && Math.abs(start.z) < 1e-9, start);
  const bounds = await evaluate('window.thinVeilDemo.app.space.getBounds()');
  check('the hall\'s walking area is the one movement walks in', bounds && bounds.minZ === -4 && bounds.maxZ === 4, bounds);
  const before = await heading();
  await key('KeyW', 'w', 87, 800);
  await sleep(200);
  const walked = await evaluate('window.thinVeilDemo.app.movement.getPosition()');
  const keySteps = (await seen('steps:taken')).filter((detail) => detail.source === 'keys');
  check('W walks the way the player faces, and counts steps from the keys', walked && Math.hypot(walked.x, walked.z) > 0.5 && keySteps.length > 0, { walked, keySteps });
  await key('ArrowLeft', 'ArrowLeft', 37, 400);
  await sleep(100);
  const after = await heading();
  check('the Left arrow turns the view left', after - before > 20 * DEG, { before: before / DEG, after: after / DEG });
  const walkButton = await evaluate('(() => { const b = document.querySelector(".tv-walk-button"); return b && !b.hidden && b.textContent; })()');
  check('without motion sensors, the hold-to-walk button shows', walkButton === 'Hold to walk', walkButton);
  const final = await evaluate('window.thinVeilDemo.app.report.getReport()');
  check('the report has both scenes', final?.scenes?.map((s) => s.id).join() === 'study,hall', final?.scenes);

  // The hall's endings replace the study's: its own title, and no pause. The text still comes from the app's.
  await evaluate('window.endShownAt = null; window.thinVeilDemo.app.helpers.endGame("win"); true');
  const hallEnd = await waitFor('document.querySelector("dialog.tv-ui-end[open]")?.innerText', 20_000);
  check('the hall\'s endings replace the study\'s title, and the app\'s text fills the rest', hallEnd && hallEnd.includes('Hall cleared') && hallEnd.includes('The door swings open.') && !hallEnd.includes('You got out'), hallEnd);
  check('with no delay, there was no input block', await evaluate('document.querySelector(".tv-ui-block") === null'));

  // Time runs out in the hall, with the watcher on: the end screen waits for her reveal. The page's own
  // timer is far from timing out, so this sends the same game:ended { result: 'timeout' } the timer sends.
  const loadedBefore = await countOf('scene:loaded');
  await clickButton('Back to scenarios');
  await clickButton('Hall');
  check('picking the hall again loads it', await waitFor(`window.thinVeilDemo.seen.filter((e) => e.name === "scene:loaded").length > ${loadedBefore}`, 30_000));
  const watcherStart = await evaluate('window.thinVeilDemo.app.addons.watcher.getPose()');
  await evaluate('window.endShownAt = null; window.thinVeilDemo.app.events.emit("game:ended", { result: "timeout" }); true');
  const holding = await waitFor('document.querySelector(".tv-ui-block") !== null', 2000);
  const notYet = await evaluate('document.querySelector("dialog.tv-ui-end") === null');
  check('on a timeout with the watcher on, input is blocked and the end screen waits for her', holding && notYet, { holding, notYet });
  const timeoutEnd = await waitFor('document.querySelector("dialog.tv-ui-end[open]")?.innerText', 30_000);
  const arrival = await evaluate('({ ended: window.thinVeilDemo.seen.filter((e) => e.name === "game:ended").at(-1).at, approached: window.thinVeilDemo.seen.filter((e) => e.name === "watcher:approached").at(-1)?.at ?? null, shown: window.endShownAt })');
  const pose = await evaluate('window.thinVeilDemo.app.addons.watcher.getPose()');
  check('the end screen shows the timeout words, after her reveal or after its fallback', timeoutEnd && timeoutEnd.includes('Out of time') && timeoutEnd.includes('The lights go out.'), timeoutEnd);
  check('it waited for the watcher: not before the approach could end, and not before her arrival unless the fallback came first',
    arrival.shown - arrival.ended >= 1900 && (arrival.approached === null ? arrival.shown - arrival.ended >= 2900 : arrival.shown >= arrival.approached - 50), arrival);
  check('the watcher left her corner for the player', Math.hypot(pose.position[0] - watcherStart.position[0], pose.position[2] - watcherStart.position[2]) > 0.3, { watcherStart, pose });
  check('the input block is gone after the wait', await evaluate('document.querySelector(".tv-ui-block") === null'));

  // A notice that isn't a hint shows in the hint's place, and the report doesn't count it.
  const hintsBefore = (await evaluate('window.thinVeilDemo.app.report.getReport().totals.hints')) ?? 0;
  const hintEvents = await countOf('hint:shown');
  await evaluate('window.thinVeilDemo.app.ui.showMessage("Hand input: camera access was blocked."); true');
  await sleep(300);
  check('showMessage() shows the text in the hint\'s place', (await shown('hint')).includes('Hand input: camera access was blocked.'), await shown('hint'));
  check('showMessage() emits no hint:shown, so the report counts no hint',
    (await countOf('hint:shown')) === hintEvents && ((await evaluate('window.thinVeilDemo.app.report.getReport().totals.hints')) ?? 0) === hintsBefore, { hintEvents });

  check('no errors in the console', errors.length === 0, errors);
  const log = await evaluate('window.thinVeilDemo.seen.map((e) => e.name + " " + JSON.stringify(e.detail))');
  console.log(`\nEvents:\n  ${log.join('\n  ')}`);
  if (warnings.length > 0) console.log(`\nConsole warnings:\n  ${warnings.join('\n  ')}`);
  if (screenshot) {
    const shot = await client.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(screenshot, Buffer.from(shot.result.data, 'base64'));
    console.log(`\nScreenshot: ${screenshot}`);
  }
  failed = checks.some((item) => !item.pass);
  if (failed) console.log(`\nPointer events the page saw (type, id, x, y, ms, target):\n  ${(await pointerLog()).join('\n  ')}`);
  console.log(`\n${failed ? 'Not all' : 'All'} ${checks.length} checks passed, in ${browser.split(/[\\/]/).pop()}.`);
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
