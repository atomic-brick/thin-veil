# Orientation and calibration: integration notes

Things this branch needs from files it doesn't own, and what other components get from it. Written for the windows building the other components and for whoever wires `sdk/index.js`.

## Wiring for `sdk/index.js`

```js
import { createOrientation } from './orientation/index.js';
import { createCalibration } from './calibration/index.js';

// element: the space's canvas, so dragging looks around there and not on the ui's screens.
const orientation = createOrientation({ events, settings, element: canvas });
const calibration = createCalibration({ orientation, events });
await orientation.start();
await calibration.start();

// When the game ends:
calibration.stop();
orientation.stop();
```

- Create orientation once the canvas exists. Without `element`, dragging works on the whole page, but `touch-action` isn't set, so phones may scroll instead of looking around.
- `orientation.start()` sets `touch-action: none` on the element, and `stop()` puts the old value back.
- Calibration gets orientation through `options.orientation` and imports nothing from it.

## What other components get

- **space:** `orientation.getRotation()` returns `{ x, y, z, w }`, ready for `camera.quaternion.set(x, y, z, w)`. After calibration, −Z is forward and +Y is up, as with a three.js camera. Call it once per frame: it also advances the arrow keys.
- **steps:** `orientation.getHeading()` is the yaw in radians, in (−π, π]. 0 is calibrated forward, and positive means turned left (counter-clockwise seen from above). Walking forward moves by `(x, z) += (−sin h, −cos h) × distance`. Steps needs no permission prompt of its own: `orientation.requestPermission()` asks for `DeviceMotionEvent` permission in the same tap, so `devicemotion` readings flow after calibration.
- **hand:** a drag to look starts only after the pointer moves 8 px. Treat a pointer that moves more than 8 px as not a tap. Orientation never calls `preventDefault()` or `stopPropagation()` on pointer events, and captures the pointer only once a drag has started.
- **ui:**
  - Call `calibration.calibrate()` directly in the Calibrate button's click handler, before any `await`, because iOS asks for motion permission only during a tap. The explanation next to the button is the ui's (tech.md).
  - `calibrate()` resolves to `{ permission, sensors, recalibrated }`. `permission` is `'granted'`, `'denied'` or `'not-needed'`. Without sensors it takes about 1 second, the wait for a first reading, so show a busy state.
  - With `sensors: false` on a touch device, the ui shows the "Open this page in Chrome or Safari" message (tech.md). Orientation already switches to drag and arrow keys when the sensors are missing, whatever the seated setting. Steps needs the same signal for the hold-to-walk button: `calibration:completed { sensors }` or `orientation.ready()`.
  - Orientation follows `ui:setting-changed` with `{ name: 'seated', value }`. The starting value comes from `options.settings.seated`.
- **events:** calibration emits `calibration:completed { sensors }` the first time and `calibration:reset { sensors }` after each recalibration. The contract doesn't say whether handlers receive the detail or an event that holds it, so orientation's `ui:setting-changed` handler accepts both. It assumes `on()` returns an unsubscribe function, and falls back to `off()`.

## Pure helpers to move to `sdk/shared/` later

- `sdk/orientation/core/math.js`: `toRadians`, `clamp`, `wrapAngle`, `identity`, `multiply`, `normalize`, `conjugate`, `dot`, `axisAngle`, `rotationX`, `rotationY`, `rotationZ`, `rotateVector`, `eulerYXZ`, `slerp` and `angleBetween`. This is the `math.js` for rotations and angles that `sdk/shared/README.md` plans. Steps (heading to direction) and hand (wrist turn) will likely need some of it.
- `sdk/calibration/core.js` has its own small `wrap` and `clamp`, because it can't import orientation's files. Replace them once `sdk/shared/math.js` exists.

## Conflicts with the steering, for the steering update

- **Arrow keys.** The shared contract says the arrow keys look and WASD walks. `product.md` (Accessibility and comfort, Seated play) says "in walking apps the arrow keys or WASD move", and `sdk/steps/README.md` says the same. This branch follows the contract, as the user decided. `product.md` and the steps README need updating.
- **Hold-still calibration.** `product.md` and the old calibration README describe calibrating by holding still for 2 seconds. It isn't built (cut 2), as the user decided. Tapping Calibrate works.
- **Testing browser files.** structure.md says tests never import browser files, so `web.js` has no unit tests. It was checked with smoke runs in Node with stubbed browser objects, which aren't committed, and needs the device checks below.

## Device checklist

For the README's device checklist, which this branch doesn't own:

- **iPhone, Safari:** tap Calibrate. One permission prompt appears, then the view follows the phone. Forward is where you face, and level is how you hold the phone.
- **iPhone, deny the prompt:** dragging looks around, and `calibrate()` resolves with `permission: 'denied'` and `sensors: false`.
- **Android, Chrome:** the same, with no prompt.
- **Turning in place:** a full turn turns the view by a full turn, and the horizon stays level. Tilting up and down tilts the view by the same angle.
- **Rolling the phone sideways:** the virtual horizon stays parallel to the real one.
- **Recalibrating** after walking around: forward becomes where you face now.
- **Seated play on a phone:** the phone still drives the view, and dragging or Left and Right add a turn.
- **Desktop, Chrome, Edge, Firefox and Safari:** mouse drag and all four arrow keys look around. The arrows don't scroll the page, and don't look around while a text field or slider has focus.
- **In-app browsers (WhatsApp, Instagram):** within about a second, the sensors count as missing and dragging works.
- **Compass drift helper:** stand still for a minute on an iPhone and on an Android phone. Forward doesn't drift, or comes back slowly. Near a speaker, the view doesn't swing. iOS's `webkitCompassHeading` is used only within 30° of level, where it should match the camera's direction. This is the least certain part, so if it misbehaves on an iPhone, calibration still works without it: drop the iOS line in `onOrientation` in `sdk/orientation/web.js`.
- **Landscape:** product.md keeps phones in portrait. If landscape is ever allowed, check that the horizon stays level. The math follows the W3C Screen Orientation spec, where `screen.orientation.angle` is counter-clockwise.

## Kiro usage

What happened in this window, for `KIRO_USAGE.md`:

- **Spec first, reviewed in one pass:** Kiro wrote `requirements.md`, `design.md` and `tasks.md` together and pushed them (`047d297`) before any code. It listed 9 decisions for review, such as what the two calibration events mean, the heading sign, and orientation owning the motion permission for steps. The user accepted all 9.
- **A conflict raised before building:** Kiro found that the shared contract (arrow keys look) contradicts `product.md` and the steps README (arrow keys walk). It asked instead of choosing, and the user picked the contract. The conflict is recorded above.
- **Math checked before it shipped:** working through the calibration math for task 2, Kiro found that removing the tilt with Euler angles adds a small turn when the phone is rolled at calibration, about 3.4° for a 10° roll at a 20° tilt. It changed the design to measure the tilt from gravity, in the phone's own frame, and the tests check that the horizon follows gravity at every pose (`7102a41`).
- **A requirement added from a failure mode:** a page that's busy loading can run the 1-second sensor check late, after readings are already queued, and mark working sensors as missing. Kiro added requirement 2.7, where a late check waits 250 ms more, once (`6b9afb5`).
- **Sources checked:** Kiro checked the direction of `screen.orientation.angle` in the W3C Screen Orientation spec, and looked up how iOS compass headings behave when the phone is tilted before choosing the 30° limit.
- **Browser code exercised without a browser:** tests can't import `web.js`, so Kiro ran smoke scripts in Node with stubbed `window`, sensors and events bus. They covered the permission request in the same tap, desktop's null readings, denial, the 1-second timeout, the 8 px drag threshold, arrow keys, blur and listener cleanup. They also caught a compass bug: the drift baseline was taken at the first check, up to 250 ms after calibration, instead of at calibration.
- **Working around the terminal:** this PC's terminal loses command output, so Kiro ran every command as a background process writing to a file, and read the file back.
- **Results:** 64 new tests in 9 files (118 in total) and all 7 checks pass, with Node 26.13.1 on Windows.
