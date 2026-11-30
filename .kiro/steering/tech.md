---
inclusion: always
---

# ThinVeil: tech

## Stack
- Plain JavaScript ES modules, with no build step. GitHub Pages serves the repo exactly as committed.
- No TypeScript. JSDoc types give editor hints (see conventions.md).
- Node 22 or later for tests and scripts. `package.json` sets `"type": "module"` and has no dependencies, so `npm test` and `npm run check` work right after cloning, without `npm install`.

## Third-party libraries
- Load them as browser-ready ES modules from `vendor/`, never from a CDN, so the apps keep working if a CDN is slow or down during judging.
- Copy only the files we use, plus the files those import. Keep each library's license file in its vendor folder. Keep every vendor file under GitHub's 50 MB warning limit.
- **Three.js r187** (npm 0.187.0), pinned, in `vendor/three/`, keeping Three.js's own folder layout:
  - `build/three.module.js`, plus `build/three.core.js`, which it imports
  - `examples/jsm/loaders/GLTFLoader.js`, plus `examples/jsm/utils/BufferGeometryUtils.js` and `examples/jsm/utils/SkeletonUtils.js`, which it imports
  - each page's inline import map maps `three` and `three/addons/` to these files
- **MediaPipe Hand Landmarker:** `@mediapipe/tasks-vision` 1.2.3 (Apache-2.0), pinned, in `vendor/mediapipe/`: `vision_bundle.mjs`, the WebAssembly files it loads (the largest is 14.7 MB), and the `hand_landmarker.task` model (float16, version 1, 7.8 MB) from Google's `mediapipe-models` bucket.

## Rendering and performance
- Three.js renders the virtual space. Rendering stays inside the space component, and apps never call Three.js directly unless they want to.
- Three.js r187 needs WebGL2.
- Target mid-range phones. Keep scenes light. Frame-rate budget: 30 fps minimum.

## Assets
- Models: `.glb`. Textures: JPEG, or WebP only when transparency is needed. No KTX2, Draco or meshopt for now.
- Object textures at most 1024 px, and a 360° background at most 4096 × 2048. These are written rules, not checked.
- Guidelines: keep each app's own models, textures and sounds to roughly 10 MB in total, not counting vendor files. Keep models low-poly. Prefer fewer, well-chosen assets over many.
- Every asset must be free to use (CC0 or the user's own) and credited in the README.

## Sound
- MP3 files from our own site, played by the space component, so a sound can come from an object's position.
- Sound starts with the same Calibrate or Start tap that asks for motion permission, because browsers only allow sound after a tap.
- Every sound has a caption (see product.md). iPhones on silent usually mute web audio, so captions matter even when the player hasn't turned sound off.

## Hand tracking
- Load MediaPipe only when hand mode is first needed (see product.md), with a progress indicator.
- Run detection on a small video (about 256 px), at about 15 detections per second, separate from the render loop. Use the GPU option when available. Skip frames that haven't changed.
- Mirror the desktop webcam.
- Stop the camera when the tab is hidden or the game ends.

## Sensors and permissions
- iOS only allows the motion permission request during a tap. Show the explanation next to the Calibrate or Start button, and request permission in that button's tap.
- A sensor counts as missing when no readings arrive shortly after permission is granted, because some browsers have the API but never send data.
- The camera and motion sensors need HTTPS or localhost. GitHub Pages provides HTTPS.

## Security and privacy
- Every HTML page has a Content-Security-Policy meta tag that allows only what the page needs. The full policy for an app page:
  - `default-src 'self'`
  - `script-src 'self' 'sha256-<import map hash>' 'wasm-unsafe-eval'`: the hash allows the page's inline import map, and `'wasm-unsafe-eval'` lets MediaPipe run WebAssembly
  - `worker-src 'self' blob:`, in case MediaPipe or Three.js use workers
  - `img-src 'self' blob:`, for textures that glTF files unpack in memory
  - `connect-src 'self' blob:`: model and WebAssembly files load only from our own site, and Three.js reads unpacked glTF textures with `fetch()` on `blob:` URLs
- Pages that need less, such as the landing page, leave out the parts they don't use. No page allows `data:`.
- No inline scripts other than the import map, and no inline event handlers. No inline CSS: no `<style>` blocks or `style="..."` attributes. All styles go in `.css` files. Setting styles from JavaScript is fine.
- Never commit secrets anywhere in the repo, including `.kiro/settings`. The app never needs one, because everything it loads is public. Environment variables are for local scripts only.
- The player's settings are the only thing stored on the device, in localStorage. The session report is saved only when the player downloads it, as a JSON or CSV file made on the device.

## Browser support
- Phones: Safari on iOS 17 or later, and current Chrome on Android. Desktop: current Chrome, Edge, Firefox and Safari. Best effort: Samsung Internet and Firefox on Android.
- Detect features, not browser names. `sdk/support.js` is a plain script, not loaded through the import map, so it still runs when import maps are missing.
- Missing import maps or WebGL2: show "not supported" with the reason.
- Missing motion sensors or camera on a touch device, which is common in in-app browsers such as WhatsApp, Instagram and Facebook: show "Open this page in Chrome or Safari for the full experience" and keep touch play working. Seated play turns on when the motion sensors are missing. Desktops never get this message.

## Deployment
- GitHub Pages, "Deploy from a branch", main, root folder. An empty `.nojekyll` file makes GitHub serve every file as committed. The root `index.html` links to both apps. Site: https://atomic-brick.github.io/thin-veil/
- The user turns this on once: Settings → Pages → Source → "Deploy from a branch" → main / root. Remind them in the README and in the final summary.
- Publishing `.kiro` on the site is fine.

## Local and phone testing
- `node scripts/serve.mjs` runs a local server with no dependencies. It serves `.wasm`, `.glb`, `.mjs` and `.task` files with the correct types. It serves only files inside the repo folder, never `.git`, and listens only on localhost.
- The simplest phone test is the live site, after the pull request is merged.
- Optional extras, described in the README: Android Chrome USB forwarding (`chrome://inspect`), and for iPhones a Cloudflare quick tunnel (`cloudflared tunnel --url http://localhost:8080`). The tunnel sends test traffic through Cloudflare and needs `cloudflared` installed.

## Tests
- Node's built-in test runner (`node --test`), run with `npm test`. Test files are `tests/*.test.mjs`.
- Tests cover the pure logic: calibration math, step counting, gesture detection, object abilities, events and the timer.
- Fixtures live in `tests/fixtures/`. Real samples are recorded with `tools/recorder/`: a 10-step walk, standing still, turning in place, quick pinch, held pinch, wrist turn and open hand. Until they're recorded, tests may use synthetic data, in files ending in `.synthetic.json` with `"source": "synthetic"`.
- Test what must not trigger as well as what must. Standing still or turning in place counts 0 steps. A hand moving without pinching doesn't grab. A recorded 10-step walk counts 10 steps, give or take one.
- The recorder page records motion-sensor data during a walk, or hand landmarks during gestures, and saves the result as JSON through a download button. It saves landmark coordinates only, never camera images. It sends nothing and follows the same CSP and privacy rules as the apps.
- Anything that needs real sensors, a camera, WebGL or the CSP is tested by hand, using the device checklist in the README. Test the CSP early on Android Chrome, iOS Safari and desktop Chrome.

## Checks (`npm run check`)
Each check fails with a clear message, except where noted.
- **Import map hash:** recomputes each inline import map's sha256 the way the browser does, and fails if the CSP doesn't match.
- **Inline code:** fails on any inline script other than the import map, any inline event handler (`on...=`), and any inline CSS.
- **Paths:** fails on any file path starting with `/`, and on any script, style, image, model or sound loaded from another site. Covers HTML, CSS and JS.
- **Imports:** every relative JS import, every local `src` and `href` in HTML (including links between pages), every path in an import map, and every `url()` in CSS must point to an existing file with exactly the right filename case. The check follows imports into `vendor/`. It fails if a page's code imports a bare name, such as `three`, that the page's import map doesn't list. It compares file names with the names Git tracks, and when they differ only by case, it says to rename the file with `git mv`.
- **Pure files:** fails if a pure file (see structure.md) uses a browser global (`window`, `document`, `navigator`, the DOM, WebGL, camera or sensor APIs), reads the clock (`Date.now()`, `performance.now()`), or imports anything other than pure files from its own component and `sdk/shared/`. It also runs on each app's `scene.js`.
- **Syntax:** runs `node --check` on every JS file we write, skipping `vendor/`.
- **Scenes:** validates each app's `scene.js`: unknown abilities, references to objects that don't exist, missing models, textures or sounds, sounds without captions, and invalid addon settings. It prints each app's total size of models, textures and sounds, and warns above about 10 MB without failing.

## Kiro hooks
- Run `npm test` when files in `sdk/` or `tests/` are saved.
- Run `npm run check` when HTML, CSS or JS files are saved.
