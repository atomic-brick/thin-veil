# Steps: tasks

Each task is one commit, and its box is ticked in that commit.

- [x] 1. Synthetic fixtures: `tests/fixtures/steps-synthetic.mjs`, and the files it writes: `steps-walk.synthetic.json` (10 steps), `steps-still.synthetic.json` and `steps-turn.synthetic.json`. _Criteria: 1.7_
- [x] 2. Step detector: `createStepDetector` and `countSteps` in `sdk/steps/core/detector.js`, with `tests/steps-detector.test.mjs` covering the fixtures, thresholds, minimum interval, confirmation, gaps, bad values, flipped and rotated axes, half the sample rate and replay. _Criteria: 1.1–1.9_
- [x] 3. Bounds: heading vectors, `checkBounds` and `moveWithin` in `sdk/steps/core/walk.js`, with `tests/steps-movement.test.mjs` covering the area, walls, sliding, tunnelling, starting inside a wall and error messages. _Criteria: 2.2, 4.1–4.4_
- [x] 4. Walker: `createWalker`, `inputFromKeys`, `walkKeyOf` and `controlsFor` in `walk.js`, with tests for the glide, keys and their source, diagonals, the key rules, steps from the button and keys, the frame cap and the controls rules. _Criteria: 2.1, 2.4, 3.1, 3.3, 3.4, 3.6, 5.1_
- [x] 5. `createMovement` in `sdk/steps/web.js`, and `sdk/steps/index.js`: options check, `start()` and `stop()`, `devicemotion` with the 1 s missing-sensor check, the frame loop, `steps:taken` with its source and `ui:setting-changed`. _Criteria: 2.1, 2.3, 2.4, 3.1, 3.6, 3.8, 5.1, 6.1–6.5_
- [ ] 6. Hold-to-walk button and WASD keys in `web.js`: the `tv-walk-button` class, styles through `element.style` only, pointer, Space and Enter, modifiers and text fields, `blur` and hidden pages, and accessibility. _Criteria: 3.2–3.5, 3.7_
- [ ] 7. Docs: `sdk/steps/README.md`, and `integration-notes.md` with what other components need, restyling the button from the ui stylesheet, helpers for `sdk/shared/`, the device checklist and Kiro usage. _Criteria: 6.6_
