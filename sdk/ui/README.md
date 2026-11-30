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
- `showCaption(text)` shows a caption when captions are on. `showHint(text)` shows a hint and emits `hint:shown { text }`. An `object:rejected` event with a `hint` shows it too.
- `showLoading(text, fraction)` and `hideLoading()` show and hide a small indicator that doesn't block play. `fraction` is from 0 to 1, or left out.
- `showError(message)` shows the error screen with a Reload button.
- `setSetting(name, value)` and the toggles change the shared settings object, save it and emit `ui:setting-changed { name, value }`. Turning sound off doesn't turn captions off.
- On `game:ended { result }`, the end screen shows the report, with downloads as JSON and CSV made on the device, and "Back to scenarios" or "Play again".
