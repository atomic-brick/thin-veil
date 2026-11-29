# How Kiro was used

This file records how Kiro's specs, steering and hooks were used to build ThinVeil. It describes only what actually happened in this project, and each entry names the spec, hook or commit it describes.

## 1. Steering, written through an interview (Nov 29, 2026)

**Commits:** `7bb8ba1` (chore: license and steering), `d8aeda0` (chore: review specs in one pass)
**Files:** `.kiro/steering/product.md`, `tech.md`, `structure.md` and `conventions.md`, all with `inclusion: always`, so Kiro loads them in every chat.

- The user described the product: what the SDK does, its components, how calibration and the hand gestures work, and the escape room app.
- Kiro then interviewed the user about everything that wasn't decided yet, one question at a time, with a recommendation for each. The 18 questions covered the language and build setup, rendering, hand tracking, the Content-Security-Policy, asset formats, cameras, browser support, deployment, testing, how apps use the SDK, the scene check, the folder layout, sharing pure code, code style, the workflow, the schedule and cut order, accessibility, and scope limits.
- Before recommending versions and rules, Kiro checked them against primary sources:
  - the npm registry, for Three.js 0.187.0 and `@mediapipe/tasks-vision` 1.2.3
  - the Three.js r187 release, and Three.js source files on GitHub: which files `three.module.js` and `GLTFLoader.js` import, and how the r187 `GLTFLoader` loads textures packed inside `.glb` files
  - Google's `mediapipe-models` storage bucket, for the hand model's size
  - MDN's browser compatibility data, for `'wasm-unsafe-eval'`
  - caniuse data, for import maps on iOS Safari
  - the Three.js r163 release notes, which removed WebGL 1 support
- Some decisions came straight from those checks. `three.module.js` imports `three.core.js`, so both files are vendored. `GLTFLoader` reads packed textures with `fetch()` on `blob:` URLs, so the CSP's `connect-src` allows `blob:`.
- When decisions conflicted or left gaps, Kiro pointed them out and asked instead of deciding. Examples: an asset-size check against an earlier "guideline only" decision, the import rule against the split between pure and browser files, schedule items with no day or with dependencies scheduled later, and walking having no fallback for desktop or seated players.
- Kiro showed all four drafts for review, listed the eight places where it had filled in or adjusted details, and wrote the files only after the user approved them.
- Later, the user changed the spec workflow so that requirements, design and tasks are reviewed together in one pass. Kiro updated `conventions.md` in `d8aeda0`.
