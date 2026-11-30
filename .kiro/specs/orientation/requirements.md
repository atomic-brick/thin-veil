# Orientation and calibration: requirements

## Introduction

This spec covers two SDK components, `sdk/orientation/` and `sdk/calibration/`. Together they let the player look around the virtual space by moving the phone, or by dragging and pressing the arrow keys when playing seated or when the motion sensors are missing. Calibration makes the player's current heading the scene's forward and the current tilt level, and can be repeated at any time.

Conventions used below:

- **Rotation:** a quaternion `{ x, y, z, w }` for the camera, in a right-handed world with +Y up. After calibration, the identity rotation looks along −Z (forward) with +Y up.
- **Heading:** yaw in radians, in (−π, π]. 0 is calibrated forward (−Z), and positive means turned left (counter-clockwise seen from above, the right-hand rule about +Y). Walking forward moves by (−sin h, −cos h) in (x, z).
- **Time:** pure code takes time in milliseconds as a parameter and never reads the clock.

Out of scope for this spec: hold-still calibration (product.md, cut 2), the screens and messages (ui), sound, rendering the camera (space), walking (steps), and changes to `sdk/index.js`, which go in `integration-notes.md`.

## Requirements

### Requirement 1: Motion permission

**User story:** As a player on an iPhone, I want the permission prompt to appear when I tap Calibrate or Start, so that looking around with the phone works.

1. WHEN the app calls `orientation.requestPermission()` inside a tap AND the browser has `DeviceOrientationEvent.requestPermission` THEN the SDK SHALL request orientation and motion permission in that same tap, before anything is awaited, and resolve to `'granted'` or `'denied'`.
2. WHEN the browser has no permission request function THEN the SDK SHALL resolve to `'not-needed'` without prompting.
3. WHEN the permission request is rejected, for example because it wasn't called during a tap THEN the SDK SHALL resolve to `'denied'` and log a console warning that says to call it directly in the button's click handler.
4. WHEN permission was already granted THEN the SDK SHALL resolve to `'granted'` again without a new prompt.

### Requirement 2: Sensor readings and missing sensors

**User story:** As a player whose browser has no motion sensors, I want seated controls to turn on by themselves, so that I can still play.

1. WHEN a `deviceorientation` reading with numeric alpha, beta and gamma arrives THEN the SDK SHALL mark the sensors as available.
2. WHEN no such reading arrives within 1000 ms after permission is granted or not needed THEN the SDK SHALL mark the sensors as missing.
3. WHEN permission is denied, or the browser has no `DeviceOrientationEvent` THEN the SDK SHALL mark the sensors as missing at once.
4. WHILE permission is still needed and not yet answered THEN the SDK SHALL keep the sensor status as waiting, and not mark the sensors as missing.
5. WHEN readings with null values arrive, as desktop Chrome sends THEN the SDK SHALL not count them as readings.
6. WHEN the app calls `orientation.ready()` THEN the SDK SHALL return a promise that resolves to `'available'` or `'missing'` once the status is known.
7. WHEN the 1000 ms check runs more than 100 ms late, as when the page is busy loading THEN the SDK SHALL wait 250 ms more, once, so readings queued behind the check still count.

### Requirement 3: Rotation from the phone

**User story:** As a player holding the phone upright in portrait, I want the view to follow the phone, so that the phone is a window into the space.

1. WHEN a reading arrives THEN the SDK SHALL turn alpha, beta and gamma into a camera rotation that looks out of the back of the phone, with the top edge of the phone as up.
2. WHEN the phone is upright (beta 90°, gamma 0°) THEN the rotation SHALL look horizontally, and WHEN it lies flat with the screen up (beta 0°) THEN the rotation SHALL look straight down.
3. WHEN two readings describe the same physical pose with different angles, as happens around upright THEN the SDK SHALL produce the same rotation.
4. WHEN the screen is rotated (screen orientation angle) THEN the SDK SHALL turn the rotation about the view axis to match, so the horizon stays correct.

### Requirement 4: Calibration

**User story:** As a player standing in the center of my room, I want my current heading to become forward and my current tilt to become level, so that the space starts in front of me however I hold the phone.

1. WHEN the app calls `calibration.calibrate()` inside a tap THEN the SDK SHALL request permission first (Requirement 1), wait until the sensor status is known, and then record the current pose.
2. WHEN calibration records a pose THEN the rotation at that pose SHALL look along −Z with +Y up, and the heading SHALL be 0.
3. WHEN the player turns in place after calibrating THEN the heading SHALL change by the same angle, and the view SHALL stay level.
4. WHEN the player tilts the phone up or down after calibrating THEN the view SHALL tilt by the same angle from level.
5. WHEN the phone is rolled sideways at calibration THEN the SDK SHALL keep that roll, so the horizon stays true to gravity. Only the forward-and-back tilt becomes level.
6. WHEN calibration happens without sensors THEN the SDK SHALL make the current seated view forward and level.
7. WHEN the first calibration completes THEN the SDK SHALL emit `calibration:completed` with `{ sensors }`, where `sensors` is true when the motion sensors drive the view.
8. WHEN the app calls `calibrate()` again (recalibrate, at any time) THEN the SDK SHALL record the current pose again, which removes drift, and emit `calibration:reset` with `{ sensors }`.
9. WHEN `calibrate()` finishes THEN its promise SHALL resolve to `{ permission, sensors, recalibrated }`, so the ui can show the right message.

### Requirement 5: Light smoothing

**User story:** As a player, I want the view to be steady without feeling slow.

1. WHEN readings arrive THEN the SDK SHALL smooth the rotation along the shortest path, with a time constant of 40 ms, so that the result doesn't depend on the reading rate.
2. WHEN the first reading arrives, or the gap since the last reading is over 500 ms THEN the SDK SHALL use the new reading directly.
3. WHEN smoothing is set to 0 in the options THEN the SDK SHALL use each reading directly.
4. Dragging and the arrow keys SHALL not be smoothed.

### Requirement 6: Seated look

**User story:** As a seated player, or a player on a desktop or in a browser without sensors, I want to look around by dragging or with the arrow keys.

1. WHILE the sensors are missing or not yet known THEN dragging and the arrow keys SHALL turn the view left and right and tilt it up and down, with the tilt limited to 85° up or down.
2. WHILE seated play is on AND the sensors are available THEN the phone SHALL keep driving the view, and dragging and the Left and Right arrow keys SHALL add a turn on top of it.
3. WHILE seated play is off AND the sensors are available THEN dragging and the arrow keys SHALL not change the view.
4. WHEN the player drags THEN the view SHALL follow the finger or mouse as if grabbing the space: dragging right turns left, and dragging down tilts up. The drag starts only after the pointer moves 8 px, so taps stay taps.
5. WHILE an arrow key is held THEN the view SHALL turn or tilt at 90° per second.
6. WHEN an arrow key is pressed while a text field, select, slider or another control that uses arrow keys has focus, or with Alt, Ctrl or Meta held THEN the SDK SHALL ignore it.
7. WHEN the window loses focus THEN the SDK SHALL release held keys and end the drag.
8. WHEN `ui:setting-changed` arrives with `{ name: 'seated', value }` THEN the SDK SHALL turn seated play on or off. The starting value comes from `options.settings.seated`.

### Requirement 7: Component contract

**User story:** As the developer wiring the SDK together, I want both components to follow the shared contracts.

1. `createOrientation(options)` SHALL return `start()`, which returns a promise, `stop()`, `getRotation()`, `getHeading()`, `getSensorStatus()`, `ready()`, `requestPermission()` and `recenter()`.
2. `createCalibration(options)` SHALL return `start()`, which returns a promise, `stop()`, `calibrate()` and `isCalibrated()`. It receives the orientation object as `options.orientation` and the events bus as `options.events`.
3. WHEN `stop()` is called THEN the component SHALL remove every listener it added and unsubscribe from the events bus.
4. The pure logic SHALL live in `core.js` or `core/` files, take time as a parameter, and be covered by tests in `tests/orientation-*.test.mjs` and `tests/calibration-*.test.mjs`.

### Requirement 8: Compass drift helper (optional, cut 2)

**User story:** As a player in a long session, I want the view to stay aligned with my room, so that forward doesn't slowly drift away.

1. WHEN the browser reports a compass heading (`webkitCompassHeading` with an accuracy of 25° or better on iOS, or `deviceorientationabsolute` on Android) THEN the SDK SHALL correct the heading toward the compass by at most 1° per second.
2. WHEN the compass disagrees with the expected heading by more than 20°, as near metal or speakers THEN the SDK SHALL ignore that reading.
3. WHEN there is no compass THEN calibration and looking around SHALL work exactly as without this helper.
4. WHEN the player recalibrates THEN the SDK SHALL clear the correction.
