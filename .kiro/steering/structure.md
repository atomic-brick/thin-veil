---
inclusion: always
---

# ThinVeil: structure

## Folder layout
```
thin-veil/
├── .kiro/
│   ├── specs/          one folder per feature: requirements.md, design.md, tasks.md
│   ├── hooks/          the test and check hooks
│   └── steering/       product, tech, structure, conventions, new-experience-interview
├── sdk/
│   ├── index.js        the only file apps import; starts the addons scene.js switches on
│   ├── support.js      feature check; a plain script, so it runs even without import maps
│   ├── shared/         pure helpers used by two or more components, starting with math.js
│   ├── calibration/    forward, level and center
│   ├── orientation/    looking around, drag to look with mouse or touch, and the arrow keys
│   ├── steps/          step detection, player position, hold-to-walk and WASD
│   ├── hand/           gestures from camera, touch and mouse; the hand marker
│   ├── space/          scenes, rendering, object abilities, actions and sound
│   ├── events/         events reported to apps, and the on() helpers
│   ├── ui/             start screen and settings, scenario menu, messages, tips, captions, errors, end screen
│   └── addons/
│       ├── timer/      countdown and deadline
│       └── watcher/    the watcher character
├── apps/
│   ├── escape-room/    index.html, scene.js, main.js, style.css, assets/
│   └── fire-drill/     index.html, scene.js, main.js, style.css, assets/
├── vendor/
│   ├── three/          the Three.js r187 files we use, in its own layout, plus LICENSE
│   └── mediapipe/      the tasks-vision 1.2.3 files and the hand model, plus LICENSE
├── tools/
│   └── recorder/       records sensor and hand samples as JSON
├── tests/              *.test.mjs files
│   └── fixtures/       recorded and synthetic samples
├── scripts/            serve.mjs and the check scripts
├── index.html          landing page linking both apps
├── KIRO_USAGE.md       how Kiro was used, feature by feature
├── README.md
├── LICENSE             MIT
├── package.json        npm scripts, no dependencies
├── .gitattributes      keeps LF line endings
├── .gitignore
└── .nojekyll           tells GitHub Pages to serve files as committed
```

- No `docs/` folder for now. READMEs cover everything until a guide gets too long for one.
- Each SDK component folder, addon folder and app folder has a short `README.md` describing its purpose.

## Inside a component or addon
- `index.js`: the component's public API. Browser code.
- `core.js`: pure logic, such as math, state, step and gesture detection, object abilities and timer logic.
- `web.js`: browser code, such as sensor listeners, the camera, rendering and the DOM. It stays thin and calls `core.js`.
- When `core.js` or `web.js` passes about 300 lines, the component switches to `core/` and `web/` subfolders.
- A component with no pure logic has no `core.js`.

## Pure files
- Pure files are every `core.js`, every file in a `core/` folder, every file in `sdk/shared/`, and each app's `scene.js`. They follow the rules in conventions.md, and the pure-file check enforces them.
- Other JS files in `sdk/`, `apps/` and `tools/` are browser code. Files in `scripts/` and `tests/` run in Node.
- `sdk/shared/` holds only pure helpers that two or more components use. A helper that only one component uses stays in that component, and moves to `sdk/shared/` when a second component needs it.

## Import rules
- From the SDK, apps import only `sdk/index.js`. They also import their own files, such as `scene.js`.
- Components import each other only through `index.js`.
- Pure files import only pure files from their own component and from `sdk/shared/`.
- Only the space component's browser files import Three.js. Only the hand component's browser files import MediaPipe.
- Core components never import addons. Each addon exports `start(sdk, settings)` and gets the public API that way.
- Tests and check scripts import pure files directly, never `index.js` or browser files.

## Apps
- Each app folder has `index.html`, `scene.js`, `main.js`, `style.css` and `assets/`.
- `scene.js` exports a plain object describing the space: the background, lighting, the room (the built-in room's size, or a scanned room's `.glb` with its walls), objects (id, model, position, abilities), sounds with captions, the content notice, whether calm mode is offered, and which addons are on, with their settings. An app with several scenes, such as Fire Drill, describes each one there, and the player picks one from the scenario menu. It's plain data, with no browser code and no Three.js.
- The scene format stays small: only what the apps actually need. Add a field when a real app needs it, not in advance.
- `main.js` starts the SDK with the scene, listens for events and runs the app's own logic. It uses helpers such as `on('object:accepted', 'lock', () => ...)` and actions such as `show`, `hide`, `open`, `setText` and `endGame('win' | 'lose')`.
- If the scene is invalid, the page shows which object and field is wrong instead of a blank screen.
- An app's models, textures and sounds live in its own `assets/` folder.

## .gitignore
- Never ignore `.kiro` or anything inside it.
- Keep patterns narrow, with nothing like `*.json` or `settings/` that could catch a file under `.kiro`.
