# sdk/addons/timer

An optional addon: a countdown and a deadline, such as the escape room's time limit.

An app switches it on in `scene.js`, with the time limit in seconds. Like every addon, it exports `start(sdk, settings)` and uses only the SDK's public API: `sdk.events` and `sdk.settings`.

- The countdown starts when the player first calibrates (`calibration:completed`), and shows the time left as minutes and seconds in the top-left corner.
- When time runs out, it emits `game:ended { result: 'timeout' }`, once.
- It stops at `game:ended`, and the next `scene:loaded` starts a new full countdown.
- In calm mode it's hidden and never ends the game, so the player can't lose. Turning calm mode on during play (`ui:setting-changed`) stops it for good.
- Under a minute left, its border gets thicker as well as changing color. Nothing flashes.

```js
const timer = await start(sdk, { seconds: 600 });
timer.getRemaining(); // whole seconds left, or null when it isn't running
timer.stop();
```

## Files

- `index.js`: the public API.
- `core.js`: the settings check, the countdown and its m:ss display. Pure: time comes in as a parameter.
- `web.js`: `start(sdk, settings)`, which shows the countdown and ticks every 250 ms.
- `timer.css`: the timer's styles.
