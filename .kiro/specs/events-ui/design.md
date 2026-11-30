# events-ui: design

## Files

```
sdk/events/
  index.js          public API: createEvents, createRules, createSessionReport
  core/bus.js       createEvents()                                        (pure)
  core/rules.js     createRules({ events, actions })                      (pure)
  core/report.js    report state, summary, JSON and CSV, trackReport()    (pure, clock passed in)
  web.js            createSessionReport(options) with the browser clock
sdk/ui/
  index.js          public API: createUi, loadSettings
  core.js           settings parsing, texts, display times, durations, report rows   (pure)
  web/dom.js        element and dialog helpers
  web/messages.js   caption area, hint toast and loading indicator
  web/settings.js   loadSettings() and saveSettings(), around localStorage and matchMedia
  web/screens.js    builds each screen: start, permission, calibration, settings, menu, end, error, upright
  web/ui.js         createUi(options): opens and closes screens, wires taps and events
  ui.css            every UI style
sdk/addons/timer/
  index.js          export { start }
  core.js           settings check, countdown state machine, m:ss          (pure)
  web.js            start(sdk, settings): display, interval, events
  timer.css         the timer's styles
tests/events-bus.test.mjs, events-rules.test.mjs, events-report.test.mjs,
      ui-core.test.mjs, ui-css.test.mjs, timer-core.test.mjs, timer-css.test.mjs
```

The events core is three separate concepts, so it starts as a `core/` folder. The UI's browser code passes 300 lines, so it starts as a `web/` folder.

## Bus

A `Map` from name to a `Set` of listeners. `emit` copies the set, then calls each listener that's still in the live set, inside `try`/`catch`. A throwing listener goes to `onError(error, name)`. The default rethrows it in a microtask, the way the DOM reports listener errors, so other listeners and the emitter keep running. Names must match `/^[a-z][a-z0-9]*(-[a-z0-9]+)*:[a-z][a-z0-9]*(-[a-z0-9]+)*$/`. `createEvents()` works with no arguments, as the contract says; `onError` is optional.

## Rules

`on(name, id, action)` subscribes with a wrapper that checks `detail.id === id`. `on(name, action)` subscribes directly. Every unsubscribe function is kept, so `stop()` can remove them all. The five actions check their arguments, then call `options.actions[name]`. A missing action throws when it's called, not at creation, so `sdk/index.js` can wire actions as the other components land. The rules listen to `game:ended` and `scene:loaded` to ignore a second `endGame` in the same scene.

## Session report

`core/report.js` keeps a list of scenes and one timeline:

- scene: `{ id, start, end, result, stepsDone, mistakes, hints, walking: { total, sensor, button, keys } }`
- timeline entry: `{ scene, seconds, event, id, item, text }`, with `''` for a field the event doesn't have

`createReportState()`, `recordEvent(state, name, detail, time)` and `summarize(state, time)` are plain functions, so a test replays an event log with exact times. Walking keeps the last `count` seen: the steps added are `count - last`, or `count` when it went down. A source other than the three known ones counts in `total` only. After `game:ended`, events are ignored until the next `scene:loaded`.

`summarize` returns `{ totals, scenes, timeline }` in seconds, rounded to 0.1. `reportToJson(summary, generatedAt)` adds the time it was made. `reportToCsv(summary)` writes the scenes table, an empty line, and the timeline table.

`trackReport({ events, now })` subscribes to the report's events, stamps each with `now()` in milliseconds, and returns `{ stop, getReport }`. `web.js` exports `createSessionReport({ events })`, which passes `performance.now()`, and whose `toJson()` makes `generatedAt` with `new Date().toISOString()`, so the core never reads the clock. Its `start()` returns a Promise, as the contract says.

The UI never imports events. It gets the report object as `options.report` and calls its `getReport`, `toJson` and `toCsv`.

## Screens

One root `<div class="tv-ui">` is appended to `<body>`. Each screen (start, permission, calibration, settings, menu, end, error, upright) is a native `<dialog>` opened with `showModal()`, which gives focus, a focus trap, an inert background and screen-reader dialog semantics. Each has `aria-labelledby` (its heading) and `aria-describedby` (its text). `cancel` (Esc) is prevented. Only one screen is open at a time, and opening one closes the other.

Taps that need a user gesture (Start, Allow, Calibrate, Recalibrate) call the caller's function synchronously in the click handler, before anything is awaited, because iOS only allows the motion permission request during a tap.

`start()` adds a `<link rel="stylesheet">` for `ui.css`, resolved with `new URL('./ui.css', import.meta.url)` so it works from the GitHub Pages subfolder, and waits for it to load before showing anything. Text is set with `textContent` only.

- **Settings:** checkboxes inside labels, built by one function and used on the start screen and the settings screen. A change updates the shared settings object in place, so a component that reads `options.settings.seated` each frame sees it, saves it, emits `ui:setting-changed` and updates the other screen's checkbox. Reduce motion adds a class to the root, so the UI's messages fade without moving, as they also do with the device's reduce-motion setting.
- **Settings button:** a fixed button in the top-right corner, shown after Start. It opens the settings screen. Recalibrate calls `options.calibrate()` and closes it.
- **Captions, hints and loading:** `role="status"` live regions, so screen readers announce them. Captions and hints show for 2.5 s plus 60 ms per character, up to 8 s. The loading indicator uses a native `<progress>` and doesn't block taps.
- **End screen:** it waits one microtask after `game:ended`, so the report records the result first. It shows the scenes table, and the timeline in a `<details>`. It makes two blob URLs (`application/json`, `text/csv`) for `<a download>` links and revokes them when it closes or the UI stops. "Play again" reloads the page, and "Back to scenarios" opens the menu.
- **Error screen:** the message passed in, and a Reload button.
- **Upright message:** `matchMedia('(orientation: landscape) and (pointer: coarse) and (max-height: 600px)')`. While it matches, the upright dialog is open. It's opened last, so it sits above any other screen in the top layer, and it's reopened when another screen opens.

Colors are CSS custom properties on `.tv-ui`: light text `#f4f1ea` on `#15131a`, the accent button `#15131a` on `#f2c14e`, and a 3 px focus ring. Text is `max(16px, 1rem)`, and buttons, links, summaries and toggle rows are at least 44 × 44 px. `ui-css.test.mjs` reads `ui.css` and checks every font size, target size and listed color pair, with the WCAG contrast formula written in the test.

## Settings

`core.js` has `parseSettings(text, defaults)` and `serializeSettings(settings)`, which keep only the five known booleans. `web/settings.js` reads and writes the localStorage key `thin-veil:settings` inside `try`/`catch`, because Safari's private mode and blocked storage throw, and takes the reduce-motion default from `matchMedia('(prefers-reduced-motion: reduce)')`.

## Timer

`core.js` has `checkTimerSettings(settings)` and a state machine: `createTimerState(seconds)` and `timerStep(state, event, time)`, where `event` is `calibrated`, `scene-loaded`, `ended`, `calm-on` or `tick`. It returns the new state and whether to emit the timeout. The countdown starts at the first `calibrated`, stops at `ended`, restarts at a `scene-loaded` after an end if the player has calibrated, and stays off for good once calm is on. `formatClock(ms)` rounds up, so the display reaches 0:00 exactly when time runs out.

`web.js` `start(sdk, settings)` reads `sdk.events` and `sdk.settings.calm`, adds `timer.css`, creates a `role="timer"` element in the top-left corner, ticks every 250 ms with `performance.now()`, and returns a Promise of `{ stop, getRemaining }`. Under a minute left, the timer gets a thicker border as well as a color change, so the warning doesn't rely on color.

## Assumptions about other components

These go in `integration-notes.md`.

- Object events carry the object's id as `detail.id`, and `object:accepted` also carries the accepted object as `detail.item`.
- `scene:loaded` carries the scene's id as `detail.id`.
- `steps:taken { count, source }`: `count` is the running total, and `source` is `'sensor'`, `'button'` or `'keys'`.
- The calibration component emits `calibration:completed` on every device, including desktops and seated play without sensors, because the timer and the calibration prompt wait for it.
- Only the ui emits `hint:shown`. Other components show a hint through `ui.showHint(text)` or `object:rejected { hint }`.
- `sdk/index.js` passes addons an `sdk` object with `events` and `settings`.

## Verification

`node:test` covers the pure files and the CSS rules. The DOM code is covered by `npm run check` (syntax, paths, pure files) and by hand, once an app page uses it.
