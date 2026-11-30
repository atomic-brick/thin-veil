# Hand: integration notes

These notes are for whoever writes `sdk/index.js`. The hand branch doesn't edit that file.

## Wiring

```js
import { createHand } from './hand/index.js';

const hand = createHand({
  emit: (name, detail) => events.emit(name, detail),
  onError: (error) => showHandProblem(error), // the camera couldn't reopen after the tab came back
});
const space = createSpace({ scene, events, settings, container, orientation, movement, hand });
```

- **Create early, start late.** `createHand` loads nothing and touches no camera, so it's safe at page load. Pass the same object to `createSpace`: the space reads `hand.getState()` every frame to aim at `point` and to check the wrist turn while sweeping. Hand gestures reach the space through the bus, as `hand:*` events.
- **Start after calibration, in a tap.** Product.md says hand tracking loads after calibration, when the player turns on hand mode or the app first needs it. Use the ui's permission screen, so the one-line camera explanation shows first and `start()` runs in the Allow tap:
  ```js
  const on = await ui.askPermission('camera', () => hand.start({ optIn: desktopHandMode }));
  ```
  `start()` resolves `true` when the camera runs and `false` on a desktop without `optIn`, which fits `askPermission`. On a phone `optIn` is ignored.
- **Errors.** `start()` rejects with a message for the player, such as "Hand input: camera access was blocked. Allow the camera for this site in your browser settings, then turn hand mode on again. Touch and mouse still work." Show `error.message` without stopping the game, because touch and mouse keep working. Don't use `ui.showError()`, which opens the error screen with a Reload button. The ui has no plain message function today. `ui.showHint(error.message)` works but emits `hint:shown { text }`, which the session report would count as a hint. Decide which to use, or add a message function to the ui. The original error is in `error.cause`. Wrap the `askPermission` call in `try`, because the README doesn't say what it does when `request()` rejects.
- **Loading indicator.** `start()` loads about 23 MB the first time (the 14.7 MB WebAssembly file and the 7.8 MB model) while the camera permission is asked. Call `ui.showLoading('Loading hand tracking')` before it and `ui.hideLoading()` when it settles. The hand component doesn't report byte progress, so leave `fraction` out.
- **Stop.** Call `hand.stop()` on `game:ended` and when the player turns hand mode off. The hand stops and restarts the camera by itself when the tab is hidden and shown.
- **Low-light tip.** After 3 s with the camera on and no hand, the hand emits `hint:shown { kind: 'camera', text: 'More light helps hand tracking. Touch and mouse always work.' }`, once per `start()`. The ui should show and announce it like other hints.

## Touch and mouse

Touch and mouse stay with the space, and hand input never blocks them: the marker ignores pointer events and the camera is never on screen. The space ends a hold when a pointer lifts, and product.md says every gesture has a touch and mouse fallback. But no component on main turns presses into `hand:tapped`, `hand:held` and `hand:released` yet. Only the space demo page (`tests/fixtures/space-demo/demo.js`) does, for testing. Integration needs that pointer adapter, in the space or in `sdk/index.js`. Recommendation: put it in the space, which already listens to `pointerup` and knows the targets, and have it emit the same `hand:*` events with `{ point }`. The two can run at the same time: a tap by finger and a pinch by camera each give one `hand:tapped`.

## Differences from what the space expects

The space's integration notes (`.kiro/specs/space/integration-notes.md`, "hand (no spec pushed yet)") list what it needs. Most of it matches. These two items don't:

1. **`pinch` runs the other way.** The space expects `pinch` from 0 to 1, high when pinched, and ends a hold when it falls below 0.4 after rising above 0.6 (`HOLD_PINCH_ON` and `HOLD_PINCH_OFF` in `sdk/space/core/abilities.js`). This task's decision makes `pinch` the thumb-to-index distance over hand size: about 0.1 when pinched and 0.8 or more when open. With the camera alone this does no harm: the hand emits `hand:released` or `hand:tapped` as soon as the ratio passes 0.40, and either one ends the hold before the space's rule could. It goes wrong in one mixed case: a touch hold while the camera sees an open hand (ratio above 0.6), which then closes (ratio below 0.4). The space would end that touch hold. **Recommendation:** change the space's rule to end a hold when `pinch` rises above `PINCH_OPEN` (0.40, exported from `sdk/hand/index.js`), or drop the rule, since `hand:released`, `hand:tapped` and `hand:lost` already end every camera hold. The other option is a `pinch` value turned into a 0 to 1 strength in the hand, which would go against the decision for this task.
2. **`visible` lasts up to 500 ms after the last detection.** The space wants `visible` true only while the camera sees the hand. The hand keeps it true through dropouts shorter than 500 ms, so a missed frame doesn't move the target to the screen center and back. Sweeping needs the wrist to move within 400 ms, so a long dropout during a sweep can pause progress for up to 100 ms. That seems fine. Say if you want `visible` to follow each detection instead.

## Events for the events component

- Add `hand:used { point, turn }` and `hand:lost { held }` to the event list if they aren't there. `hand:tapped`, `hand:held` and `hand:released` carry `{ point }`.
- `hint:shown` gains `kind: 'camera'`. The space's list says `clue`, `locked` or `rejected`. The session report counts every `hint:shown` as a hint. Suggest it skips `kind: 'camera'`, which is about the room's light, not the task.

## Page setup

- The app page's CSP from tech.md covers the hand: `script-src 'self' 'sha256-…' 'wasm-unsafe-eval'` for the WebAssembly and the loader script the bundle adds from `vendor/mediapipe/wasm/`, `worker-src 'self' blob:`, and `connect-src 'self' blob:` for the model and WebAssembly files.
- Keep `connect-src` limited to `'self' blob:`. The MediaPipe bundle has code that posts usage logs to `https://odml.pa.googleapis.com/v1/log`, and this CSP blocks it (see `vendor/mediapipe/README.md`).
- The import map doesn't need an entry for MediaPipe: `web.js` imports `../../vendor/mediapipe/vision_bundle.mjs` by relative path, and only inside `start()`.

## Steering updates for whoever owns the steering

- tech.md says detection runs at about 15 a second, separate from the render loop. This task's decision is `requestAnimationFrame`, at most 30 a second, which is what `web.js` does.
- tech.md names the model "float16, version 1". The decision was "latest". They were the same file on Nov 30 (same sha256), as `vendor/mediapipe/README.md` records.
- structure.md says a component switches to `core/` and `web/` folders when `core.js` passes about 300 lines. `sdk/hand/core.js` is 388 lines and `web.js` 306, and both stay single files for now because this task's decision names them. Splitting them into `core/` and `web/` folders would be a small follow-up.

## Device checklist additions

- Hand mode on iOS Safari and Android Chrome: the camera prompt shows after the explanation, the rear camera opens, and the marker follows the pinch.
- Desktop: the webcam stays off until webcam hand mode is turned on, and the marker moves the same way as the hand.
- Tap, hold, a wrist turn while holding, and opening the hand each do what the space's gesture table says.
- Hiding the tab turns the camera light off, and showing it turns the camera back on.
- In a dim room the low-light tip shows after 3 s with no hand.
- The browser console shows a CSP report for `odml.pa.googleapis.com`, or nothing, and never a successful request to it.
