# ThinVeil

ThinVeil is a browser SDK that turns a phone into a window into a virtual space. The player stands in their real room, looks around by moving the phone, walks by taking real steps, and interacts with virtual objects using their hand in front of the camera.

It's for developers who want to build phone-based experiences in a virtual space, such as games, tours, training or education, without writing sensor, motion or computer-vision code. The developer provides the virtual space and what happens when the player interacts. The SDK handles the sensors, calibration, movement, hand input and object interaction.

**Status:** early setup. The folders are in place, but the SDK and the apps aren't built yet. ThinVeil is being built for Kiroween 2026, in the Skeleton Crew category.

## Folder layout

This is the planned layout. Folders that aren't built yet hold a README that describes their purpose.

```
thin-veil/
├── .kiro/
│   ├── specs/          one folder per feature: requirements.md, design.md, tasks.md
│   ├── hooks/          the test and check hooks
│   └── steering/       product, tech, structure, conventions
├── sdk/
│   ├── index.js        the only file apps import; starts the addons scene.js switches on
│   ├── support.js      feature check; a plain script, so it runs even without import maps
│   ├── shared/         pure helpers used by two or more components, starting with math.js
│   ├── calibration/    forward, level and center
│   ├── orientation/    looking around, and drag to look with mouse or touch
│   ├── steps/          step detection, player position, hold-to-walk and keys
│   ├── hand/           gestures from camera, touch and mouse; the hand marker
│   ├── space/          scene, rendering, object abilities, actions and sound
│   ├── events/         events reported to apps, and the on() helpers
│   ├── ui/             start screen and settings, messages, tips, captions, errors, end screen
│   └── addons/
│       ├── timer/      countdown and deadline
│       └── watcher/    the watcher character
├── apps/
│   ├── escape-room/    index.html, scene.js, main.js, style.css, assets/
│   └── second-app/     placeholder name until the second app is decided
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

## Running the tests and checks

You need Node 22 or later. The project has no dependencies, so there's nothing to install.

```
npm test          # unit tests, with Node's built-in test runner
npm run check     # project checks
npm run serve     # local server at http://localhost:8080/
```

`npm run check` runs seven checks that keep the live site working: the CSP and import map hash, inline code, paths, imports (including filename case, which GitHub Pages cares about and Windows doesn't), pure files, syntax, and asset sizes. [scripts/README.md](scripts/README.md) lists what fails each one.

## Publishing on GitHub Pages

The site is published straight from the main branch, with no build step. The repo owner turns this on once in the repo settings on GitHub:

**Settings → Pages → Source → "Deploy from a branch" → main / root**

The site is then at https://atomic-brick.github.io/thin-veil/.

## How Kiro was used

See [KIRO_USAGE.md](KIRO_USAGE.md).

## License

MIT. See [LICENSE](LICENSE).
