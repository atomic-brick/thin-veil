# Gestures: requirements

Stronger hand gestures for every app built on the SDK. The pure parts are tested in Node. Camera, rendering, vibration and the overlay are checked by hand with the device checklist.

## User stories and acceptance criteria

### 1. Twist
As a player, I want to turn a dial by pinching it and turning my wrist, so that it feels like turning a real dial.

1. WHEN the player pinch-holds on an object with the `turn` ability and the hand's `wristTurn` changes, THEN the SDK SHALL turn the object live by the same angle.
2. WHEN the player releases, loses the hand, or lifts the pointer, THEN the SDK SHALL snap the object to the nearest step and emit `object:turned { id, value }` once for each step passed.
3. WHEN the object turned less than half a step, THEN the SDK SHALL turn it back and emit nothing.
4. WHEN the player presses on the object with touch or mouse and drags sideways, THEN the SDK SHALL turn it live the same way, and the drag SHALL NOT look around.
5. WHEN the player taps an object with `turn`, THEN the SDK SHALL still turn it one step.

### 2. Pull
As a developer, I want an object the player must pull toward themselves, such as a drawer or a lever.

1. The scene format SHALL accept `abilities.pull: { distance, hint }`: `distance` in metres (optional, above 0 up to 2, default 0.3) and `hint` text.
2. WHEN the player pinch-holds on a pullable object and the hand grows in the camera image by 35 percent, or its point moves down by 20 percent of the screen, THEN the SDK SHALL mark the object pulled and emit `object:pulled { id }`.
3. WHEN the player presses on it and drags down 120 px, THEN the SDK SHALL do the same.
4. WHILE pulling, the object SHALL follow the hand live, and WHEN released early it SHALL spring back.
5. WHEN an object has both `pull` and `open`, THEN pulling SHALL open it, and a tap SHALL show the pull hint instead of opening. A locked object shows its locked hint.
6. IF `pull` is invalid, such as a missing hint, a distance of 0, or `pull` together with `pickUp` or `turn`, THEN `validateScene` SHALL report the object and the field.

### 3. Held object
1. WHILE the camera hand sees a hand and the player holds an object, the SDK SHALL draw the object at the hand point, smoothed.
2. WHEN there is no camera hand, the object SHALL stay at the lower right.

### 4. Feedback
1. The hand marker SHALL show the pinch state by shape, and a ring that fills while a pinch is kept until it counts as a hold.
2. WHEN the player aims at an object, THEN a label near the aiming ring SHALL name it and its gesture, built from its abilities, such as "Music box: pinch and twist". With touch or mouse the label SHALL use touch words.
3. WHEN the device supports `navigator.vibrate` and Vibration is on, THEN the SDK SHALL vibrate briefly on tap, medium on pick up, and in a pattern on success.
4. The start screen SHALL offer a Vibration toggle on devices that can vibrate. Vibration SHALL be off while Reduce motion is on.

### 5. Gesture coach
1. WHEN hand mode is on and the camera runs after calibration, THEN the SDK SHALL show a skippable practice with four steps, each ticking when done: show your hand, pinch, hold, twist.
2. WHEN hand mode is off, THEN the practice SHALL teach tap, hold and drag.
3. Each practice SHALL show once per app: the SDK SHALL save that it was seen, on the device, under the app's own key.
4. The practice SHALL have a Skip button of at least 44 x 44 px, announce progress to screen readers, and not block touches on the space.

### 6. Tracking quality
1. The SDK SHALL smooth the 21 landmarks with a One Euro filter that uses each frame's timestamp.
2. WHEN a frame's hand confidence is below 0.5, THEN the SDK SHALL ignore the frame as if no hand was seen.
3. The pinch hysteresis SHALL stay as it is.
4. The same movements SHALL give the same gestures at 15, 20 and 30 detections a second.

## Out of scope
Two-hand gestures, swipes, and physics. No data leaves the device.
