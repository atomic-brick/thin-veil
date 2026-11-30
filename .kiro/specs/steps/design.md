# Steps: design

## Files
- Pure code, in a `core/` folder from the start, because it comes to more than the 300 lines structure.md allows in one `core.js`:
  - `sdk/steps/core/detector.js`: the step detector.
  - `sdk/steps/core/walk.js`: heading vectors, bounds and collisions, the walker that turns steps and button or key input into a position, the key rules, and the rules for which controls are on.
- `sdk/steps/web.js` (browser): `createMovement(options)`. It listens to `devicemotion`, the keys and `ui:setting-changed`, draws the hold-to-walk button, runs a `requestAnimationFrame` loop and emits `steps:taken`.
- `sdk/steps/index.js`: re-exports `createMovement`.
- Tests: `tests/steps-detector.test.mjs` and `tests/steps-movement.test.mjs`.
- Fixtures: `tests/fixtures/steps-walk.synthetic.json`, `steps-still.synthetic.json` and `steps-turn.synthetic.json`, written by `tests/fixtures/steps-synthetic.mjs`, a seeded script, so they can be made again exactly.
- `.kiro/specs/steps/integration-notes.md`: what `sdk/index.js`, calibration, ui and the recorder need from this component, helpers that could move to `sdk/shared/`, and the Kiro usage notes.

## Step detector
`createStepDetector(config)` returns `{ push(sample) }`. A sample is `{ t, x, y, z }`: `event.timeStamp` and `accelerationIncludingGravity`. `push` returns how many steps that sample confirmed (usually 0 or 1, and 2 when a walk is confirmed).

1. **Magnitude:** `m = hypot(x, y, z)`. It doesn't depend on how the phone is held, and flipped axes don't change it. Sideways accelerations from turning or swaying barely change it, because they add at right angles to gravity: 1 m/s² sideways changes `m` by about 0.05 m/s².
2. **Filters:** two exponential filters with time constants (`alpha = 1 − exp(−dt / τ)`), so any sample rate works: a 50 ms low-pass against jitter, and a 1.5 s baseline that follows gravity and the sensor's offset.
3. **Peaks:** a Schmitt trigger on `s = smooth − baseline`. A rise above +1.0 m/s² is a step candidate, and the next candidate needs a dip below −0.5 m/s² first. A candidate within 300 ms of the last step is dropped.
4. **Confirmation:** the first candidate of a walk waits for a second within 2 s, and then both count. This drops lone bumps, such as lifting the phone to look up. The trade-off is that one lone real step doesn't move the player.
5. **Bad input:** missing values are skipped. A gap over 500 ms, or time going backwards, restarts the filters from that sample.

The thresholds are first guesses for a phone held in front while walking, where each heel strike shows as a peak of roughly 1.5 to 3 m/s². They're options, to be tuned once the recorder captures real walks. `countSteps(samples, config)` replays an array, for tests and the recorder.

## Movement
- **Heading vectors:** forward is `(−sin h, −cos h)` and right is `(cos h, −sin h)`.
- **`moveWithin(from, dx, dz, bounds, radius)`:** moves along x, then along z. Walls are grown by the radius, and each axis move is swept: if a wall's near edge lies between the start and the end, the move stops at that edge. So no move tunnels through a wall, a move at an angle slides along it, and a player inside a wall isn't blocked by it. The area, shrunk by the radius, then clamps each axis.
- **`createWalker(options)`** keeps the position. `addStep(heading)` adds one step to a pending glide. `update(seconds, heading, input)` moves the pending glide at `stepLength / stepSeconds`, then walks by `input = { forward, right }` (each −1 to 1, length capped at 1) at `walkSpeed`. It returns how many step lengths the button and keys covered, measured on the distance actually moved, so pushing against a wall emits nothing. Frames longer than 0.1 s are capped, so a tab switch can't throw the player across the room.
- **`inputFromKeys(pressed, holding)`** maps WASD and the button to `input`, with `source: 'keys'` when a key is held and `'button'` otherwise. **`walkKeyOf(event)`** applies the key rules: WASD only, no Ctrl, Alt or Meta, and not in a text field. **`controlsFor({ realSteps, seated, sensorsMissing })`** decides whether to listen to the sensor and whether to show the button. All three are pure, so the rules are tested.

## Browser wiring (web.js)
- `start()` subscribes to `ui:setting-changed`, adds key listeners on `window` (by `event.code`, so every keyboard layout uses the same physical keys), creates the button and starts the frame loop. It resolves straight away.
- **Real steps:** when `controlsFor` says so, it listens to `devicemotion`. Events with null values, which desktop Chrome sends, don't count as readings. If no reading arrives within 1 s, the sensor counts as missing and the button shows. Each confirmed step calls `walker.addStep(getHeading())` and emits `steps:taken` with `source: 'sensor'`. Steps from the button and keys emit it with the source from `inputFromKeys`.
- **The button:** a `<button type="button" class="tv-walk-button">` added to `options.container` (default `document.body`) at the bottom right, inside the safe area. It's styled only through `element.style` properties, which the CSP allows. The CSP blocks `style` attributes, including `setAttribute('style', ...)`. Inline styles beat normal stylesheet rules, so the ui stylesheet restyles the button through `.tv-walk-button` with `!important`. Pointer capture keeps the hold when the finger slides. `pointerup`, `pointercancel` and `lostpointercapture` end it. Space and Enter work while it has focus. `touch-action: none`, no text selection, a blocked context menu and `stopPropagation` keep a press from scrolling the page or starting drag to look.
- Walking by button and keys stops on `blur` and when the page is hidden. `stop()` undoes everything `start()` did.

## Contracts and assumptions to confirm
- The factory is `createMovement`, because the contract calls the object `movement`.
- `steps:taken` is `{ count, source }`. `count` is the running total, and `source` is `'sensor'`, `'button'` or `'keys'`. The button and keys emit it too, once per step length.
- `options.bounds` is `{ area?: Rect, walls?: Rect[] }`, with `Rect = { minX, maxX, minZ, maxZ }` in metres. `area` is the rectangle the player stays inside, and `walls` are rectangles they can't enter.
- `getHeading()` uses the Three.js sign: positive is turned left.
- `events.on(name, fn)` calls `fn(detail)`.
- Movement doesn't listen to calibration events. `sdk/index.js` calls `start()` after `calibration:completed`.
- The motion permission comes from the Calibrate tap, as tech.md says. Movement never asks for it.

## Testing
- **Fixtures:** made from a simple physical model: about 60 Hz with timing jitter, the phone held upright and tilted 25° back, a heel-strike pulse and a dip per step, sway, sensor noise and hand tremor. They use the format the recorder should save: `columns: ["t", "x", "y", "z"]` and one row per `devicemotion` event.
- **Detector tests:** the three fixtures, each threshold, the minimum interval, confirmation, gaps, bad values, flipped axes, half the sample rate and replay.
- **Movement tests:** heading vectors, the glide, keys, the area, walls, sliding, tunnelling, starting inside a wall, steps from the button and keys, the frame cap, the controls rules and bounds errors.
- **By hand:** sensor listening, the button and the keys, on a phone and on desktop. The checklist goes in `integration-notes.md`.
