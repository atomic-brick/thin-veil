# Steps: integration notes

Movement was built in its own window, in parallel with the other components, so it imports no other component. This file lists what the other components and `sdk/index.js` need, for whoever wires them together.

## Wiring it into sdk/index.js

```js
import { createMovement } from './steps/index.js';

const movement = createMovement({
  events, // from createEvents()
  getHeading: orientation.getHeading, // yaw in radians
  settings, // { calm, reduceMotion, seated, captions }
  bounds: scene.bounds, // optional: { area, walls } in metres
  realSteps: true, // false is cut 6
});
events.on('calibration:completed', () => movement.start());
events.on('game:ended', () => movement.stop());
```

- `start()` reads `settings.seated` at that moment. While started, it follows `ui:setting-changed` with `name: 'seated'`.
- `stop()` removes every listener, the frame loop and the button. It keeps the position and the step count, so the next `start()` carries on.
- Movement never asks for the motion permission. On iOS, the Calibrate tap must call `DeviceMotionEvent.requestPermission()` before `start()`. If no reading arrives within 1 s of `start()`, the sensor counts as missing and the hold-to-walk button shows.
- **Cut 6:** set `realSteps: false` in this call. Movement then never listens to `devicemotion`, always shows the button and keeps the keys. `steps:taken` still arrives, with `source: 'button'` or `'keys'`.

## What other components need to know

- **events:** movement emits `steps:taken` with `{ count, source }`. `count` is the total since the movement was created, and `source` is `'sensor'`, `'button'` or `'keys'`. Movement listens to `ui:setting-changed`. It unsubscribes with the function that `on()` returns, or with `off()` if `on()` returns something else.
- **orientation:**
  - The heading sign: 0 is the calibrated forward (−Z), and a positive heading is turned left (counter-clockwise seen from above), as a Three.js rotation about +Y. If `getHeading()` uses the opposite sign, pass `getHeading: () => -orientation.getHeading()`.
  - Movement uses only W, A, S and D, by `event.code`. The arrow keys stay with orientation for looking around.
  - The button's `pointerdown` calls `preventDefault()` and `stopPropagation()`. If drag to look listens on `window` or `document` in the capture phase, it should skip presses on the button: `if (event.target.closest?.('.tv-walk-button')) return;`.
- **ui:**
  - The button is `<button type="button" class="tv-walk-button">Hold to walk</button>`. It goes into `options.container`, which defaults to `document.body`. It's fixed at the bottom right, 16 px from the edges and inside the safe area, at `z-index: 10`.
  - **Restyling it:** the ui stylesheet can restyle the button through `.tv-walk-button`. Movement styles it only through `element.style` properties, because the CSP blocks `style` attributes, including `setAttribute('style', ...)`. Inline styles beat stylesheet rules, so each property the ui stylesheet changes needs `!important`. While the button is held, it has a `data-holding` attribute, so `.tv-walk-button[data-holding]` styles the held state.
  - The inline properties are `display`, `position`, `right`, `bottom`, `z-index`, `min-width`, `min-height`, `padding`, `border`, `border-radius`, `background`, `color`, `font`, `cursor`, `touch-action`, `user-select`, `-webkit-user-select` and `-webkit-touch-callout`. Movement shows and hides the button with `display` and `hidden`, so the stylesheet shouldn't set `display`.
  - Captions also sit at the bottom of the screen. If they take the full width, one of the two needs to move.
- **space:** read `movement.getPosition()` each frame for the camera's x and z. `scene.js` has no field for walls yet. When Fire Drill needs walls, the space spec can add `bounds: { area, walls }` to the scene format and pass it through, and the scenes check can validate it with `checkBounds` (see below).
- **recorder (`tools/recorder/`):** save walks in the same format as the fixtures, so the tests can switch to real recordings with no code changes: `{ "source": "recorded", "description", "expectedSteps", "columns": ["t", "x", "y", "z"], "samples": [[t, x, y, z], ...] }`. `t` is `event.timeStamp`, and x, y and z come from `event.accelerationIncludingGravity`. Name the files `tests/fixtures/steps-walk.json`, `steps-still.json` and `steps-turn.json`, then point `tests/steps-detector.test.mjs` at them. The thresholds may need tuning once real walks are in.

## Helpers that could move to sdk/shared/

They're pure and stay in `sdk/steps/core/` until a second component needs them:

- `forwardOf(heading)` and `rightOf(heading)` in `core/walk.js`: the forward and right vectors for a heading, with the sign described above. Orientation or space may need the same convention.
- `checkBounds(bounds)` in `core/walk.js`: checks `{ area, walls }` rectangles and names the bad field, such as `bounds.walls[2].maxX`. The scenes check could reuse it.
- `finite(value)` and `shown(value)` in `core/walk.js`: a number guard, and a value formatter for error messages.
- The time-constant filter in `core/detector.js`, `x += (input - x) * (1 - exp(-dt / tau))`, which works at any sample rate. Hand or orientation smoothing could use it.

## Device checklist

These need a real phone or desktop browser. The unit tests can't cover them.

- [ ] Android Chrome, phone held in front: walk 10 steps. 9 to 11 `steps:taken` events arrive with `source: 'sensor'`, and the view glides about 0.6 m per step.
- [ ] Stand still for 10 s, then turn in place once: no steps.
- [ ] iOS Safari: after the Calibrate tap grants motion permission, steps count. If permission is denied, the button appears within about 1 s.
- [ ] Switch seated play on: the button appears and real steps stop counting. Switch it off: the button hides.
- [ ] Hold the button with a finger: the player walks while it's held and stops on release, also when the finger slides off the button. The page doesn't scroll, no text gets selected, no callout or context menu opens, and drag to look doesn't start.
- [ ] Desktop: W, A, S and D walk, and the arrow keys look around. Ctrl+W still closes the tab, typing W in a text field doesn't walk, and switching tabs stops walking.
- [ ] Tab to the button: the focus ring shows, and holding Space or Enter walks. A screen reader reads "Hold to walk, button".
- [ ] Walk into a wall: the player stops about 0.3 m before it, and walking at an angle slides along it.

## Open question

- Recalibrating doesn't move the player. Movement keeps the position through `calibration:reset` and `calibration:completed`. If a recalibration should bring the player back to the centre, a `setPosition` can be added when an app needs it.

## Kiro usage

What happened in this window:

- **Spec first, one review:** Kiro wrote requirements, design and tasks together and pushed them for a single review (`b76e43c`). It listed nine decisions it had made where the shared contracts left gaps. The user accepted all nine and added two: `source` in `steps:taken`, and styling the button only through `element.style` with the class `tv-walk-button`. Kiro put both into the spec in their own commit before writing code (`1aef3a1`).
- **Steering shaped the layout:** structure.md's rule that a `core.js` over about 300 lines becomes a `core/` folder made Kiro start with `core/detector.js` and `core/walk.js`, because the estimate was over 300 lines. tech.md's fixture rules led to `.synthetic.json` files with `"source": "synthetic"`, and to tests for what must not trigger: standing still and turning in place.
- **Fixtures from a physical model:** a seeded script (`tests/fixtures/steps-synthetic.mjs`) makes the walk, standing and turning fixtures. It models a phone held in front, heel strikes, sway, hand tremor, sensor noise and 60 Hz timing jitter (`714357a`). Before writing the tests, Kiro replayed the fixtures to measure the margins. The walk counted 10 steps at 60, 30 and 15 Hz and with flipped axes. Standing still and turning peaked at 0.35 and 0.40 m/s², against the 1.0 m/s² threshold. A threshold of 1.5 lost the two softest steps.
- **A test that passed for the wrong reason:** Kiro removed the backwards-time rule from the detector on purpose to check that its test would fail. The test's rewound sample also left a 600 ms gap, so the gap rule restarted detection anyway. Kiro changed it to 5 ms back in time, confirmed it failed without the rule and then restored the rule (`ea890a6`).
- **Browser code checked without a browser:** the steering keeps tests on pure files. So, before committing `web.js` (`52d96c6`, `28785d3`), Kiro ran it in Node against a fake `window`, `document` and button in a scratch script, which wasn't committed. It covered real steps from the walk fixture, seated play, `realSteps: false`, the button by pointer and by Space, WASD with modifiers, `blur`, hidden pages, the 1 s missing-sensor check, and that `stop()` removes everything. The script would have thrown on any `setAttribute` call, because its fake button had none.
