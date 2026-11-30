# events-ui: integration notes

What the events, ui and timer components need from the files this window didn't touch (`sdk/index.js`, other components, steering and docs), and what they assume.

## Wiring in `sdk/index.js`

```js
import { createEvents, createRules, createSessionReport } from './events/index.js';
import { createUi, loadSettings } from './ui/index.js';

const events = createEvents();
const settings = loadSettings();               // pass this same object to every component as options.settings
const report = createSessionReport({ events });
const ui = createUi({
  events, settings, report,
  title: scene.title,
  contentNotice: scene.contentNotice,          // spooky apps only
  offerCalm: scene.calm === true,              // or however the scene format says calm mode is offered
  scenarios: [{ id: 'kitchen-fire', title: 'Kitchen fire' }],   // Fire Drill; leave out for one-scene apps
  onStart: (settings) => { /* inside the Start tap: request motion permission and unlock audio */ },
  calibrate: () => calibration.calibrate(),    // inside the Calibrate and Recalibrate taps
  onScenario: (id) => { /* load that scene; space emits scene:loaded { id } */ },
});
const rules = createRules({ events, actions: { show, hide, open, setText, endGame } });   // from space
await report.start();
await ui.start();
await ui.askCalibration();
```

- `endGame(result)` in `actions` must lead to `game:ended { result }` on the bus. The rule helpers already ignore a second `endGame` in the same scene.
- Apps get `rules.on`, `rules.open` and the other actions through `sdk/index.js`, so `main.js` can write `on('object:accepted', 'lock', () => open('door'))`.
- Addons: `const timer = await (await import('./addons/timer/index.js')).start(sdk, scene.addons.timer)`, where `sdk` has at least `events` and `settings`, and `scene.addons.timer` is `{ seconds }`. It throws a clear error if `seconds` isn't a positive number, so the scenes check could validate the same rule.
- Errors: call `ui.showError(message)` for an invalid scene or a failed start. It works before `ui.start()`.

## What other components send or call

| From | What | Used by |
|---|---|---|
| space | `object:picked`, `object:accepted`, `object:opened`, `object:turned` with `detail.id`; `object:accepted` also with `detail.item` | rules (filter by id), report (steps done, timeline) |
| space | `object:rejected { id, hint, item? }` | report (mistakes), ui (shows `hint` in the hint toast) |
| space | `scene:loaded { id }` | report (a new scene), rules, timer (a new full countdown after an end) |
| space | `ui.showCaption(caption)` whenever a sound plays, even with sound off | ui |
| space | reads `settings.sound` and listens for `ui:setting-changed { name: 'sound' }` to mute | ui emits it |
| steps | `steps:taken { count, source }`: `count` is the running total, `source` is `'sensor'`, `'button'` or `'keys'` | report (walking steps by source) |
| steps, orientation | read `settings.seated` and `settings.reduceMotion` each time, or listen for `ui:setting-changed` | ui changes the object in place |
| calibration | `calibration:completed` on every device, including desktops and seated play without sensors | ui (closes the prompt), timer (starts the countdown) |
| hand | `ui.askPermission('camera', request)`; `request()` must return or resolve to `true` or `'granted'` | ui |
| hand | `ui.showLoading('Loading hand tracking', fraction)` and `ui.hideLoading()` | ui |
| anyone | hints through `ui.showHint(text)` or `object:rejected { hint }`, never by emitting `hint:shown` directly | ui emits `hint:shown { text }`, which the report counts |

## Additions to the shared contract, to confirm

- `createEvents({ onError })`: optional. By default, a listener's error is rethrown in a microtask, so it reaches the console and `window`'s `error` event without stopping other listeners.
- `hint:shown` carries `{ text }`.
- The settings object has a fifth field, `sound` (default `true`). `ui:setting-changed` can carry `name: 'sound'`.
- Event names must match `area:past-tense-verb` in lowercase. `on`, `off` and `emit` throw otherwise. Every name in the contract passes, and `tests/events-bus.test.mjs` checks them.
- The UI's end screen waits one microtask after `game:ended`, so the report records the result first, whatever order the listeners were added in.

## Helpers that may move to `sdk/shared/`

- `describeValue(value)`, for error messages: `sdk/events/core/describe.js`, with copies in `sdk/ui/core.js` and `sdk/addons/timer/core.js` (pure), and in `sdk/ui/web/ui.js` (browser).
- m:ss formatting: `formatDuration(seconds)` in `sdk/ui/core.js` rounds down (time taken), and `formatClock(ms)` in `sdk/addons/timer/core.js` rounds up (time left). One `sdk/shared/time.js` could hold both.
- `loadStylesheet()` in `sdk/ui/web/ui.js` and `sdk/addons/timer/web.js` is browser code, so it can't go in `sdk/shared/`, which is pure only. It could become a browser helper that `sdk/index.js` passes in.
- The CSS reader and the WCAG contrast function are copied in `tests/ui-css.test.mjs` and `tests/timer-css.test.mjs`. A shared test helper file would sit outside this window's files.

## Steering and docs to update

- `product.md`, Accessibility and comfort: "Player settings" lists calm mode, seated play and sound. The UI also offers reduce motion and captions, as the brief for this window asked.
- `product.md`, Apps: "one space per app" and "no moving between scenes" change with Fire Drill's scenario menu, as you said.
- `structure.md`: `sdk/events/` uses a `core/` folder, and `sdk/ui/` a `web/` folder, as the 300-line rule allows.
- Root `README.md`: the device checklist could add the screens: keyboard and screen reader on each screen, the upright message on a phone in landscape, and the JSON and CSV downloads on iOS Safari and Android Chrome.

## Tested by hand, not yet done

Tests can only import pure files, so the DOM code (`web.js`, `web/*.js`) is covered by `npm run check` only. It can be tested by hand once an app page loads the SDK: each screen with the keyboard and a screen reader, Esc not closing a screen, the upright message on a phone, the downloads on iOS Safari, and the timer reaching 0:00.

## Kiro usage

- **Spec first, reviewed in one pass:** Kiro wrote `requirements.md`, `design.md` and `tasks.md` together and pushed them (`1b65acf`), with two questions where the brief was ambiguous: what "steps done" means, and which detail field carries an object's id. The answers changed the design: "steps done" became a timeline of training steps, and walking got its own count by source. The user also added a recalibrate button, a sound setting, the upright message, the loading indicator and the error screen. Kiro updated the spec (`c4c480a`) before writing any code.
- **Checking a parallel branch first:** before writing the spec, Kiro fetched origin and read the diff of `feature/app-interview`, another window's branch, to see whether its steering changes affected the rule helpers or the settings. They didn't.
- **One task per commit:** 14 task commits, from `3d061e9` (events bus) to `29b4731` (timer in the browser), each ticking its box in `tasks.md`.
- **Steering in the code:** the report and the timer take time as a parameter, so tests replay an event log with exact times. The UI has no inline styles, so all of it is in `ui.css`, and a test checks its 16 px text, 44 × 44 px targets and 4.5:1 contrast with the WCAG formula. The CSV export puts a `'` before text that a spreadsheet would run as a formula.
- **A commit caught and fixed before the push:** Kiro edited `screens.js` for task 12 while the task 11 commit was still running. It checked what the commit captured with `git show HEAD:sdk/ui/web/screens.js`, found task 12's code in it, and amended that local commit (`ae946d2`) before anything was pushed, so each commit holds one task.
- **Terminal output on this PC:** the terminal lost command output, so Kiro ran every command as a background process and wrote its output to files to read.
- **Results:** `npm test` passed 129 tests (75 of them new, for the events, ui and timer components), and `npm run check` passed all 7 checks, with Node 26.13.1 on Windows.
