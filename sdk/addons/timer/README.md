# sdk/addons/timer

An optional addon: a countdown and a deadline, such as the escape room's time limit.

An app switches it on in `scene.js`, with the time limit in seconds. Like every addon, it exports `start(sdk, settings)` and uses only the SDK's public API: `sdk.events` and `sdk.settings`.

- The countdown starts when the player first calibrates (`calibration:completed`), and shows the time left as minutes and seconds in the top-left corner.
- When time runs out, it emits `game:ended { result: 'timeout' }`, once.
- It stops at `game:ended`, and the next `scene:loaded` starts a new full countdown.
- In calm mode it's hidden and never ends the game, so the player can't lose. Turning calm mode on during play (`ui:setting-changed`) stops it for good.
- With `optional: { label, default }` in its settings, the countdown is the player's choice, such as a pressure mode. `sdk/index.js` adds a toggle with that label to the start screen and the settings screen, named `timer`, so `sdk.settings.timer` is the player's choice and `ui:setting-changed { name: 'timer', value }` announces a change. The timer runs only while it's on. Turning it off during play hides and stops it. Turning it on starts a full countdown if the player has calibrated and the game hasn't ended, and otherwise waits for the next calibration or scene. Calm mode still wins. Without `optional`, the timer always runs.
- Under a minute left, its border gets thicker as well as changing color. Nothing flashes.

```js
// In scene.js: addons: { timer: { seconds: 600, optional: { label: 'Pressure mode', default: false } } }
const timer = await start(sdk, { seconds: 600 });
timer.getRemaining(); // whole seconds left, or null when it isn't running
timer.stop();
```

## Files

- `index.js`: the public API.
- `core.js`: the settings check, the countdown and its m:ss display. Pure: time comes in as a parameter.
- `web.js`: `start(sdk, settings)`, which shows the countdown and ticks every 250 ms.
- `timer.css`: the timer's styles.
