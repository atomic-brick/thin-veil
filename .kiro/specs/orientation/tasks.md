# Orientation and calibration: tasks

One task per commit, with its box ticked in that commit. Each task that adds pure code adds its tests in the same commit, and `npm test` and `npm run check` pass before each push.

- [x] 1. Quaternion helpers and the rotation from the phone
  - `sdk/orientation/core/math.js`: multiply, normalize, axis-angle, slerp, YXZ yaw and pitch, rotate a vector
  - `sdk/orientation/core/device.js`: alpha, beta, gamma and the screen angle to a camera rotation
  - `tests/orientation-math.test.mjs`: the helpers
  - `tests/orientation-device.test.mjs`: upright looks horizontal, flat looks down, alpha turns left, equivalent angle sets match, screen angle
  - Covers 3.1, 3.2, 3.3, 3.4

- [x] 2. Calibration math: record and apply forward and level
  - `sdk/orientation/core/reference.js`
  - `tests/orientation-reference.test.mjs`: identity at the calibration pose, turning in place stays level, tilting, roll kept, flat-phone pose, recalibrating after drift
  - Covers 4.2, 4.3, 4.4, 4.5

- [x] 3. Light smoothing
  - `sdk/orientation/core/smoothing.js`
  - `tests/orientation-smoothing.test.mjs`: first reading, convergence, same result at 30 and 60 readings per second, shortest path, snap after a gap, smoothing off
  - Covers 5.1, 5.2, 5.3

- [x] 4. Seated look: drag, arrow keys and look modes
  - `sdk/orientation/core/look.js`
  - `tests/orientation-look.test.mjs`: drag and key directions, tilt limit, 8 px threshold, Left/Right only with sensors, nothing when seated is off, ignored keys and targets, the 100 ms cap, recentering
  - Covers 4.6, 5.4, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6

- [x] 5. Sensor status
  - `sdk/orientation/core/sensors.js`
  - `tests/orientation-sensors.test.mjs`: available, missing after 1000 ms, missing at once when denied or unsupported, waiting for permission, null readings ignored, a late check
  - Covers 2.1, 2.2, 2.3, 2.4, 2.5, 2.7

- [x] 6. createOrientation
  - `sdk/orientation/web.js`, `sdk/orientation/index.js`, `sdk/orientation/README.md`
  - Permission in the tap, sensor listeners and the status timer, drag on `options.element`, keys on `window`, the seated setting and `ui:setting-changed`, getters, `stop()` cleanup
  - Covers 1.1, 1.2, 1.3, 1.4, 2.6, 6.7, 6.8, 7.1, 7.3

- [x] 7. Calibration state and events
  - `sdk/calibration/core.js`
  - `tests/calibration-state.test.mjs`: first calibration gives `calibration:completed`, later ones give `calibration:reset`, the `{ sensors }` detail and the result object
  - Covers 4.7, 4.8, 4.9

- [x] 8. createCalibration
  - `sdk/calibration/web.js`, `sdk/calibration/index.js`, `sdk/calibration/README.md`
  - `calibrate()`: permission first, inside the tap, then `ready()`, `recenter()` and the event
  - Covers 4.1, 4.9, 7.2, 7.3

- [x] 9. Compass drift helper (optional, cut 2 in product.md)
  - Pure drift correction in `sdk/calibration/core.js`, and the polling in `sdk/calibration/web.js`
  - The compass listeners in `sdk/orientation/web.js`, with pure heading conversions in `sdk/orientation/core/compass.js`, since calibration can't import orientation
  - `tests/calibration-compass.test.mjs`: synthetic drift is corrected at 1° per second at most, jumps over 20° are ignored, no compass changes nothing, recalibrating clears it
  - `tests/orientation-compass.test.mjs`: iOS and Android headings agree, accuracy and tilt limits
  - Covers 8.1, 8.2, 8.3, 8.4

- [x] 10. Integration notes
  - `.kiro/specs/orientation/integration-notes.md`: wiring for `sdk/index.js`, what other components get (heading convention, event details, drag threshold), pure helpers to move to `sdk/shared/math.js`, steering conflicts, the device checklist and Kiro usage
  - Covers 7.4
