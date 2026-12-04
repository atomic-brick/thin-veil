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

## 2. Folder structure, project checks, local server and hooks (Nov 29, 2026)

**Branch:** `feature/folder-structure`
**Commits:** `c253dad` (chore: folder structure), `95d450c` (chore: project checks), `cb30d6e` (chore: local server), `bf8aec6` (chore: kiro hooks)
**Hooks:** `.kiro/hooks/test-on-save.json`, `.kiro/hooks/check-on-save.json`

- **Steering in use:** Kiro built the folders from `structure.md`, and the checks, the server and the hooks from the lists in `tech.md`. Before creating anything, it showed the exact list of 27 files for the folder structure, and the user approved it.
- **No separate spec:** the user asked for the checks, the server and the hooks in this branch as separate commits, without a spec. The rules in `tech.md` served as the requirements.
- **Conflicts raised first:** Kiro pointed out that pushing the folder structure before the check scripts existed would break the rule that `npm run check` must pass before every push. The check scripts, the server and the hooks then went into the same branch, so the push follows the rule.
- **A decision held back:** the scenes check only adds up asset sizes for now. Validating `scene.js` needs the scene format, which the steering says to design with the space spec and grow only when an app needs a field.
- **Checks tested on fixture projects:** `tests/fixtures/checks/good/` passes every check, and `tests/fixtures/checks/bad/` breaks each rule on purpose. The expected hash values in the tests were computed separately with `node:crypto`, and the fixture's import map hash was computed two ways, with the check's own HTML reader and with a plain regex, which agreed.
- **Hooks:** created with Kiro's `createHook` tool. Each file has `"version": "v1"`, a `PostFileSave` trigger and a command action. Kiro tested both path matchers against Windows and forward-slash paths. The user then switched both hooks on in Kiro's Agent Hooks panel, and commit `7413976` (chore: enable hooks) records this as `"enabled": true` in each file.
- **Results before the push:** `npm test` passed 54 tests: 47 for the checks and 7 for the server. `npm run check` passed all 7 checks, run with Node 26.13.1 on Windows.

## 3. Pull requests with the GitHub CLI (Nov 30, 2026)

**Pull request:** #2, from `fix/pr-workflow`, merged in `32ec9fa`
**Commit:** `313b2b1` (docs: create and merge pull requests with gh)

- The pull request rule in `conventions.md` changed. Before, Kiro gave a compare link and a description ready to paste, and the user created and merged each pull request on GitHub.
- Now Kiro creates each pull request with `gh pr create`, with a title and a description covering the spec, the changes and how they were tested, and shows the user its link.
- Kiro merges a pull request only after the user approves it, with a merge commit (`gh pr merge --merge`), not squash or rebase.

## 4. The new-app interview (Nov 30, 2026)

**Branch:** `feature/app-interview`
**Spec:** `.kiro/specs/app-interview/`, committed in `377ff65` before any of its tasks
**Steering:** `.kiro/steering/new-experience-interview.md`, with `inclusion: manual`
**Commits:** `410c37d` and `981613c` (the interview), `ca35b84` (the test), `0a7fbab` (README and structure.md), `e7a746e` (product.md)

- **Spec first, one review:** Kiro wrote the requirements, design and tasks together, as `conventions.md` asks, and listed six decisions for the review. The user approved the spec with all six.
- **Kiro's docs changed the design:** the user had asked for a manual hook to start the interview. Kiro checked its own docs, which say Kiro IDE 1.x can't create manual hooks and recommend a manual steering file for on-demand work, since Kiro lists those as slash commands (https://kiro.dev/docs/ide/whats-new-v1/hooks). So the interview starts with `/new-experience-interview`, and there's no hook.
- **Conflicts raised before building:** `product.md` listed the interview under "Planned later", the SDK has no scene format yet, and `conventions.md` requires spec approval before code, which adds a second review point to the interview. The user chose to build the interview now. It reads the scene format from the SDK, so until the SDK has one, it stops after an app's spec.
- **One source of truth:** the interview file points to the always-on steering for the spec format, the folder layout, the CSP, captions and the rules for spooky apps, instead of repeating them.
- **Tests:** `tests/steering.test.mjs` checks every steering file's front matter. The interview must stay `inclusion: manual`, or it would start in every chat, and the four project files must stay `inclusion: always`. The interview itself hasn't been run yet.
- **Hook fix in the same branch:** `4723839` moved `timeout` from `action` to the hook level in both hook files, where Kiro's docs put it (https://kiro.dev/docs/hooks).

## 5. Building the SDK in five parallel windows (Nov 30, 2026)

**Branches:** `feature/orientation`, `feature/steps`, `feature/hand`, `feature/space` and `feature/events-ui`, all created from main at `32ec9fa`
**Specs so far:** `.kiro/specs/orientation/` (`047d297`), `.kiro/specs/steps/` (`b76e43c`), `.kiro/specs/space/` (`d0ad0da`) and `.kiro/specs/events-ui/` (`1b65acf`), each its branch's first commit

- **Five windows, five worktrees:** the user split the SDK's core components across five Kiro windows working at the same time: orientation with calibration, steps, hand, space, and events with ui. Each window has its own git worktree and branch, so each one works in its own folder.
- **Shared contracts in the prompt:** every window's prompt included the same shared contracts. The specs refer to them for each component's factory function, the options it gets, such as the event bus, the heading and the player's settings, and the events it sends. For example, `.kiro/specs/steps/requirements.md` says movement gets the event bus as `options.events` and the heading as `options.getHeading()`, and sends `steps:taken`.
- **Gaps listed, not decided:** where a spec needs something the contracts don't cover, it lists it for review. `.kiro/specs/space/design.md` proposes a `sound:played` event so the ui can show captions, and asks the ui window to confirm the name of the sound setting.
- **Spec review before any code:** each window wrote its spec first, and the user reviewed it before any code was written. On the four branches with commits so far, the spec is the first commit. The reviews of the steps and events-ui specs each added a second spec commit before any code: `docs: steps spec additions from review` and `docs: events-ui spec review changes`.

## 6. Integration (Dec 1, 2026)

**Branch:** `feature/integration`
**Spec:** `.kiro/specs/integration/` (`requirements.md`, `design.md`, `tasks.md`), with tasks 1 to 10 in `tasks.md`

- **Spec first, one task per commit:** the integration work is split into the ten tasks in `.kiro/specs/integration/tasks.md`. Each task has its own commit and its box ticked in that commit. For example, `0b153f4` is the optional timer and per-app settings (task 7), `5660093` is the watcher and the scenes check (task 8), and `040f16a` is the landing page (task 9).
- **Integration notes feed the work:** each component's spec has an `integration-notes.md` (for example `.kiro/specs/steps/integration-notes.md`). The first integration tasks apply them: the ui reads hints from `hint:shown`, and movement gets `setBounds()` and `setPosition()`.
- **Spec changes found while building:** the spec was extended after review: custom endings and the end screen delay, the optional timer (Pressure mode), and the watcher. The steering file `product.md` was updated to match (the `use` ability, `endings`, Pressure mode, and Fire Drill having no calm mode).
- **The hand, after the hand branch merged:** after merging main, the integration spec got requirements 14 to 16 and tasks 11 to 13 (commit `0157048`), written from `.kiro/specs/hand/integration-notes.md`. Touch and mouse as hand gestures moved from `sdk/index.js` into `sdk/hand/pointer.js`, with release added (task 11). `ui.showMessage()` came next, so the camera's notices aren't counted as hints (task 12). Then the camera hand was plugged into `sdk/index.js` behind a "Hand mode" toggle (task 13).
- **A README example that is tested:** the README's "Using the SDK" section has a `scene.js` and a `main.js` example. `tests/integration-readme.test.mjs` reads them from the README, checks that the scene is valid and that `main.js` only imports names `sdk/index.js` exports.

## 7. Stronger gestures

**Branch:** `feature/gestures`, from `origin/main` at `644c1fc`
**Spec:** `.kiro/specs/gestures/` (`requirements.md`, `design.md`, `tasks.md`), committed first as `678dde4`

- **Spec, then six tasks, one commit each:** `bb64a30` (tracking quality), `0f89479` (twist and pull logic), `ba5cefe` (twist, pull and the held object in the browser), `f7b5ac6` (hold ring, aiming label, haptics) and `7ddc025` (gesture coach). Each commit ticks its box in `.kiro/specs/gestures/tasks.md`. The sixth task is the docs and the space demo.
- **The pure parts have tests:** the One Euro filter and the same gestures at 15, 20 and 30 detections a second (`tests/hand-quality.test.mjs`), twist, pull and the `pull` checks in `validateScene` (`tests/space-manipulation.test.mjs`), the aiming label (`tests/space-label.test.mjs`), the hold ring and haptics (`tests/hand-feedback.test.mjs`) and the coach (`tests/hand-coach.test.mjs`).
- **Decisions the spec records:** `pull` together with `open` means the pull opens the object, a pull can't go with `pickUp` or `turn`, and the coach flag is saved under the app's settings key with `:coach` added.
- **Only by hand:** the camera, vibration, the label and held object on screen, and the practice card follow the device checklist. The space demo's scripted check has new steps for the label, twist and pull, which need the headless browser (`tests/fixtures/space-demo/headless.mjs`).

## 8. Restyling the Silent Study

**Branch:** `feature/study-restyle`, from `origin/main` at `604c6e2`
**Spec:** `.kiro/specs/study-restyle/` (`requirements.md`, `design.md`, `tasks.md`), committed first as `d145249`

- **Spec, then one commit per task:** `2da3f38` (candle, moonlight, fog, dust and the room's materials), `7574227` (furniture and the faint glows on the puzzle objects), `c4dc15a` (the watcher addon's new settings), `3b7b5c8` (the ghost's figure and look), `38e68c5` (the sounds) and `a56fad8` (the theme, story lines and candle timer). Each commit ticks its box in `.kiro/specs/study-restyle/tasks.md`.
- **Two windows at once:** another window restyled `apps/fire-drill/` while this one changed only `apps/escape-room/`. The SDK's `sdk/space/` and `sdk/index.js` were left alone because that other window was editing them.
- **Conflicts raised before building, decided by the user:** the spec found three clashes between the request and the SDK or the existing tests. The drawer can't open by pulling, because the SDK can only unlock an object by opening it, so it stays locked and opens when the music box is wound. The sounds are `.wav` files listed in `scene.js` with captions, even though the scene format only accepts `.mp3`, because an SDK pull request that adds `.wav` is coming from another window. The ghost's transparency, glow, float and flicker became generic settings of the watcher addon, not drawing code in `main.js`. The user also let `tests/escape-room.test.mjs` change where it pinned the old look.
- **The watcher's new settings:** `opacity`, `glow`, `bob` and `flickerWhenSeen`, with tests in `tests/watcher-look.test.mjs` that replay time from a parameter. The addon can't know where the player looks, because `sdk/index.js` doesn't pass `orientation` to addons, so it has `setOrientation()` and `main.js` calls it once. The glow is three nested translucent ellipsoids, because a figure has one opacity and no glow of its own.
- **Sounds made by a script:** `apps/escape-room/assets/make-sounds.mjs` writes the eight `.wav` files from sine waves and seeded noise, so they are our own work and the same on every run. `tests/escape-room.test.mjs` checks each file's header, that every sound has a caption, and that `main.js` plays every sound that doesn't start with the scene.
- **The `.wav` workaround, and its removal:** the scene format only accepted `.mp3` when the sounds were committed, so `npm run check` failed its scenes check for each of the eight `.wav` files, and the escape room's scene test let only that message through. After the SDK's `.wav` pull request (#17) merged into main, the branch merged main and the test's filter was removed in `test: drop the wav workaround`.
- **A new direction, on the same branch:** the user then asked for a realistic room and a photo ghost. Kiro extended the spec first (requirements 8 to 10 in `.kiro/specs/study-restyle/`, committed as `docs: realistic room and photo ghost spec`), then built it in five commits: `tools/polyhaven.mjs` (a Node tool that packs a Poly Haven model's glTF, `.bin` and images into one `.glb`, tested with a fixture and a fake `fetch`), the downloaded textures and models, the scene, the watcher's `figure` setting and the locked-door label.
- **Checked against the live API first:** Kiro read the Poly Haven file list and the info of three assets before writing the tool, which showed the glTF's `include` list and each texture's real size (2.5 m, 2 m and 1.8 m). The textures repeat by those sizes, and a test checks the repeats. The models' real sizes came from their accessors, and a test checks that the clock, table and chair rest on the floor and that the candle shows in the mirror from the middle of the room.
- **A model left out:** the gothic cabinet was downloaded, and then dropped and deleted, because at real size (1.72 × 2.36 × 1.13 m) it doesn't fit the 4 × 4 m room with the door, the window, the bookshelves and the ghost's corner.
- **A limit of the brief, reported:** the user asked for the photo ghost in `sdk/addons/watcher/` only, but a photo on a plane needs Three.js, and only `sdk/space` may import it. The watcher validates `figure`, turns it to face the player and asks the space for it, falling back on its shapes with a console warning, until `addActor` in `sdk/space` can draw it.
- **Actors can be a photo:** at the user's request, `sdk/space/web/actor.js` got an image look (`feat: actors can be a photo`), which the first version of the photo figure needed. Because three.js is a bare import in the browser, its test gives Node the page's import map with `module.registerHooks`, so the real three.js builds the figure, and a fake page gives the image loader an image.
- **A scarier ghost:** the user then asked for a ghost that moves only when unseen, in jerky snaps, in stages, in a mirror, with proximity effects and 3D sounds. Kiro added the spec (requirements 11 and 12) first, then built each as its own commit: `moveWhenUnseen` (`feat: watcher moves only when unseen`), `jerkyMotion`, `stages`, the mirror reflection, the `setLight` action with light ids and `watcher:distance`, and sounds that follow an actor. The pure parts are in `sdk/addons/watcher/core/` (`view.js`, `motion.js`, `stages.js`, `mirror.js`) and `sdk/space/core/` (`actor-look.js`, `light-control.js`), each with tests that replay time from a parameter.
- **A conflict with steering, reported:** `product.md` says the ghost catches the player "never as a sudden jump scare", and the notice said "no jump scares". The user asked for one sudden scare, with a new notice ("One sudden scare if you are caught. Calm mode turns it off."), so the code does that. The user then had `product.md` updated to match: one sudden scare if the player is caught, which calm mode and reduce motion turn into a gentle fade (reduce motion because the steering turns sudden effects into fades).
- **Two readings of the brief, decided in the code:** the stages count down in the watcher's own count, which the same events start and stop as the timer's, so they also run in calm mode, where there is no timer. The "caught" scare replaces the glide to the player, so the study sets `approach: false`.
- **Only by hand, not yet done:** the look in a browser, the sound, the ghost's flicker and her reflection in the mirror, the 3D whisper and breath, the vibration, the caught ending, and the candle timer on a phone. The tests cover the data, the files and the CSS rules, and the scratch check of the aiming labels used the SDK's `gestureLabel`. The space demo's headless script only takes pages that follow its `?auto` convention, which the app doesn't, so it wasn't run.

## 9. A brighter first view, the photo ghost and the YOU DIED screen

**Branch:** `fix/study-first-view`, from `origin/main`, with pull request #20. It started as a small fix and grew in three steps, each asked for by the user after looking at the previous one in a browser, so it has no spec.
- **Commits:** `5edc37a` (turn the room), `14227b9` (weaker moon spill, floor tint back), `c32ee88` (the ghost photo, the portrait and the plaque) and `3c25e2d` (the YOU DIED screen).

- **The problem:** the player starts facing the door, and the candle is behind them, so the first view was almost black.
- **The fix:** `apps/escape-room/scene.js` still writes the room with the door ahead (the `layout`), and `turnLayout` turns the whole room a quarter turn. The table, candle, portrait and mirror are now ahead, and the door is on the right. Everything stays lined up, including the mirror line test. A dim warm sconce beside the door, a faint cold moonlight spill and a little more ambient light keep the floor from going black. None of them casts a shadow or needs particles, so the performance fallback ("Effects were turned down") doesn't darken them.
- **Tests:** `tests/escape-room-first-view.test.mjs` checks the turn, what is in the first view, the mirror and the lights. The older escape-room tests now read the `layout`.
- **Checked in a headless browser:** after the user saw the fix in a desktop browser (with the "Effects were turned down" fallback on) and said the first view was still dark and the floor was flat blue, Kiro wrote a scratch script outside the repo that drives a headless Edge with the same method as `tests/fixtures/space-demo/headless.mjs`: Start, Calibrate, screenshot, and the average brightness and floor colour from the pixels. It showed the first view facing the table, so the heading was right and the lights were the problem. The moon spill and the ambient light were made weaker and less blue, and the floor tint came back. The script is not committed.
- **The photo ghost:** `assets/ghost.png` (Pixabay, Pixabay Content License) became the watcher's figure at 1.7 m, using the `figure` setting `main.js` already adds when the file exists. The photo is unlit and the watcher's `glow` only works with shapes, so a scratch Node script (zlib only, not committed) resized it from 1280 × 1280 to 512 × 700, lifted its black to slate and baked a thin pale rim into the PNG. That kept her readable in the room and the mirror, and took the escape room's assets back under 10 MB. The scratch screenshots, with the timer fast-forwarded by overriding `performance.now`, showed her in the mirror and in her corner, and that the old halo looked like a blue lamp, so it was made much fainter. The portrait is now a dark painted canvas, and the plaque a dull brass.
- **The YOU DIED screen:** when time runs out, the end screen is black, full-screen, with "YOU DIED" in Creepster (Font Diner, SIL Open Font License, with `OFL.txt` next to the font), red drips that grow once in 2 seconds in CSS only, and the line "The candle burned out. She found you." `main.js` puts a class on the body and `style.css` does the rest, so the win ending doesn't change. Calm mode has no "YOU DIED", and reduce motion keeps the red text and drips without the growing. A conflict with the steering was noticed and reported: the red text is large text, which needs 3:1 contrast, and the steering asks for 4.5:1, so the letters' top is `#c1121f` (3.4:1). The user chose to check this screen in the browser instead of Kiro's headless screenshot, so it was only checked in the tests (the CSS rules, the font file and its license, the classes `main.js` sets) and a first headless screenshot of the finished screen, which showed the font loaded.
- **Only by hand, not yet done:** the look on a phone, the caught face, and the drips growing.
