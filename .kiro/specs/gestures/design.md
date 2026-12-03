# Gestures: design

## Approach
Pure logic goes in `core/` files and is tested in Node. Browser files stay thin.

### Hand component
- `sdk/hand/core/one-euro.js`: the One Euro filter, and `createLandmarkFilter()` for 21 landmarks. It reads time from each frame (minCutoff 1.5 Hz, beta 8, derivative cutoff 1 Hz, so it works at any rate).
- `sdk/hand/core.js`: `createGestures` filters landmarks, ignores frames with `confidence` below `MIN_CONFIDENCE`, and adds `size` (wrist to middle finger base, in video heights) and `hold` (0..1 ring progress) to `getState()`. Hysteresis and thresholds are unchanged.
- `sdk/hand/web.js` passes `confidence` from MediaPipe's handedness score and draws the ring on the marker.
- `sdk/hand/pointer.js` gets `getDragKind(point)`. A press that starts on a twistable or pullable object sends `hand:held { point, drag: true }` once it moves 8 px (or after the hold time), and `getState().drag` gives `{ dx, dy }` in px from there. Every press that moves 8 px also sends `hand:dragged`, which the coach hears.
- `sdk/hand/core/haptics.js` (patterns) and `sdk/hand/haptics.js` (listens to events, calls `navigator.vibrate`).
- `sdk/hand/core/coach.js` (the steps and their ticking) and `sdk/hand/coach.js` + `coach.css` (the overlay).

### Space component
- `sdk/space/core/manipulation.js`: `dragKind`, `beginDrag`, `updateDrag`, `endDrag`. A drag is `{ id, kind: 'twist' | 'pull', source: 'hand' | 'touch' }` kept in the ability state. Each frame, `updateDrag` takes `{ wrist, size, y, dx, dy }` from `hand.getState()` and returns effects (`twist` live angle, `pulling` progress). Ending returns the snap: `object:turned` per step, or `object:pulled`.
- `sdk/space/core/abilities.js`: `pull` makes an object targetable and gives it a hint on tap. `pulled` is part of the object state.
- `sdk/space/core/label.js`: `gestureLabel()` builds the aiming label from abilities.
- `sdk/space/core/held.js`: smoothing and screen placement of the held object.
- `sdk/space/web/space.js`: small edits. Gestures `held`, `used` and the end gestures go through `manipulation.js` first. New effects are shown by `play()`. A `label.js` browser file draws the label.
- `sdk/space/core/scene-format.js`: `pull` ability, validation, default distance.

### SDK
`sdk/index.js` creates haptics and the coach, adds the Vibration setting when the device can vibrate, and tells orientation not to look when a press starts on a draggable object (`shouldLook`).

## Decisions
- Pure `handleGesture` is unchanged, so its tests hold. The space calls the drag code before it.
- `pull` with `open`: the pull is what opens. `distance` is for pull-only objects.
- The coach flag is saved as `<settings key>:coach`, one JSON object with `hand` and `touch`.
