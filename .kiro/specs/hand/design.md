# Hand: design

## Files
- `sdk/hand/core.js` (pure): landmark measures (`pinchRatio`, `wristAngle`, `pinchPoint`, `mirrorLandmarks`) and `createGestures(options)`, the gesture classifier. It takes time from each frame's timestamp and never reads the clock.
- `sdk/hand/web.js` (browser): `createHand(options)`. It loads MediaPipe, opens the camera, runs the detection loop, feeds the classifier, emits events and draws the marker.
- `sdk/hand/index.js`: the public API. It re-exports `createHand` and the constants other components need.
- `vendor/mediapipe/`: `vision_bundle.mjs`, `wasm/`, `hand_landmarker.task`, `LICENSE`, `README.md` with sizes and sha256.

## Flow
```
start() ─► import('../../vendor/mediapipe/vision_bundle.mjs')
        ─► FilesetResolver.forVisionTasks(wasm folder URL)
        ─► HandLandmarker.createFromOptions({ model URL, GPU, then CPU }, VIDEO, numHands 1)
        ─► getUserMedia(rear camera on phones, webcam on desktop)
        ─► hidden <video> (1 px, opacity 0, never shown)
rAF ─► at most 30 per second, skip if video.currentTime is unchanged
    ─► detectForVideo(video, rAF time) ─► landmarks[0] or null
    ─► gestures.update({ time, landmarks, width, height, aspect }) ─► events ─► options.emit(name, detail)
    ─► marker from gestures.getState() and gestures.getGrip()
```
URLs come from `new URL(relative path, import.meta.url)`, so they stay relative to the site and work on GitHub Pages. The dynamic import uses a literal relative path, so the imports check can verify it.

## Coordinates
Landmarks arrive in 0..1 video space. For a mirrored webcam, x becomes `1 - x` before anything else, so every output is in screen space. Distances and angles scale x by the video's width-to-height ratio, so they are true proportions. `point` stays in 0..1 and maps directly to the screen: the camera image is never shown, so no fitting is needed. Movement for the tap rule is measured in screen pixels (`width`, `height` of the window).

## Classifier
The table uses the pinch ratio (small when pinched). `getState().pinch` is the same value mapped to 0..1, high when pinched: `pinchStrength(ratio) = clamp((0.40 - ratio) / (0.40 - 0.25), 0, 1)`. That is the contract the space reads, and it is 1 exactly when the ratio is at or below the pinch threshold and 0 when it is at or above the release threshold.

| State | Moves to | When | Emits |
|---|---|---|---|
| open | pinched | `ratio < 0.25` | nothing |
| pinched | held | kept 300 ms | `hand:held` |
| pinched | open | `ratio > 0.40` before 300 ms | `hand:tapped` if moved < 8 px |
| held | held | wrist turn changed > 25° | `hand:used`, reference reset |
| held | open | `ratio > 0.40` | `hand:released` |
| any | hidden | no hand for 500 ms | `hand:lost` |

Movement counts frames while the pinch is closed, not the frame where it opens. A frame with no hand changes nothing until the 500 ms limit, so a missed detection doesn't break a hold. `wristTurn` uses exponential smoothing with a 50 ms time constant from frame timestamps, on the wrapped angle difference, so it crosses ±π cleanly. The low-light timer starts at the first frame after `start()` and fires once per `start()`.

Event details: `hand:tapped`, `hand:held`, `hand:released` carry `{ point }`; `hand:used` carries `{ point, turn }`; `hand:lost` carries `{ held }`; `hint:shown` carries `{ kind: 'camera', text }`.

## Camera and privacy
Phones (coarse pointer) use `facingMode: { ideal: 'environment' }` and start when asked. Desktops start only with `{ optIn: true }`, use the webcam and mirror it. The video asks for about 320 × 240. Hidden tab: tracks stop; shown again: the camera reopens if hand input is still on. `stop()` stops tracks, the loop and the marker. Frames go only to MediaPipe in the page.

## Errors
`start()` rejects with a player-readable message for each cause: no camera API, permission denied, no camera found, MediaPipe failed to load. Each says how to fix it and that touch and mouse still work. The original error is kept as `cause`.

## Marker
A fixed `div.tv-hand-marker`, `pointer-events: none`, `aria-hidden`. Open: 28 px white ring. Pinched: 22 px filled disc. Held: 34 px filled disc with an outer ring (box shadow). Opacity fades over 250 ms when hidden. Positioned with `transform`.

## Tests
`tests/fixtures/hand-make-fixtures.mjs` builds a hand from a fixed skeleton, sets the pinch ratio directly, rotates, moves and adds seeded noise (mulberry32), at 30 frames a second. It writes `hand-*.synthetic.json`, and a test checks the committed files match a fresh run. `tests/hand-vendor.test.mjs` pins sizes and sha256.

## Differences from steering
- tech.md says about 15 detections a second, separate from the render loop. This spec follows the decision for this task: `requestAnimationFrame`, at most 30 a second. tech.md should be updated to match, or this changed back.
- tech.md names the model "float16, version 1". The decision is "latest". The vendor README records whether they are the same file.
