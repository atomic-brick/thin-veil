# events-ui: design

## Files

```
sdk/events/
  index.js          public API: re-exports core/ and web.js
  core/bus.js       createEvents()                                    (pure)
  core/rules.js     createRules({ events, actions })                  (pure)
  core/report.js    report state, totals, JSON and CSV;
                    createSessionReport({ events, now })              (pure, clock passed in)
  web.js            createSessionReport(options) with the browser clock
sdk/ui/
  index.js          public API: createUi, loadSettings
  core.js           settings parsing, display times, result titles, report rows, texts   (pure)
  web/ui.js         createUi(options): screens, focus, toggles, downloads
  web/messages.js   caption area and hint toast
  web/settings.js   loadSettings() and saving, around localStorage and matchMedia
  ui.css            every UI style
sdk/addons/timer/
  index.js          export { start }
  core.js           settings check, countdown state machine, m:ss       (pure)
  web.js            start(sdk, settings): display, interval, events
  timer.css         the timer's styles
tests/events-bus.test.mjs, events-rules.test.mjs, events-report.test.mjs,
      ui-core.test.mjs, ui-css.test.mjs, timer-core.test.mjs, timer-css.test.mjs
```

The events core is three concepts of about 100 lines each, so it starts as a `core/` folder. The UI's browser code will pass 300 lines, so it starts as a `web/` folder.

## Bus

A `Map` from name to a `Set` of listeners. `emit` copies the set, then calls each listener that's still in the live set, inside `try`/`catch`. A throwing listener goes to `onError(error, name)`. The default rethrows it in a microtask, the way the DOM reports listener errors, so other listeners and the emitter keep running. Names must match `/^[a-z][a-z0-9]*(-[a-z0-9]+)*:[a-z][a-z0-9]*(-[a-z0-9]+)*$/`. The contract's `createEvents()` still works with no arguments; `onError` is optional, mainly for tests.

## Rules

`on(name, id, action)` subscribes with a wrapper that checks `detail.id === id`. `on(name, action)` subscribes directly. Every unsubscribe function is kept so `stop()` can remove them all. The five actions check their arguments, then call `options.actions[name]`. A missing action throws at call time, not at creation, so `sdk/index.js` can wire actions as other components land. The rules listen to `game:ended` and `scene:loaded` to ignore a second `endGame` in the same scene.

## Session report

`core/report.js` keeps a list of scene entries, each with `id`, `start`, `end`, `result`, `steps`, `mistakes`, `hints` and the step total when the scene started. `recordEvent(state, name, detail, time)` updates it, so a test can replay an event log with exact times. `summarize(state, time)` returns the readable report in seconds (1 decimal). `toJson(report, generatedAt)` and `toCsv(report)` format it. `createSessionReport({ events, now })` subscribes to `scene:loaded`, `steps:taken`, `object:rejected`, `hint:shown` and `game:ended`, and stamps each with `now()`. It returns `{ start, stop, getReport, toJson, toCsv }`. `web.js` passes `now = () => performance.now()` and makes `generatedAt` with `new Date().toISOString()`, so the core never reads the clock.

The UI never imports events. It gets the report object as `options.report` and calls its `getReport`, `toJson` and `toCsv`.

## Screens

One root `<div class="tv-ui">` is appended to `<body>`. Each screen (start, permission, calibration, menu, end) is a native `<dialog>` opened with `showModal()`, which gives focus, a focus trap, an inert background and screen-reader dialog semantics. Each has `aria-labelledby` (its heading) and `aria-describedby` (its text). `cancel` (Esc) is prevented, and if the browser closes a dialog the UI still wants open, the UI reopens it. Only one screen is open at a time; opening one closes the other.

Taps that need a user gesture (Start, Allow, Calibrate) call the caller's function synchronously inside the click handler, before anything is awaited, because iOS only allows the motion permission request during a tap.

`start()` adds `<link rel="stylesheet">` for `ui.css`, resolved with `new URL('./ui.css', import.meta.url)` so it works from the GitHub Pages subfolder, unless the page already links it. It waits for the stylesheet to load before showing anything, so nothing flashes unstyled. Text is set with `textContent` only.

The settings are checkboxes inside labels. The toggles update the shared settings object in place, so a component that reads `options.settings.seated` each frame sees the change, and the UI also emits `ui:setting-changed`. Reduce motion and calm mode add classes to the root, which turn off the UI's transitions.

The caption area and hint toast are `role="status"` live regions, so screen readers announce them. They show for `clamp(2.5 s + 60 ms per character, up to 8 s)` and replace each other's text without flashing.

The end screen makes two blob URLs (`application/json`, `text/csv`) for `<a download>` links and revokes them when it closes or the UI stops. "Play again" reloads the page; "Back to scenarios" opens the menu.

Colors are CSS custom properties on `.tv-ui`: light text `#f4f1ea` on `#15131a`, the accent button `#15131a` on `#f2c14e`, and a 3 px focus ring. Text is `max(16px, 1rem)`, buttons, links and toggle rows are at least 44 × 44 px. `ui-css.test.mjs` reads `ui.css` and checks every font size, target size and listed color pair, with the WCAG contrast formula written in the test.

## Settings

`core.js` has `parseSettings(text, defaults)` and `serializeSettings(settings)`, which keep only the four known booleans. `web/settings.js` reads and writes localStorage key `thin-veil:settings` inside `try`/`catch` (Safari private mode and blocked storage throw), and takes the reduce-motion default from `matchMedia('(prefers-reduced-motion: reduce)')`.

## Timer

`core.js` has `checkTimerSettings(settings)` and a state machine: `createTimerState(seconds)` and `timerStep(state, event, time)`, where `event` is `calibrated`, `scene-loaded`, `ended`, `calm-on` or `tick`. It returns the new state and whether to emit the timeout. The countdown starts at the first `calibrated`, stops at `ended`, restarts at a `scene-loaded` after an end if the player has calibrated, and stays off for good once calm is on. `formatClock(ms)` rounds up, so the display reaches 0:00 exactly when time runs out.

`web.js` `start(sdk, settings)` reads `sdk.events` and `sdk.settings.calm`, adds `timer.css`, creates a `role="timer"` element, ticks every 250 ms with `performance.now()`, and returns a Promise of `{ stop, getRemaining }`. Under a minute left, the timer gets a thicker border as well as a color change, so the warning doesn't rely on color.

## Assumptions about other components

These come from the shared contract, which doesn't fix the detail fields. They go in `integration-notes.md`.

- Object events carry the scene object's id as `detail.id`, such as `object:accepted { id: 'lock' }`.
- `scene:loaded` carries the scene's id as `detail.id`.
- `steps:taken { count }`: `count` is the running total of steps.
- The calibration component emits `calibration:completed` on every device, including desktops and seated play without sensors, because the timer starts there.
- Only the ui emits `hint:shown`; other components show a hint through `ui.showHint(text)` or `object:rejected { hint }`.
- `sdk/index.js` passes addons an `sdk` object with `events` and `settings`.

## Verification

`node:test` covers the pure files and the CSS rules. The DOM code is covered by `npm run check` (syntax, paths, pure files) and by hand: the screens can only be seen once an app page uses them.
