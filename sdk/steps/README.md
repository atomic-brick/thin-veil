# sdk/steps

Walking. Real steps, detected from the phone's accelerometer, move the player forward the way they're facing. Seated and desktop players walk with a hold-to-walk button and the WASD keys. Walls and the edges of the space stop the player.

```js
import { createMovement } from './steps/index.js';

const movement = createMovement({ events, getHeading: orientation.getHeading, settings, bounds });
await movement.start(); // after calibration
movement.getPosition(); // { x, z } in metres, read each frame
movement.stop(); // when the game ends
```

- Each step emits `steps:taken` with `{ count, source }`, where `source` is `'sensor'`, `'button'` or `'keys'`. The button and keys emit one per step length walked.
- `realSteps: false` switches off walking by real steps (cut 6). The button then always shows, and the keys keep working.
- `bounds` is `{ area, walls }`, with each rectangle as `{ minX, maxX, minZ, maxZ }` in metres. The player stays inside `area` and can't enter any of the `walls`.
- The other options are `detector` (the step detector's thresholds), `position` (where the player starts), `stepLength` (0.6 m), `stepSeconds` (0.3 s), `walkSpeed` (1.2 m/s), `radius` (0.3 m) and `container` (where the button goes).

Files:

- `index.js`: the public API.
- `web.js`: browser code. It handles `devicemotion`, the hold-to-walk button, the keys, the frame loop and the events.
- `core/detector.js` (pure): the step detector.
- `core/walk.js` (pure): heading vectors, bounds and walls, the walker, and the rules for the keys and controls.

The tests are `tests/steps-detector.test.mjs` and `tests/steps-movement.test.mjs`. Their fixtures come from `tests/fixtures/steps-synthetic.mjs`. The spec, and notes for wiring this component into the SDK, are in `.kiro/specs/steps/`.
