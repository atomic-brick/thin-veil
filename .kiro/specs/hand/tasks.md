# Hand: tasks

- [x] 1. Vendor MediaPipe tasks-vision 1.2.3 and the hand model
  - Check the package integrity against the npm registry, copy `vision_bundle.mjs`, `wasm/` and `LICENSE`, download `hand_landmarker.task` (float16, latest)
  - Write `vendor/mediapipe/README.md` with each file's size and sha256
  - _Requirements: 7.1, 7.2, 7.3_

- [x] 2. Pin the vendor files in a test
  - `tests/hand-vendor.test.mjs` checks each file's size and sha256 and that no other files are present
  - _Requirements: 7.3, 8.2_

- [x] 3. Seeded fixture script and synthetic fixtures
  - `tests/fixtures/hand-make-fixtures.mjs` and `tests/fixtures/hand-*.synthetic.json`
  - `tests/hand-fixtures.test.mjs` checks a fresh run matches the committed files
  - _Requirements: 8.1_

- [x] 4. Landmark measures in `core.js`
  - `pinchRatio`, `wristAngle`, `pinchPoint`, `mirrorLandmarks`, with tests
  - _Requirements: 3.1, 3.2, 3.3, 8.2_

- [ ] 5. Pinch, tap, hold and release in the classifier
  - `createGestures` with hysteresis, `hand:tapped`, `hand:held`, `hand:released` and `getState()`, with fixture tests
  - _Requirements: 3.4, 4.1, 4.2, 4.3, 4.5, 4.7, 4.8, 8.2_

- [ ] 6. Use, lost and the low-light tip in the classifier
  - `hand:used`, `hand:lost`, `hint:shown`, smoothed `wristTurn`, with fixture tests
  - _Requirements: 3.2, 4.4, 4.6, 4.7, 6.1, 8.2_

- [ ] 7. Camera and detection in `web.js`
  - Lazy load, GPU then CPU, rear camera or opted-in mirrored webcam, rAF loop at most 30 a second, skip unchanged frames, stop on hidden tab and `stop()`, errors
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.1, 2.2, 2.3, 2.4, 2.5_

- [ ] 8. Hand marker
  - `.tv-hand-marker`: ring, filled, held with a second ring, fades out
  - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [ ] 9. Public API, component README and integration notes
  - `sdk/hand/index.js` with JSDoc, `sdk/hand/README.md`, `.kiro/specs/hand/integration-notes.md`
  - _Requirements: 1.1, 3.4, 6.1_
