# sdk/hand

Hand input. Finds the player's hand in camera frames with MediaPipe Hand Landmarker and turns it into gestures:

- tap (quick pinch): select
- hold (pinch and keep): pick up
- use (wrist turn while holding): use
- release (open the hand after a hold): let go

Camera frames are processed on the device only. They are never drawn, stored or sent. Touch and mouse always work, with or without the camera: `createPointerHand()` (below) turns presses into the same gestures, and hand input never blocks them. This is the only component that uses MediaPipe, and it loads it only when `start()` runs.

## Use

```js
import { createHand } from './hand/index.js';

const hand = createHand({ emit: events.emit });
// Later, in a tap, after the camera explanation:
await hand.start();                 // phone: rear camera
await hand.start({ optIn: true });  // desktop: only when the player turns on webcam hand mode
hand.getState();                    // { visible, pinch, point, wristTurn }
hand.stop();
```

| Function | What it does |
|---|---|
| `createHand({ emit, phone?, onError? })` | Creates hand input. Loads nothing. `phone` defaults to a coarse pointer. `onError` hears a camera that can't reopen after the tab is shown again. |
| `start({ optIn? })` | Loads `vendor/mediapipe/` (GPU, then CPU if that fails) and opens the camera, together. Resolves `true` when the camera runs, `false` on a desktop without `optIn`. Rejects with a message for the player that says what went wrong and that touch and mouse still work. Calling it again while it loads or runs reuses the same load and camera. |
| `stop()` | Stops the camera and detection. MediaPipe stays loaded. |
| `getState()` | `{ visible, pinch, point, wristTurn }`, or all `null` and `visible: false` with no hand. |
| `isOn()` | Whether hand input is wanted on, including while the tab is hidden. |
| `destroy()` | `stop()`, and removes the marker and the page listener. |

The constants the classifier uses are exported too: `PINCH_CLOSE`, `PINCH_OPEN`, `HOLD_MS`, `TAP_MOVE_PX`, `USE_TURN_RAD`, `LOST_MS`, `LOW_LIGHT_MS` and `LOW_LIGHT_TEXT`.

## Touch and mouse

`createPointerHand({ element, emit, getTarget, getHeld })` in `pointer.js` is the fallback for players without the camera, and it stays on when the camera is on. `sdk/index.js` creates it on the space's element.

| Press | Gesture |
|---|---|
| Lifted within 400 ms, moved under 8 px | `hand:tapped { point }` |
| Kept 400 ms, moved under 8 px | `hand:held { point }`, which picks up, swaps or offers the held object |
| Kept 400 ms on nothing, while holding an object | `hand:released { point }`: let go |
| Moved 8 px | Nothing: a drag to look, which orientation handles |

`point` is where the press was, from 0 to 1 across and down the element. Lifting after a hold sends nothing, because the space ends the hold on `pointerup`. `getState()` is `{ visible: false, pinch, point: { x: 0.5, y: 0.5 }, wristTurn: 0 }` with `pinch` 1 during a hold. `tests/hand-pointer.test.mjs` drives it in Node with plain event targets and fake timers.

## What it measures

- `pinch`: from 0 to 1, high when pinched. It comes from the pinch ratio, the thumb tip to index tip distance divided by the wrist to middle finger base distance, with x scaled by the video's aspect (about 0.1 pinched, 0.8 or more open): `clamp((0.40 - ratio) / (0.40 - 0.25), 0, 1)`. So it is 1 at or below the pinch threshold (0.25) and 0 at or above the release threshold (0.40). The gestures use the ratio with those two thresholds, so they don't depend on the mapping.
- `point`: the middle of the thumb tip and the index tip, from 0 to 1 across and down the screen. Mirrored for a desktop webcam or a front camera.
- `wristTurn`: the angle of the line from the index base to the pinky base, in radians, smoothed with a 50 ms time constant.
- `visible`: true from the first hand until `hand:lost`, so a missed detection under 500 ms doesn't hide it.

## Events

| Event | Detail | When |
|---|---|---|
| `hand:tapped` | `{ point }` | A pinch opened before 300 ms, and the point moved under 8 px. |
| `hand:held` | `{ point }` | A pinch was kept 300 ms. |
| `hand:used` | `{ point, turn }` | While held, the wrist turned more than 25° since the hold began or the last use. `turn` is signed, in radians. |
| `hand:released` | `{ point }` | A held pinch opened: letting go. A quick pinch gives `hand:tapped` instead. |
| `hand:lost` | `{ held }` | No hand for 500 ms, or the camera stopped while a hand was visible. |
| `hint:shown` | `{ kind: 'camera', text }` | 3 s with the camera on and no hand. At most once per `start()`. |

## Camera

- Phones use the rear camera (`facingMode: environment`). Desktops use the webcam only with `start({ optIn: true })`, mirrored.
- Detection runs on `requestAnimationFrame` for one hand, at most 30 times a second, and skips a frame when the video hasn't changed.
- The video is 320 × 240 when the camera allows it. It sits in the page at 1 px and fully transparent, so browsers decode it, and it is never shown.
- When the tab is hidden the camera stops, and it reopens when the tab is shown again.

## Marker

`div.tv-hand-marker`, styled only through `element.style`. It ignores pointer events and is hidden from screen readers. Open: a 28 px ring. Pinched: a 22 px white disc. Held: a 34 px gold disc in a second ring. It fades out over 250 ms when the hand is lost or the camera stops.

## Files

- `core.js`: pure. Landmark measures, the gesture classifier, the detection clock, the marker's look and the camera error messages.
- `web.js`: browser. MediaPipe, the camera, the detection loop and the marker element.
- `pointer.js`: browser. Touch and mouse as gestures.
- `index.js`: the public API.

## Tests

`tests/hand-*.test.mjs` cover the measures, every gesture, what must not trigger (an open hand moving, a dragged pinch, fingers between the thresholds, a short dropout during a hold), `hand:lost`, the low-light tip, the detection clock, the marker's look and the vendored files. The fixtures in `tests/fixtures/hand-*.synthetic.json` are made by `node tests/fixtures/hand-make-fixtures.mjs`, which is seeded, and a test checks they match a fresh run. The camera, MediaPipe and the marker on screen are tested by hand on devices.
