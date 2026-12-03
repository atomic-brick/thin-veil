# sdk/orientation

Looking around. The player looks around the virtual space by moving the phone. On desktop, dragging with the mouse looks around. On phones, dragging with a finger does too, in seated play. The arrow keys look around as well.

## Use

```js
import { createOrientation } from './orientation/index.js';

const orientation = createOrientation({ events, settings, element: canvas });
await orientation.start();

// Each frame:
const rotation = orientation.getRotation(); // { x, y, z, w }. After calibration, -Z is forward and +Y is up.
const heading = orientation.getHeading(); // yaw in radians, in (-π, π]. Positive is turned left.
```

- `requestPermission()`: asks for motion permission, for orientation and motion together, so steps needs no second prompt. iOS allows it only during a tap, so call it directly in the button's click handler. Resolves to `'granted'`, `'denied'` or `'not-needed'`. Calibration calls it for you.
- `ready()`: resolves to `'available'` or `'missing'` once the sensor status is known. `getSensorStatus()` also gives `'waiting'` before that.
- `recenter()`: makes the current view forward and level. Calibration calls it.
- `getCompassSample()` and `setHeadingCorrection(radians)`: for calibration's compass drift helper. Orientation reads the compass (`webkitCompassHeading` on iOS, `deviceorientationabsolute` on Android), and calibration decides the correction.
- `stop()`: removes every listener and timer.

## What drives the view

- **Motion sensors on, seated play off:** the phone. Dragging and the arrow keys do nothing.
- **Motion sensors on, seated play on:** the phone, plus a turn from dragging and the Left and Right arrows.
- **No motion sensors, or not known yet:** dragging and all four arrow keys turn and tilt the view, up to 85° up or down.

`createOrientation({ shouldLook })` takes a function that is asked when a press starts. If it returns false, the press is not a drag to look. `sdk/index.js` returns false for a press on an object to twist or pull, so dragging that object doesn't also turn the view.

Dragging moves the view as if grabbing the space, and starts only after the pointer moves 8 px, so taps stay taps. A held arrow key turns at 90° per second. Arrow keys are ignored with Alt, Ctrl or Meta, and while a text field, select, slider or another control that uses them has focus. Seated play starts from `settings.seated` and follows `ui:setting-changed` with `{ name: 'seated', value }`.

The phone's rotation is lightly smoothed, with a 40 ms time constant. Dragging and the keys aren't smoothed.

## Files

- `index.js`: the public API.
- `web.js`: `createOrientation()`, the browser code: sensor listeners, permission, dragging, keys and the getters.
- `core/`: the pure logic, tested in `tests/orientation-*.test.mjs`:
  - `math.js`: quaternion helpers
  - `device.js`: the rotation from a `deviceorientation` reading
  - `reference.js`: recording and applying forward and level
  - `smoothing.js`: light smoothing
  - `look.js`: dragging, the arrow keys and what drives the view
  - `sensors.js`: whether the motion sensors work
  - `compass.js`: compass headings for the drift helper
