# Orientation and calibration: design

## Split between the two components

- **orientation** owns the sensors and everything per frame: the permission request, the sensor status, the rotation from `deviceorientation`, smoothing, the seated look, and applying the calibration. It emits no events.
- **calibration** decides when forward and level are recorded and tells the rest of the SDK: `calibrate()` runs the permission, start and record steps in order, and emits `calibration:completed` the first time and `calibration:reset` after each recalibration. It also holds the optional compass drift helper.

Calibration never imports orientation. `sdk/index.js` creates orientation first and passes it in as `options.orientation`. All rotation math lives in orientation's pure files, so nothing is duplicated between the two folders.

## Files

```
sdk/orientation/
  index.js          re-exports createOrientation (public API)
  web.js            createOrientation: listeners, permission, drag, keys, getters
  core/math.js      quaternion helpers: multiply, axis-angle, slerp, yaw and pitch
  core/device.js    alpha, beta, gamma and the screen angle to a camera rotation
  core/reference.js record and apply forward and level
  core/smoothing.js light smoothing
  core/look.js      seated look: drag, arrow keys, look modes
  core/sensors.js   sensor status: waiting, available, missing
sdk/calibration/
  index.js          re-exports createCalibration
  web.js            createCalibration: calibrate(), events, compass listeners
  core.js           calibration state, event names and details, compass drift
```

Orientation uses a `core/` folder because its pure code would pass 300 lines in one file (structure.md).

## Rotation from the phone

The camera rotation is the standard one used by three.js `DeviceOrientationControls`:

`q = euler(beta, alpha, −gamma, 'YXZ') × rotX(−90°) × rotZ(−screenAngle)`

The Euler step turns the W3C angles (Z-X'-Y'') into a +Y-up world, `rotX(−90°)` makes the camera look out of the back of the phone instead of out of its top, and `rotZ` follows the screen orientation. Working in quaternions avoids the jumps in alpha and gamma when the phone is upright, where the W3C angles have gimbal lock.

## Calibration math

Recording measures the tilt `t0` of the phone about its own side-to-side axis, from the direction of gravity seen from the phone, so a sideways roll isn't counted as tilt. It then takes the heading `y0` of the view with that tilt removed. Applying it gives:

`calibrated = rotY(−y0) × q × rotX(−t0)`

- `rotY(−y0)` turns the world, so the current heading becomes forward.
- `rotX(−t0)` acts in the phone's own frame, like a camera mounted on the phone at an angle. The calibration tilt becomes level, and the horizon stays level as the player turns, which wouldn't be true if the tilt were removed in the world frame.
- Roll isn't removed. Neither turn moves the phone's right edge up or down, so the horizon always follows gravity.

Without sensors, recording sets the seated yaw and pitch back to 0. Recalibrating records again, which also clears drift and the compass correction.

## Per frame

`getRotation()` returns `seatedYaw × calibrated(smoothed sensor rotation)`, or `rotY(yaw) × rotX(pitch)` from the seated look when there are no sensors. `getHeading()` is the yaw of that rotation. Both getters first advance the arrow keys by the time since the last call, capped at 100 ms, using `performance.now()` in `web.js` and passing the time to the pure code.

Smoothing slerps toward each new reading with `t = 1 − exp(−dt / 40 ms)`, which gives the same result for any reading rate. It snaps after a gap over 500 ms.

## Seated look

- Look modes: `sensors` (phone only), `sensors+seated` (phone, plus drag and Left/Right turning), `seated` (drag and all four arrows, when the sensors are missing or not yet known).
- Drag uses Pointer Events on `options.element` (the space's canvas), with `touch-action: none` set from JavaScript and pointer capture once the drag passes 8 px. It turns 0.005 rad per CSS pixel, as if grabbing the space.
- Keys are tracked on `window` with `keydown` and `keyup`. A pure helper decides which keys count, so controls that use arrow keys keep them.

## Sensor status

A small pure state machine: `waiting` until permission is answered or not needed, then `available` on the first valid reading, or `missing` after 1000 ms without one, or at once if permission is denied. `web.js` sets a timer for the deadline. If the timer runs more than 100 ms late, the page was busy and readings may be queued behind it, so the first late check waits 250 ms more. Once known, the status doesn't change until `stop()`.

## Compass drift helper (optional)

At calibration, it stores the difference between the compass heading and the sensor heading. Later, the drift is how far that difference has moved. The correction moves toward the drift by at most 1° per second, and readings that jump more than 20° are ignored. iOS gives `webkitCompassHeading`, clockwise in degrees, which is turned into the SDK's counter-clockwise radians. Android gives `deviceorientationabsolute`, which goes through the same rotation math as the normal readings.

Orientation reads the compass, because it already has the sensor listeners and the rotation math, and calibration can't import it (`core/compass.js`). It pairs each compass heading with the phone's own heading at that moment, only while the view is within 30° of level, where headings are steady. Calibration's `web.js` polls that pair 4 times a second, runs the pure drift step in its `core.js`, and passes the correction back with `orientation.setHeadingCorrection()`.

## Testing

Pure files are tested in Node with `node:test`: known poses, equivalent angle sets, calibrate-then-turn, tilt and roll, smoothing at different rates, drag and key directions, sensor timeouts and denial, the event sequence, and synthetic compass drift. `web.js` can't be imported by tests (structure.md), so it's checked by `npm run check`, a smoke run in Node with stubbed browser objects that isn't committed, and the device checklist in `integration-notes.md`.
