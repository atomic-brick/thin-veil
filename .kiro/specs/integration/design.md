# Integration: design

## `sdk/index.js`

`startApp({ scene, rules, container = document.body })` is browser code that wires the components together. It returns a promise of the running app, `{ events, settings, ui, space, orientation, calibration, movement, report, addons, stop }`. The test page uses that object to check the flow.

1. **Check first.** If `window.ThinVeilSupport.ok` is false, `sdk/support.js` has already shown its message, so nothing starts. Then `validateScene(scene)` runs. With problems, `ui.showError()` shows `formatProblems(problems)` and the promise rejects.
2. **Create.** In order: the events bus and `loadSettings()`, the session report, a host `<div>` for the canvas that fills the container, orientation (drag on the host), calibration, movement (only when `scene.walking`), the space (in the host), the rules (with the space's actions), and the ui.
3. **Addons.** A table maps each built addon's name to a static `import()`, so the imports check can follow it. A name that isn't in the table throws an error naming the addon and the fix. Each addon gets `start(sdk, settings)`, with `sdk = { events, settings, scene, on, show, hide, open, setText, endGame, playSound, stopSound }`.
4. **Flow:**
   - Start tap (`ui.onStart`): `orientation.requestPermission()`, then `ui.askCalibration()`.
   - Calibrate tap (`ui.calibrate`): `calibration.calibrate()`. In a one-scene app, the first calibration also calls `space.start()` in the same tap, so sound unlocks, and shows "Loading the space" until `scene:loaded`.
   - Several scenes: after `calibration:completed`, `ui.showMenu()`. A pick calls `space.start(id)` the first time and `space.loadScene(id)` after that, both inside the tap.
   - `scene:loaded`: `movement.setBounds({ area: space.getBounds() })`, `movement.setPosition({ x: 0, z: 0 })`, and `movement.start()` once calibrated.
   - `game:ended`: `movement.stop()`. The ui shows the end screen with the report.
   - `sound:played`: `ui.showCaption(caption)`.
   - A failed `space.start()` or `loadScene()` shows the error screen.
5. **Rules.** The module keeps the current app's rules. `on()` before `startApp()` is queued and added when the app starts. Actions before the space starts throw an error saying to wait for `startApp()`.
6. **Hand.** One clearly marked block: `const hand = null`, plus `createPointerGestures()`, a small touch and mouse fallback on the host element. A press under 400 ms without moving 8 px emits `hand:tapped`. A press kept 400 ms emits `hand:held`. A press that moves 8 px is a drag to look, which orientation handles. The hand component replaces this block later: pass it as `hand` and drop the fallback.

## Fixes in the components

- **ui** (`sdk/ui/web/ui.js`): show hints from `hint:shown`, and stop listening to `object:rejected`. `showHint(text)` only emits `hint:shown { text }`, and the listener shows it, so a hint shows once.
- **report** (`sdk/events/core/report.js`): `hint:shown` with kind `rejected` is skipped, because its `object:rejected` already counted it as a mistake, with its hint text. Kind `clue` counts as a clue, and other hints count as hints. Scenes and totals get `clues`, the timeline gets `kind`, and the CSV gets a `clues` column and a `kind` column. The ui's end screen adds a Clues column and shows "Clue: ...".
- **settings:** `sound` is already in the settings (events-ui PR #6). Nothing to change.
- **steps** (`sdk/steps/core/walk.js`, `web.js`): the walker gets `setBounds(bounds)`, checked with `checkBounds`, and `setPosition(point)`, which also clears a glide in progress. `createMovement()` passes both through.

## Scene check

`checkScenes` becomes async. For each `apps/<app>/scene.js`, it imports the file by URL, with a query string so a changed file is read again. It reports an import error or a missing `scene` export, then runs `validateScene(scene, { fileExists, addonNames })`:

- `fileExists` uses the project's exact-case file set. A path that differs only by case gets a message naming the file's real case.
- `addonNames` are the folders under `sdk/addons/`.

For each addon in `scene.addons` whose `core.js` exports a `check<Name>Settings` function, such as the timer's `checkTimerSettings`, a thrown error becomes a problem. The size notes and the warning stay. The fixture apps get one valid and one invalid `scene.js`.

## Test page

`tests/fixtures/sdk-demo/` has `index.html` (CSP, import map, `sdk/support.js`), `main.js` (`startApp` with rules), `scene.js` (two shapes-only scenes, so the scenario menu shows), `demo.css` and `headless.mjs`. The headless script starts the repo's server and headless Edge or Chrome with software WebGL, and drives the page over the DevTools protocol with real mouse events: Start, Calibrate, the scenario pick, a drag, a tap, a hold, and the end screen. Then it reads the app object. `tests/integration-demo.test.mjs` runs the page checks and validates the scene, as the space demo's test does.

## Endings and the end screen delay

- **Format.** `endings` goes in `validateScene` (`sdk/space/core/scene-format.js`) as one small check, used for the app and for each scene. It exports `ENDING_RESULTS = ['win', 'lose', 'timeout']`.
- **Choosing the text.** `endingFor(appEndings, sceneEndings, result)` in `sdk/ui/core.js` is pure and returns `{ title, text, delaySeconds }`: each field comes from the scene's ending, then the app's, then the ui's own title and no text.
- **Using it.** `createUi({ getEnding })` takes a function from a result to that object, which can also have `waitFor: { event, timeoutSeconds }` to wait for an event instead of the delay. `sdk/index.js` passes one that reads the current scene's `endings` and `scene.endings`. The end screen gets the title and a text paragraph.
- **The delay.** The ui's `game:ended` listener asks for the ending. With no delay, it shows the end screen after a microtask, as before, so the report records the end first. With a delay, it blocks input and shows the end screen when the timer fires.
- **Blocking input.** A transparent full-window `div` goes over the space, so a new press lands on it and not on the space or on the touch and mouse fallback. A capturing `keydown` listener on the window stops the arrow keys from reaching orientation, and the Settings button is made inert. Presses and keys already in progress finish normally, so nothing sticks. Everything is removed when the end screen shows, and when the ui stops.

## The optional timer and the settings for each app

- **The convention.** An addon's settings in `scene.js` MAY have `optional: { label, default }`. `sdk/index.js` makes a toggle named after the addon for each one, so the timer's is `timer`. `optionalSettingsOf(scene.addons)` in `sdk/ui/core.js` lists them.
- **The ui.** `createUi({ extraSettings })` adds those toggles after the built-in ones, in the start screen and the settings screen, with their labels. `ui:setting-changed { name: 'timer', value }` announces a change, and the value is saved with the rest.
- **The timer.** Its state gets an `off` phase and two events, `switched-on` and `switched-off`. Off, it ignores everything except noting that the player calibrated and that the game ended, so turning it on later does the right thing. `start(sdk, settings)` starts off when `settings.optional` is present and `sdk.settings.timer` isn't true, and follows `ui:setting-changed` for `timer`.
- **Calm.** Calm mode still wins. `sdk/index.js` turns `settings.calm` off for an app whose scene doesn't set `calmMode: true`, and the start screen already hides the calm toggle then.
- **Settings for each app.** `settingsKey(pathname)` in `sdk/ui/core.js` gives `thin-veil:settings:apps/fire-drill` for a page in `apps/fire-drill/`, and the page's folder for any other page. `loadSettings({ key, extra })` and `saveSettings(settings, { key, extra })` take them, and `parseSettings` and `serializeSettings` handle the extra toggles. Without options they work as before.

## The watcher

- **Actors in the space.** `addActor(look)` is in `sdk/space/web/actor.js`, taken from the watcher demo's stand-in host (`tests/fixtures/watcher-demo/actor-host.js`), and `createSpace` returns it. A figure goes into the world, not into a scene, so `loadScene` leaves it alone, and `stop()` removes every figure. Each figure has its own materials, so fading one doesn't fade the scene's shapes.
- **Starting it.** `sdk/index.js` has the watcher in its table of addons. It passes `{ events, settings, scene, movement, space: { addActor }, ...helpers }` as `sdk`. The space accepts actors before it starts, so the watcher can start with the other addons.
- **The end screen waits for it.** For a `timeout`, with the watcher's approach on and calm mode off, `getEnding` adds `waitFor: { event: 'watcher:approached', timeoutSeconds: approach.seconds + 1 }`. The ui then waits for that event, or the timeout, instead of the delay.
- **The scenes check.** An addon's `core.js` can export `<name>Problems(settings)`, which returns `{ where, message }` for each problem, as the watcher's does, or `check<Name>Settings`, which throws, as the timer's does. The check calls whichever it finds, and reports a watcher `model` that doesn't exist through the same exact-case lookup as scene models.

## Touch and mouse gestures

`createPointerHand({ element, emit, getTarget, getHeld })` in `sdk/hand/pointer.js` is the fallback that was in `sdk/index.js`, with release added. It is the one place that turns presses into `hand:*` events, and the hand component exports it. The press rules come from the space demo (`tests/fixtures/space-demo/demo.js`), which keeps its own copy so its scripted check stays as it is.

- **Tap, hold, drag.** A press under 400 ms without 8 px of movement is `hand:tapped`. A press kept 400 ms is `hand:held`. Movement of 8 px makes it a drag, which orientation handles. How long a press lasted comes from the events' own `timeStamp`, so a slow frame can't turn a tap into a hold.
- **Release.** A hold on nothing, while the player holds an object, is `hand:released`. A hold on a target stays `hand:held`, which picks up, swaps or offers the held object, as the space's gesture table says. Lifting the pointer after a hold sends nothing, because the space already ends the hold on `pointerup`.
- **State.** `getState()` is `{ visible: false, pinch, point: { x: 0.5, y: 0.5 }, wristTurn: 0 }`, with `pinch` 1 during a hold. The point is the center, because the space targets the center ray when the hand isn't visible.
- **Events carry `{ point }`**, the press position in the element, as the hand component's events do.
- **Testing.** The adapter takes the element, and the window to listen on, as options, so a test in Node drives it with plain event targets and a fake timer.

## The camera hand in `sdk/index.js`

- **One hand object for the space.** `hand` is `{ getState, stop }`: it returns the camera's state while the camera sees a hand, and the pointer's state otherwise. Both feed the same events bus.
- **Creating.** `createHand({ emit, onError })` runs at start. Its `emit` sends everything to the bus, except `hint:shown` with `kind: 'camera'`, which goes to `ui.showMessage()`.
- **Opt-in.** `sdk/index.js` adds a toggle named `hand`, labelled "Hand mode (uses the camera)", the words the camera error messages use, to the app's own toggles (`extraSettings`), so it shows on the start and settings screens and is saved with the app's settings. `optionalSettingsOf` is unchanged, and the name `hand` is reserved in `scene.addons`.
- **When it starts.** A function `syncHand()` runs when the toggle changes, on `calibration:completed` and on `scene:loaded`. With the toggle on, calibrated, a scene showing, the game not ended and the hand not on, it asks for the camera. A flag stops it from asking twice at once.
- **Asking.** `ui.askPermission('camera', request)` with a `request` that shows the loading indicator, calls `hand.start({ optIn: true })` and catches its error, because `askPermission` turns a rejection into `false` and would lose the message. A failure turns the toggle off with `ui.setSetting('hand', false)` and shows the message.
- **Stopping.** `hand.stop()` on `game:ended`, when the toggle turns off, and in `stop()`. The setting stays on after a game ends, so the next `scene:loaded` asks again.

## Messages

`ui.showMessage(text)` calls the same toast as hints, without `hint:shown`. A message and a hint share the place, and the newest replaces the older one.

## Landing page

`index.html` at the root has `default-src 'self'` and no scripts, plus a small `index.css`. The imports check fails a link to a folder with no `index.html`, and neither app has one yet. So the page lists both apps by name and description, and each app's pull request adds its link, marked by a comment in the page.
