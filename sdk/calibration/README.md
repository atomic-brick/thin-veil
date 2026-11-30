# sdk/calibration

Sets "forward", "level" and the center of the virtual space.

The player stands in the center of their real room and taps Calibrate. Using the gyroscope and motion sensors, calibration records the current heading as forward and the current tilt as level. The center is the player's position by their word; it isn't measured. Recalibrating resets drift at any time, and the compass, when there is one, helps with drift in between. Hold-still calibration isn't built: it's cut 2 in product.md.

## Use

```js
import { createCalibration } from './calibration/index.js';

const calibration = createCalibration({ orientation, events });

calibrateButton.addEventListener('click', async () => {
  // Call calibrate() directly in the tap, before any await: iOS asks for motion permission only during a tap.
  const { permission, sensors, recalibrated } = await calibration.calibrate();
});
```

- `calibrate()` asks for motion permission, waits until orientation knows whether the sensors work, then makes the current view forward and level. It resolves to `{ permission, sensors, recalibrated }`, where `permission` is `'granted'`, `'denied'` or `'not-needed'`, and `sensors` is true when the motion sensors drive the view.
- The first calibration emits `calibration:completed`, and every later one emits `calibration:reset`. Both carry `{ sensors }`.
- Without sensors, calibrating makes the current seated view forward and level.
- `isCalibrated()` is true once a calibration has completed.

## Compass drift helper

Optional, and cut 2 in product.md. When the phone has a compass, calibration notes how the compass heading and the gyroscope's heading differ. If that difference changes later, the gyroscope has drifted, and the view turns back toward the compass by at most 1° per second. Readings more than 20° off, as near metal or speakers, are ignored, and so are readings while the view is tilted more than 30° from level. Recalibrating clears the correction. Without a compass, nothing changes. `start()` begins checking for compass readings 4 times a second, and `stop()` ends it.

Calibration gets the orientation component as `options.orientation` and doesn't import it. The rotation math is in `sdk/orientation/core/reference.js`.

## Files

- `index.js`: the public API.
- `web.js`: `createCalibration()`, the browser code.
- `core.js`: the pure logic: which event each calibration emits, what it reports, and the compass drift step. Tested in `tests/calibration-*.test.mjs`.
