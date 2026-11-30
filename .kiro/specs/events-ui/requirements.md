# events-ui: requirements

The events bus, the `on()` rule helpers, the session report, the SDK's screens (ui) and the timer addon. Other components receive the bus as `options.events` and the player's settings as `options.settings`. This spec doesn't import any other component.

## 1. Events bus

**User story:** As an SDK component or an app, I want one bus to report and hear discrete events, so that components stay independent.

1.1 WHEN `createEvents()` is called THEN the SDK SHALL return an object with `on(name, fn)`, `off(name, fn)` and `emit(name, detail)`.
1.2 WHEN `emit(name, detail)` is called THEN the SDK SHALL call every listener for `name` synchronously, in the order they were added, with `detail`.
1.3 WHEN `emit` is called without a detail THEN the SDK SHALL pass an empty object, so listeners can destructure it.
1.4 WHEN `on(name, fn)` is called THEN the SDK SHALL return a function that removes that listener, and calling it twice SHALL do nothing more.
1.5 WHEN `off(name, fn)` is called THEN the SDK SHALL remove that listener, and SHALL do nothing if it isn't listening.
1.6 WHEN the same function is added twice for the same name THEN the SDK SHALL call it once per emit.
1.7 WHEN a listener is removed during an emit and hasn't been called yet THEN the SDK SHALL NOT call it. WHEN a listener is added during an emit THEN the SDK SHALL NOT call it for that emit.
1.8 WHEN a listener throws THEN the SDK SHALL still call the remaining listeners, SHALL NOT throw from `emit`, and SHALL pass the error to `options.onError(error, name)`, which by default rethrows it on its own so it shows in the console.
1.9 WHEN a name doesn't have the form `area:past-tense-verb` (lowercase words joined by `-`, such as `ui:setting-changed`), or a listener isn't a function, THEN the SDK SHALL throw an error that names the call, the value it got and the expected form.

## 2. Rule helpers

**User story:** As an app developer, I want to write rules such as `on('object:accepted', 'lock', () => open('door'))`, so that my `main.js` reads like the puzzle.

2.1 WHEN `createRules({ events, actions })` is called THEN the SDK SHALL return `on`, `show`, `hide`, `open`, `setText`, `endGame` and `stop`.
2.2 WHEN `on(name, id, action)` is called THEN the SDK SHALL call `action(detail)` for each `name` event whose `detail.id` equals `id`, and SHALL ignore events for other objects.
2.3 WHEN `on(name, action)` is called without an id THEN the SDK SHALL call `action(detail)` for every `name` event.
2.4 WHEN `on` is called THEN the SDK SHALL return a function that removes that rule.
2.5 WHEN `show(id)`, `hide(id)`, `open(id)`, `setText(id, text)` or `endGame(result)` is called THEN the SDK SHALL call the function of the same name in `options.actions` with the same arguments.
2.6 WHEN an action is called with an id that isn't a non-empty string, `setText` with text that isn't a string, or `endGame` with a result other than `'win'` or `'lose'` THEN the SDK SHALL throw an error naming the action, the argument and the value it got.
2.7 WHEN an action is called that `options.actions` doesn't provide THEN the SDK SHALL throw an error saying which action is missing and that it goes in `options.actions`.
2.8 WHEN `endGame` is called after a `game:ended` event, until the next `scene:loaded`, THEN the SDK SHALL ignore the call, so a win and a timeout can't both end the game.
2.9 WHEN `stop()` is called THEN the SDK SHALL remove every rule and listener the helpers added.

## 3. Session report

**User story:** As a player or trainer, I want a report of the session that I can download, so that I can review how it went without anything being sent.

3.1 WHEN the report is started THEN the SDK SHALL count, for each scene, its time, steps, mistakes and hints, where a scene starts at `scene:loaded` and ends at the next `game:ended` or `scene:loaded`.
3.2 WHEN `scene:loaded` arrives THEN the SDK SHALL start a new scene entry named by `detail.id`, or "scene 1", "scene 2" and so on when there's no id.
3.3 WHEN `object:rejected` arrives THEN the SDK SHALL count one mistake. WHEN `hint:shown` arrives THEN the SDK SHALL count one hint.
3.4 WHEN `steps:taken { count }` arrives THEN the SDK SHALL count the steps taken during the scene, treating `count` as the running total, and SHALL start counting again from the new value if the total goes down.
3.5 WHEN `game:ended { result }` arrives THEN the SDK SHALL record the result and end time for the current scene.
3.6 WHEN an event arrives before any `scene:loaded` THEN the SDK SHALL count it in an unnamed first scene, so nothing is lost.
3.7 WHEN the report is read THEN the SDK SHALL return each scene's id, result, seconds, steps, mistakes and hints, plus totals, with the time of a scene still in progress counted up to now. Time SHALL come from the clock passed in, never from the core code itself.
3.8 WHEN the report is exported as JSON THEN the SDK SHALL produce valid JSON with the totals, the scenes and the time it was made.
3.9 WHEN the report is exported as CSV THEN the SDK SHALL produce a header row, one row per scene and a total row, quote fields that contain commas, quotes or line breaks, and prefix a field that starts with `=`, `+`, `-` or `@` with `'`, so a spreadsheet doesn't run it as a formula.

## 4. Screens (ui)

**User story:** As a player, I want clear, accessible screens to start, allow sensors, calibrate, pick a scenario and see how I did.

4.1 WHEN `ui.start()` is called THEN the SDK SHALL load the UI's own stylesheet, and then show the start screen with the app's title, the content notice when the app sets one, the privacy message ("Your camera is processed on your device. This app sends nothing, and your browser blocks it from contacting any other site."), the settings and a Start button.
4.2 WHEN the player taps Start THEN the SDK SHALL call `options.onStart(settings)` inside that tap, so the caller can ask for motion permission and start sound, and SHALL close the start screen.
4.3 WHEN `ui.askPermission(kind, request)` is called with `'motion'` or `'camera'` THEN the SDK SHALL show that permission's explanation next to an Allow button and a decline button, call `request()` inside the Allow tap, and resolve with whether it was granted. The decline button SHALL resolve `false`. The camera explanation SHALL be the privacy message.
4.4 WHEN `ui.askCalibration(calibrate)` is called THEN the SDK SHALL show the calibration prompt, with seated wording when seated play is on, call `calibrate()` inside the Calibrate tap, and close the prompt and resolve on `calibration:completed`.
4.5 WHEN `ui.showMenu()` is called THEN the SDK SHALL show a button for each scenario in `options.scenarios`, and WHEN the player picks one THEN it SHALL close the menu and call `options.onScenario(id)`.
4.6 WHEN `game:ended { result }` arrives THEN the SDK SHALL show the end screen with a title for the result (win, lose or timeout), the session report as a table, links that download it as JSON and as CSV from blob URLs made on the device, and "Back to scenarios" when there are scenarios or "Play again" otherwise.
4.7 WHEN the end screen closes or the UI stops THEN the SDK SHALL revoke its blob URLs.
4.8 WHEN `ui.showCaption(text)` is called and captions are on THEN the SDK SHALL show the text in the caption area for a time based on its length. WHEN captions are off THEN it SHALL show nothing.
4.9 WHEN `ui.showHint(text)` is called, or `object:rejected` arrives with a non-empty `hint`, THEN the SDK SHALL show the hint in the hint toast for a time based on its length, and emit `hint:shown { text }`.
4.10 WHEN a screen opens THEN the SDK SHALL move focus into it, give it an accessible name, and keep it open until the player uses one of its buttons. Captions and hints SHALL be announced to screen readers.
4.11 WHEN the UI is shown THEN all its text SHALL be at least 16 px, text contrast SHALL be at least 4.5:1, and buttons, links and settings SHALL be at least 44 × 44 px. All styles SHALL be in `sdk/ui/ui.css`, with no inline styles.
4.12 WHEN the UI's own effects run with reduce motion on THEN the SDK SHALL show them without movement.

## 5. Settings

**User story:** As a player, I want my comfort settings remembered on this device, and the SDK to react when I change them.

5.1 WHEN `loadSettings()` is called THEN the SDK SHALL return `{ calm, reduceMotion, seated, captions }` from localStorage, with the defaults `calm: false`, `seated: false`, `captions: true`, and `reduceMotion` from the device's reduce-motion setting, for any value that's missing, unreadable or not a boolean.
5.2 WHEN the start screen shows THEN the SDK SHALL show toggles for reduce motion, seated play and captions, and for calm mode only when `options.offerCalm` is true.
5.3 WHEN the player changes a setting, or `ui.setSetting(name, value)` is called, THEN the SDK SHALL update the shared settings object, save it in localStorage, and emit `ui:setting-changed { name, value }`.
5.4 WHEN localStorage can't be read or written THEN the SDK SHALL keep working with the settings in memory.
5.5 WHEN `setSetting` gets an unknown name or a value that isn't a boolean THEN the SDK SHALL throw an error naming the setting and the value.

## 6. Timer addon

**User story:** As an app developer, I want an optional countdown that ends the game when time runs out, except in calm mode.

6.1 WHEN `start(sdk, settings)` is called THEN the SDK SHALL check that `settings.seconds` is a positive number, and throw an error naming `settings.seconds` and the value it got if not.
6.2 WHEN the player first calibrates (`calibration:completed`) THEN the SDK SHALL start the countdown and show the time left as minutes and seconds.
6.3 WHEN the countdown reaches zero THEN the SDK SHALL emit `game:ended { result: 'timeout' }` once and stop.
6.4 WHEN `game:ended` arrives THEN the SDK SHALL stop the countdown. WHEN `scene:loaded` arrives after the game ended and the player has calibrated THEN the SDK SHALL start a new full countdown.
6.5 WHEN calm mode is on at start, or turns on (`ui:setting-changed { name: 'calm', value: true }`), THEN the SDK SHALL hide the timer and never end the game.
6.6 WHEN the returned object's `stop()` is called THEN the SDK SHALL remove the timer, its listeners and its interval. `getRemaining()` SHALL return the whole seconds left, or `null` when the countdown isn't running.
6.7 WHEN the timer shows THEN its text SHALL be at least 16 px with 4.5:1 contrast, it SHALL NOT flash, and its styles SHALL be in `sdk/addons/timer/timer.css`.

## Not in this spec

The error screen, the loading indicator, a recalibrate button during play, the landscape message, and a sound on/off setting (product.md lists one, the shared contract doesn't). Scene switching itself belongs to the space component and `sdk/index.js`.
