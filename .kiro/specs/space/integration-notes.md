# Space: integration notes

What other parts of the repo need from the space component. This window only touched `sdk/space/`, `vendor/three/`, `tests/space-*.test.mjs`, `tests/fixtures/space-*` and this spec folder, so everything below is for whoever owns those files.

## The scene check (`scripts/checks/scenes.mjs`)

The steering asks the check to catch unknown abilities, references to objects that don't exist, missing models, textures and sounds, sounds without captions, and invalid addon settings. `validateScene` does all of it except the addon settings themselves.

1. For each `apps/<app>/scene.js`, import it. It's a pure file, so Node can load it: `const { scene } = await import(pathToFileURL(join(project.root, app, 'scene.js')).href)`. The check becomes `async`, which `check.mjs` already allows, because it awaits each check.
2. If the import throws, or there's no `scene` export, report one problem on `apps/<app>/scene.js` with the error message, and say that scene.js must `export const scene = { scenes: [...] }`.
3. Call `validateScene(scene, { fileExists, addonNames })` from `sdk/space/core/scene-format.js`, which the check may import, because it's pure:
   - `fileExists = (path) => project.fileSet.has(`${app}/${path}`)`. `fileSet` has exact case, so a path that differs only by case is reported as missing, as GitHub Pages would. For a clearer message, look the path up in `project.lowerFiles` first and use `describeLookup`'s case wording.
   - `addonNames`: the folders under `sdk/addons/`, from `project.dirSet` (`/^sdk\/addons\/[^/]+$/`).
4. Report each problem as `{ file: 'apps/<app>/scene.js', message: `${where}: ${message}` }`. The `where` already names the scene, the object or sound, and the field, such as `scene "kitchen-fire", object "pan-fire", abilities.use.items[0]`, and every message says how to fix it.
5. Addon settings: `validateScene` only checks that each addon's settings are an object. Suggest a convention: each addon's `core.js` exports `checkSettings(settings)` returning a list of messages, and the scene check calls it for each addon in `scene.addons`. The events-ui spec already has `checkTimerSettings`.
6. Keep the asset size note and the warning above about 10 MB as they are.
7. Update `tests/check-scenes.test.mjs`: it expects the note "scene.js validation comes with the space spec.", and its fixture apps need a valid and an invalid `scene.js`. Then update the Scenes row in `scripts/README.md`.

## `sdk/index.js`

- **Import map.** Every app page lists `"three": "../../vendor/three/build/three.module.js"` and `"three/addons/": "../../vendor/three/examples/jsm/"`, and its CSP keeps `img-src 'self' blob:` and `connect-src 'self' blob:`, because `GLTFLoader` unpacks textures from `.glb` files into `blob:` URLs. `tests/fixtures/space-demo/index.html` is a working example with its hash.
- **Create.** `createSpace({ scene, events, settings, container: document.body, orientation, movement, hand })`. `orientation` and `movement` are the component objects; the space calls `getRotation()` and `getPosition()` every frame. `hand` is the hand component, for `getState()`. Its gestures arrive on the bus.
- **Start in the tap.** In the ui's `onStart(settings)`, call `space.start(sceneId)` before awaiting anything, after `orientation.requestPermission()`. Everything in `start()` up to its first `await` runs inside the tap, so the audio context starts. With a scenario picked on the start screen, pass its id; otherwise call `start()`.
- **Errors.** `start()` rejects with an `Error` named `SceneError` when scene.js is invalid. Its `message` lists every problem and its `problems` property has them as `{ where, message }`, for the error screen. Load failures reject with an error naming the file, what uses it and the scene.
- **Steps' bounds.** `walkingArea(room)`, exported from `sdk/space/index.js`, gives the walking area of any scene from scene.js without loading it: `createMovement({ ..., bounds: { area: walkingArea(scene.scenes[0].room) } })`. After `start()`, `space.getBounds()` returns the current one. It's the same `{ minX, maxX, minZ, maxZ }` rectangle steps takes as `bounds.area`, and both keep the player 0.3 m inside it.
- **Scenarios.** For the scenario menu, `scenarios = scene.scenes.map(({ id, title }) => ({ id, title }))`, and `onScenario(id)` calls `space.loadScene(id)`. On `scene:loaded`, steps needs the new scene's area and the player back at the center. The steps spec has neither yet (see below).
- **Rules and actions.** Pass `actions: { show: space.show, hide: space.hide, open: space.open, setText: space.setText, endGame: space.endGame }` to `createRules`. `space.playSound(id)` and `space.stopSound(id)` should reach `main.js` too, for sounds such as a lock clicking.
- **Captions.** Wire `sound:played { caption }` to `ui.showCaption(caption)`. For `loop: true` sounds, the ui can keep the caption up until `sound:stopped { id }`.
- **The end.** The space stops gestures at any `game:ended`, from `endGame()` or the timer's `{ result: 'timeout' }`, until the next `scene:loaded`.

## Contract additions

The shared contract doesn't fix event details, so these are the ones the space uses. Every `object:*` event's `id` is the object the player acted on, so `on('object:accepted', 'lock', ...)` works.

| Event | Detail | New? |
|---|---|---|
| `object:picked` | `{ id }` | |
| `object:accepted` | `{ id, item }` | `item` added |
| `object:rejected` | `{ id, item, hint }` | `id` and `item` added |
| `object:opened` | `{ id }` | |
| `object:turned` | `{ id, value }` | `value` added |
| `object:used` | `{ id, item, progress }` | new, from the review |
| `object:completed` | `{ id, item }` | new, from the review |
| `hint:shown` | `{ id, text, kind }` | `kind` is `clue`, `locked` or `rejected` |
| `scene:loaded` | `{ id }` | |
| `sound:played` | `{ id, caption, loop }` | new |
| `sound:stopped` | `{ id }` | new |
| `game:ended` | `{ result }` | |

The space listens to `hand:tapped`, `hand:held`, `hand:used`, `hand:released`, `hand:lost`, `game:ended` and `ui:setting-changed` (`sound`, `reduceMotion` and `seated`).

## Conflicts with the other specs

These come from the specs the other windows had pushed by Nov 30. The space follows the decisions made in this window's review.

- **events-ui, hints.** Its 4.9 shows a hint for `object:rejected { hint }` and emits `hint:shown { text }` itself, and its design says only the ui emits `hint:shown`. The space now emits `hint:shown { id, text, kind }` for clues, locked objects and rejections. The ui should show hints from `hint:shown` alone, so a rejection doesn't show twice, and shouldn't emit `hint:shown` again for them. `ui.showHint(text)` for the app's own hints can still emit `hint:shown { text }` without `kind`.
- **events-ui, report.** It counts every `hint:shown` as a hint and every `object:rejected` as a mistake, so a rejection would count twice. Suggest: mistakes from `object:rejected`, and hints from `hint:shown` whose `kind` isn't `rejected`.
- **events-ui, settings.** Its settings list and `setSetting` have no `sound`, and its "Not in this spec" lists the sound setting. The review decided the name is `sound`: `ui:setting-changed { name: 'sound', value }`, and `settings.sound === false` starts muted.
- **hand (no spec pushed yet).** The space needs:
  - `hand:released` only for letting go: the open hand, or the touch and mouse equivalent. Not when a finger lifts after a hold, or a touch player could never press and hold on the fire while holding the extinguisher. The space ends a hold by itself when a pointer lifts.
  - `hand:held` when a pinch or press is kept, each time, including while an object is already held.
  - `getState().visible` true only while the camera sees the hand. Sweeping is required only then.
  - `getState().pinch` from 0 to 1. A hold ends when it falls below 0.4 after rising above 0.6. Reporting 1 while a touch press is held is fine, and so is always 0.
  - `point` across and down the canvas, which fills the window in the apps.
- **steps.** Its `createMovement` takes `bounds` once. Several scenes need `setBounds(bounds)` and a way to put the player back at the center, such as `reset()`, called on `scene:loaded`.
- **orientation.** No conflict: its identity rotation looks along −Z with +Y up, as the space expects.

## Helpers that could move to `sdk/shared/`

- `sdk/space/core/math.js`: vector and quaternion helpers (`rotate`, `axisAngle`, `multiply`, `normalize`). Orientation will have quaternion code too, so this is the start of `sdk/shared/math.js`.
- `sdk/space/core/room.js`: `PLAYER_RADIUS` (0.3 m) and the area rectangle, which steps also uses, with its own copy of the radius.
- `isId` and `isColor` from `scene-format.js`, if addons check their own settings.
- `easeInOut` from `motion.js`, if the watcher addon animates.

## Steering updates for whoever owns the steering

- product.md says "One player and one space per app. No multiplayer and no moving between scenes." Apps can now have several scenes, switched with `loadScene(id)`, for the Fire Drill scenarios.
- product.md lists the object abilities as "pick up, accept, turn, open, clue". Add `use`.
- structure.md describes `scene.js` as one space. It's now `export const scene = { title, notice, calmMode, walking, addons, scenes: [...] }`, and each scene has its own id, title, room, objects and sounds.
- The README's device checklist could add: the space renders on iOS Safari and Android Chrome, sound starts after the Start tap, captions show with the phone on silent, holding and using work by touch, and a scanned room lines up after calibrating.

## Built-in shapes

Objects and plain-room furniture can be `{ shape, size, color }` instead of a `.glb`. This adds no new events or options.

- **Scene check:** nothing extra to do. `validateScene` checks shapes and furniture, and calls `fileExists` only for real files, including furniture models.
- **App interview:** when the developer has no model files, the interview can offer shapes. `shape`, `size`, `color` and `furniture` are in the JSDoc types it reads. Its abilities list (pick up, accept, turn, open and clue) is also missing `use`.
- **Apps:** the escape room and Fire Drill can use shapes for anything that has no model yet, and swap in a `.glb` later. A shape's position is its center, while a model's is its origin, which is often its bottom center, so the y changes in the swap.
- **Steering:** tech.md says models are `.glb`. Shapes are now the other option, so an app can be built and played before it has any assets.

## Not tested here

Real phones, sensors, the camera hand, sound you can hear (the demo's sound is silent), frame rate on a mid-range phone, and the 360° background and positional sound on phones. The headless browser runs with software WebGL, so it shows that everything works, not how fast.

## Kiro usage

- **One-pass spec review.** Kiro wrote requirements, design and tasks together and listed eight points to approve. The user approved them with four additions: `hint:shown` with a `kind`, a title for every scene, a generic `use` ability for Fire Drill's Squeeze and Sweep, and `sound` as the setting's name. Kiro updated all three files before any code (`24f3f31`).
- **Reading the other windows' specs.** Before designing the `use` ability, which depends on how the touch fallback reports holds, Kiro read the specs the other windows had pushed (events-ui, orientation, steps and app-interview) from GitHub. It matched the shapes they use, such as steps' `bounds.area` rectangle, and listed the conflicts here instead of editing their files.
- **Verified vendoring.** The Three.js tarball's sha512 matched the npm registry's `integrity` before anything was copied, and `tests/space-vendor.test.mjs` pins each file's sha256 (`8742b28`).
- **A browser test without a browser test framework.** The checks skip `tests/fixtures/`, so `tests/space-demo.test.mjs` runs the CSP, inline, paths and imports checks on the demo page; the failing first run printed the import map's correct hash. `headless.mjs` drives headless Edge over the DevTools protocol, using Node's built-in `WebSocket` and the repo's own server, and the demo's scripted run passed 63 checks there. Kiro read screenshots to check the lighting, the reticle and outline, and the held key. A first version that used `--dump-dom` stopped returning results once the checks waited for animation frames, which led to the rewrite.
- **Tests that pushed back.** Two expectations in the ability tests were wrong, not the code: a chest that had already taken its key can't be targeted, and `object:used` at 16 ms frames goes out every 112 ms, so 36 times in 4 seconds.
- **Shapes follow-up.** The user asked for shapes after PR #7 merged. Kiro added them to this spec first (`1094048`), then built them on `feature/space-shapes`. A pure test poses each unit shape's corners the way Three.js does, scale and then rotation, to check that sizes and plane facings come out right. The demo's scripted run grew to 75 checks, with furniture, a ball, a bin, a lever and a poster made only of shapes.
