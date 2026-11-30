# Hand: requirements

The hand component (`sdk/hand/`) turns the player's hand in front of the camera into gestures: tap, hold, use and release. It loads MediaPipe Hand Landmarker from `vendor/mediapipe/` only when hand input is turned on, classifies the 21 landmarks in pure code, shows a hand marker and reports events to the app.

Out of scope: touch and mouse input (they stay in the space component, and hand never blocks them), recording real hand samples (tests use synthetic fixtures), and wiring into `sdk/index.js` (described in `integration-notes.md`).

## 1. Load only when needed

**User story:** As a player, I want hand tracking to load only when I turn it on, so the page starts fast and the camera is never on without my say.

1.1 WHEN a page loads THEN the SDK SHALL NOT load MediaPipe, the model or the camera.

1.2 WHEN `start()` is called on a phone (coarse pointer) THEN the SDK SHALL load `vendor/mediapipe/vision_bundle.mjs`, its WebAssembly files and `hand_landmarker.task` from the site, and open the rear camera (`facingMode: environment`).

1.3 WHEN `start()` is called on a desktop without `{ optIn: true }` THEN the SDK SHALL load nothing, leave the webcam off, and resolve `false`.

1.4 WHEN `start({ optIn: true })` is called on a desktop THEN the SDK SHALL open the webcam and treat its image as mirrored.

1.5 WHEN `start()` is called while hand input is already loading or running THEN the SDK SHALL reuse the same load and camera.

1.6 WHEN MediaPipe, the model or the camera fails to start THEN `start()` SHALL reject with an error that says what went wrong and how to fix it, and touch and mouse SHALL keep working.

1.7 WHEN the GPU option fails to start THEN the SDK SHALL retry once on the CPU.

## 2. Detection

**User story:** As a player on a mid-range phone, I want hand tracking to stay smooth and private.

2.1 WHILE the camera runs THEN the SDK SHALL run detection for one hand (`numHands: 1`) on `requestAnimationFrame`, at most 30 times a second.

2.2 WHEN the video frame hasn't changed since the last detection THEN the SDK SHALL skip detection for that frame.

2.3 The SDK SHALL never show the camera image on screen, store it or send it.

2.4 WHEN the tab is hidden THEN the SDK SHALL stop the camera, and WHEN the tab is shown again while hand input is on THEN the SDK SHALL restart it.

2.5 WHEN `stop()` is called THEN the SDK SHALL stop the camera and the detection loop.

## 3. Measures and state

**User story:** As a developer, I want simple hand values, so I can react to the hand without computer-vision code.

3.1 WHEN a hand is detected THEN the SDK SHALL compute the pinch ratio as the distance from the thumb tip (landmark 4) to the index tip (8), divided by the hand size, the distance from the wrist (0) to the middle finger base (9), with x scaled by the video's width-to-height ratio, and SHALL report `pinch` as `clamp((0.40 - ratio) / (0.40 - 0.25), 0, 1)`: from 0 to 1, high when pinched, 1 at or below the pinch threshold and 0 at or above the release threshold.

3.2 WHEN a hand is detected THEN the SDK SHALL compute `wristTurn` as the angle in radians of the line from the index base (5) to the pinky base (17), smoothed over time.

3.3 WHEN a hand is detected THEN the SDK SHALL compute `point` as the middle of the thumb tip and the index tip, in 0..1 screen space, with x mirrored (`1 - x`) for a mirrored webcam.

3.4 WHEN `getState()` is called THEN the SDK SHALL return `{ visible, pinch, point, wristTurn }`, and while no hand is visible it SHALL return `{ visible: false, pinch: null, point: null, wristTurn: null }`.

## 4. Gestures

**User story:** As a player, I want to select, pick up, use and let go of objects with my hand.

4.1 WHEN the pinch ratio falls below 0.25 THEN the SDK SHALL count the hand as pinched, WHEN it rises above 0.40 THEN the SDK SHALL count it as open, and between the two it SHALL keep the previous state.

4.2 WHEN a pinch opens less than 300 ms after it started and the point moved less than 8 px during it THEN the SDK SHALL emit `hand:tapped` once.

4.3 WHEN a pinch has been kept for 300 ms THEN the SDK SHALL emit `hand:held` once.

4.4 WHILE a pinch is held, WHEN `wristTurn` has changed by more than 25° since the hold began or since the last `hand:used` THEN the SDK SHALL emit `hand:used` with the signed turn in radians.

4.5 WHEN a held pinch opens THEN the SDK SHALL emit `hand:released` once. Released means letting go of a held pinch, so a quick pinch emits `hand:tapped` and no `hand:released`.

4.6 WHEN no hand has been seen for 500 ms after one was visible THEN the SDK SHALL emit `hand:lost` once and reset the pinch.

4.7 WHEN any of these happen THEN the SDK SHALL emit no gesture events: an open hand moving and turning; a pinch that moves 8 px or more and opens before 300 ms; a hand whose pinch ratio stays between 0.25 and 0.40; a missed detection shorter than 500 ms during a hold.

4.8 WHEN the SDK emits `hand:tapped`, `hand:held`, `hand:used` or `hand:released` THEN the event detail SHALL include the `point`.

## 5. Hand marker

**User story:** As a player, I want to see where my hand points and whether it is pinching or holding.

5.1 WHILE a hand is visible THEN the SDK SHALL show a small round element with class `tv-hand-marker` at the point, styled only through `element.style`.

5.2 WHEN the hand is open THEN the marker SHALL be a ring, WHEN it is pinched THEN the marker SHALL be filled, and WHEN it is held THEN the marker SHALL be filled, larger and circled by a second ring, so each state differs in shape as well as color.

5.3 WHEN the hand is lost or the camera stops THEN the marker SHALL fade out.

5.4 The marker SHALL ignore pointer events and be hidden from screen readers, so it never blocks touch or mouse.

## 6. Low-light tip

**User story:** As a player in a dim room, I want to know why my hand isn't tracked.

6.1 WHEN the camera has run for 3 s with no hand, counted from `start()` or from the last time a hand was seen, THEN the SDK SHALL emit `hint:shown` with `kind: 'camera'` and the text "More light helps hand tracking. Touch and mouse always work.", at most once per `start()`.

## 7. Vendor files

**User story:** As a maintainer, I want pinned, verified MediaPipe files served from our own site.

7.1 The SDK SHALL load MediaPipe only from `vendor/mediapipe/`, which holds `vision_bundle.mjs`, the `wasm/` files it loads, `hand_landmarker.task`, the `LICENSE` and a `README.md`.

7.2 WHEN the package is downloaded THEN its integrity SHALL match the npm registry before any file is copied.

7.3 The vendor README SHALL record each file's size and sha256, and a test SHALL fail WHEN any of them changes.

## 8. Fixtures and tests

**User story:** As a developer, I want gesture tests that run in Node without a camera.

8.1 Synthetic landmark fixtures SHALL live in `tests/fixtures/hand-*.synthetic.json` with `"source": "synthetic"`, made by a seeded script, and WHEN the script runs again THEN it SHALL produce identical files.

8.2 Tests SHALL cover the measures, each gesture, the cases in 4.7 that must not trigger, `hand:lost`, the low-light tip and the vendor pins.
