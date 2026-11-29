# sdk/calibration

Sets "forward", "level" and the center of the virtual space.

The player stands in the center of their real room and taps Calibrate, or holds still for 2 seconds. Using the gyroscope and motion sensors, calibration records the current heading as forward and the current tilt as level. The center is the player's position by their word; it isn't measured. Recalibrating resets drift at any time. The compass is optional and only helps with drift.

Planned files: `index.js` (public API), `core.js` (pure logic) and `web.js` (browser code).

Not built yet.
