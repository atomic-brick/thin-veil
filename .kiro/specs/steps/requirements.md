# Steps: requirements

Walking, for apps where the player moves around the virtual space. Real steps, detected from the phone's accelerometer, move the player forward the way they're facing. Seated and desktop players walk with a hold-to-walk button and the WASD keys. The player never leaves the bounds or walks through a wall.

The component follows the shared contracts. It gets the event bus as `options.events`, the heading as `options.getHeading()` and the player's settings as `options.settings`. `sdk/steps/web.js` exports `createMovement(options)`, which returns `start()`, `stop()` and `getPosition()`. It emits `steps:taken` with `{ count, source }`, where `source` is `'sensor'`, `'button'` or `'keys'`.

Out of scope: asking for the motion permission (the Calibrate tap does that), the recorder page, reacting to calibration events, and walk settings in `scene.js`.

## 1. Counting real steps

**User story:** As a player holding the phone in front of me, I want each real step I take to count, so that I can walk through the space by walking in my room.

1.1 WHEN the step detector gets a motion sample (time in ms, and `accelerationIncludingGravity` x, y and z in m/s²) THEN the SDK SHALL compare the smoothed magnitude of the acceleration with a baseline that slowly follows gravity, so how the phone is held doesn't matter.
1.2 WHEN the smoothed magnitude rises more than `peakThreshold` (1.0 m/s²) above the baseline, and it has dipped more than `valleyThreshold` (0.5 m/s²) below the baseline since the last peak, THEN the SDK SHALL treat the peak as a step.
1.3 WHEN a peak comes less than `minStepMs` (300 ms) after the previous step THEN the SDK SHALL ignore it.
1.4 WHEN a step starts a new walk, because it's the first or comes more than `maxStepMs` (2000 ms) after the previous step, THEN the SDK SHALL hold it until `confirmSteps` (2) steps have come in a row, each within `maxStepMs` of the one before, and then count all of them. A held step that is never confirmed SHALL NOT count.
1.5 WHEN a sample has a missing or non-numeric value THEN the SDK SHALL skip it. WHEN time goes backwards or the gap between samples is longer than `maxGapMs` (500 ms) THEN the SDK SHALL restart detection from that sample without counting a step.
1.6 WHEN the same samples are replayed THEN the SDK SHALL count exactly the same steps, because the detector takes time only from the samples.
1.7 WHEN the recorded-style fixtures are replayed THEN the SDK SHALL count 10 steps, give or take one, for the 10-step walk, and 0 steps for standing still and for turning in place. The fixtures stay synthetic (`.synthetic.json`, `"source": "synthetic"`) until real ones are recorded.
1.8 WHEN the 10-step walk is replayed with every axis flipped, as some phones report it, or at half the sample rate THEN the SDK SHALL still count 10 steps, give or take one.
1.9 WHEN `options.detector` sets any of these values THEN the SDK SHALL use it instead of the default.

## 2. Moving by real steps

**User story:** As a player, I want each step to move me forward the way I'm facing, so that the virtual space moves with me.

2.1 WHEN a step is counted THEN the SDK SHALL move the player `stepLength` (0.6 m) along the heading that `options.getHeading()` returns at that moment, spread over `stepSeconds` (0.3 s) so the view glides instead of jumping.
2.2 The SDK SHALL treat heading 0 as the calibrated forward (−Z) and a positive heading as turned to the left (counter-clockwise seen from above), as Three.js does for a rotation about +Y. Forward is then (−sin h, −cos h) in x and z.
2.3 WHEN a step is counted THEN the SDK SHALL emit `steps:taken` with `{ count, source: 'sensor' }`, where `count` is the number of steps since the movement was created.
2.4 WHILE seated play is on, the SDK SHALL ignore real steps.

## 3. Walking with the button and keys

**User story:** As a seated or desktop player, or one whose phone sends no motion data, I want to walk with a button or the keyboard, so that I can still play.

3.1 WHEN seated play is on, or real steps are switched off, or no motion reading arrives within 1 s of starting to listen THEN the SDK SHALL show a hold-to-walk button. Otherwise it SHALL hide it.
3.2 WHILE the hold-to-walk button is pressed, with a finger, mouse or pen, or with Space or Enter while it has focus, the SDK SHALL move the player forward along the heading at `walkSpeed` (1.2 m/s), and stop when it's released.
3.3 WHILE W, A, S or D is held, the SDK SHALL move the player forward, left, back or right relative to the heading at `walkSpeed`, no faster on diagonals. The arrow keys stay with orientation, for looking around.
3.4 WHEN Ctrl, Alt or Meta is held, or the key goes to a text field THEN the SDK SHALL ignore WASD.
3.5 WHEN the window loses focus or the page is hidden THEN the SDK SHALL stop walking by button and keys.
3.6 WHEN the player has walked one more `stepLength` with the button or keys THEN the SDK SHALL emit `steps:taken` with the next count and `source: 'button'` or `source: 'keys'`, so apps get the same events in seated play and a session report can tell real walking from seated walking. WHILE a WASD key and the button are both held, the source SHALL be `'keys'`.
3.7 The hold-to-walk button SHALL be a real `<button>` with the class `tv-walk-button`, the visible text "Hold to walk", text of at least 16 px, contrast of at least 4.5:1 and a size of at least 44 × 44 px. The SDK SHALL style it only through `element.style` properties, never a `style` attribute or `setAttribute('style', ...)`, because the CSP blocks those. Pressing it SHALL NOT scroll the page, select text, open a context menu or start drag to look.
3.8 WHEN `ui:setting-changed` arrives with `name: 'seated'` THEN the SDK SHALL apply the new value to real steps and the button.

## 4. Staying inside the bounds

**User story:** As a player, I want walls to stop me, so that I never walk out of the space or through a wall.

4.1 WHEN `options.bounds.area` is set THEN the SDK SHALL keep the player inside that rectangle, at least `radius` (0.3 m) from its edges, including a start position outside it.
4.2 WHEN the player moves toward a rectangle in `options.bounds.walls` THEN the SDK SHALL stop them `radius` away from it, and slide them along it when they move at an angle. No single move SHALL pass through a wall, however long it is.
4.3 WHEN the player starts inside a wall rectangle THEN the SDK SHALL let them walk out of it.
4.4 WHEN a rectangle in `options.bounds` has a missing, non-numeric or reversed edge THEN `createMovement` SHALL throw an error that names the field, such as `bounds.walls[2].maxX`, and says how to fix it.

## 5. Switching off real steps

**User story:** As the team, I want walking by real steps to switch off with one option, because it's cut 6 in the cut order.

5.1 WHEN `options.realSteps` is `false` THEN the SDK SHALL NOT listen to `devicemotion`, SHALL always show the hold-to-walk button, and SHALL keep the keys working.

## 6. Component shape

**User story:** As the developer wiring the SDK together, I want movement to follow the shared contracts, so that it plugs into `sdk/index.js` without changes elsewhere.

6.1 `sdk/steps/web.js` SHALL export `createMovement(options)`, returning `{ start, stop, getPosition }`, and `sdk/steps/index.js` SHALL re-export it.
6.2 WHEN `start()` is called THEN the SDK SHALL start listening and return a Promise. Calling it again while started SHALL do nothing more.
6.3 WHEN `stop()` is called THEN the SDK SHALL remove every listener, the frame loop and the button, and keep the position and count for the next `start()`.
6.4 WHEN `getPosition()` is called THEN the SDK SHALL return `{ x, z }` in metres, as a new object each time.
6.5 WHEN `options.events` or `options.getHeading` is missing THEN `createMovement` SHALL throw an error that names the option and where it comes from.
6.6 The detection and movement logic SHALL live in pure code (`core/detector.js` and `core/walk.js`) with JSDoc types and tests in `tests/steps-*.test.mjs`. The component SHALL have no npm dependencies and SHALL NOT import other components.
