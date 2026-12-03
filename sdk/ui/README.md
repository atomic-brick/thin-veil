# sdk/ui

The SDK's screens: the start screen with the content notice, the privacy message and the player's settings, the permission prompts, the calibration prompt, the settings screen with Recalibrate, the scenario menu, captions, hints, the loading indicator, the error screen, the upright message for phones in landscape, and the end screen with the session report.

Screens are native dialogs with real buttons, so they work with a keyboard and a screen reader. Captions, hints and the loading indicator are announced. Text is at least 16 px, contrast is at least 4.5:1, and touch targets are at least 44 × 44 px. All styles are in `ui.css`, which `start()` loads.

## Files

- `index.js`: the public API.
- `core.js`: the settings rules, the texts, how long messages show, and the end screen's rows. Pure.
- `ui.css`: every style.
- `web/ui.js`: `createUi(options)`, which opens and closes the screens.
- `web/screens.js`: builds each screen.
- `web/messages.js`: captions, hints and the loading indicator.
- `web/settings.js`: `loadSettings()` and `saveSettings()`, in localStorage on this device.
- `web/dom.js`: element helpers. Text is always set with `textContent`.

## Use

```js
const settings = loadSettings(); // { calm, reduceMotion, seated, captions, sound }
const ui = createUi({
  events, settings, report,
  title: 'Fire Drill',
  contentNotice: '',            // one line, for apps that need one
  offerCalm: false,             // shows the calm mode toggle
  scenarios: [{ id: 'kitchen-fire', title: 'Kitchen fire' }],
  onStart: (settings) => {},    // runs inside the Start tap: ask for motion permission and start sound here
  calibrate: () => {},          // runs inside the Calibrate and Recalibrate taps
  onScenario: (id) => {},       // the player picked a scenario
});
await ui.start();
await ui.askCalibration();      // resolves on calibration:completed
ui.showMenu();
```

- `askPermission('motion' | 'camera', request)` explains the permission and calls `request()` inside the Allow tap. It resolves `true` when `request()` returns or resolves to `true` or `'granted'`.
- `showCaption(text)` shows a caption when captions are on. Hints show only from `hint:shown { text }`, which the space sends for clues, locked objects and rejections. `showHint(text)` is for an app's own hints: it emits `hint:shown { text }`, and the listener shows it, so each hint shows once.
- `showMessage(text)` is for notices that aren't hints, such as "Hand input: camera access was blocked...". It shows in the hint's place and is announced, but it emits nothing, so the session report doesn't count it. Text that isn't some text does nothing.
- `showLoading(text, fraction)` and `hideLoading()` show and hide a small indicator that doesn't block play. `fraction` is from 0 to 1, or left out.
- `showError(message)` shows the error screen with a Reload button.
- `setSetting(name, value)` and the toggles change the shared settings object, save it and emit `ui:setting-changed { name, value }`. Turning sound off doesn't turn captions off.
- On `game:ended { result }`, the end screen shows the report, with downloads as JSON and CSV made on the device, and "Back to scenarios" or "Play again".

## An app's own toggles, and settings for each app

`createUi({ extraSettings })` adds toggles after the built-in ones, on the start screen and the settings screen: `[{ name: 'timer', label: 'Pressure mode', default: false }]`. `settings` has a boolean for each, saved with the rest, and a change is announced as `ui:setting-changed { name: 'timer', value }`. `optionalSettingsOf(scene.addons)` makes the list from `scene.js`: each addon whose settings have `optional: { label, default }` gets a toggle named after the addon, and a bad `optional` fails with where it is.

`sdk/index.js` adds two toggles this way: **Hand mode (uses the camera)**, named `hand`, and **Vibration**, named `vibration`, on by default. Vibration shows only on a touch device where `navigator.vibrate` exists, so not on desktops or iOS Safari. Haptics read `settings.vibration` live, and Reduce motion turns vibration off whatever the toggle says.

The calm mode toggle shows only when `offerCalm` is true. `sdk/index.js` also turns calm mode off for an app that doesn't set `calmMode: true`, whatever was saved.

Settings are saved on the device under a key with the app's folder in it, so two apps on one site don't share them. `settingsKey(location.pathname)` gives `thin-veil:settings:apps/fire-drill` for a page in `apps/fire-drill/`, and the page's own folder for any other page. Pass it as `createUi({ storageKey })`, and as `loadSettings({ key, extra })` and `saveSettings(settings, { key, extra })`. Without a key they use `thin-veil:settings`, as before.

## The end screen's words and delay

`createUi({ getEnding })` takes a function from a result (`'win'`, `'lose'` or `'timeout'`) to `{ title, text, delaySeconds }`, and optionally `waitFor: { event, timeoutSeconds }`. `endingFor(appEndings, sceneEndings, result)` makes that object from the `endings` in `scene.js`: for each of the title and the text, the scene's ending comes first, then the app's, then the end screen's own title ("Well done", "Not this time", "Time's up") and no text. `sdk/index.js` does this for every app.

When the game ends, the ui waits `delaySeconds`, or for `waitFor.event` (at most `waitFor.timeoutSeconds`), before it shows the end screen. While it waits, input is blocked: a transparent layer takes new presses, the arrow keys don't reach the space, and the Settings button is inert. A press or key already in progress finishes normally, so nothing gets stuck. The session report records the end at `game:ended`, not when the end screen shows.
