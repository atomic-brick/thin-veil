# ThinVeil

ThinVeil is a browser SDK that turns a phone into a window into a virtual space. The player stands in their real room, looks around by moving the phone, walks by taking real steps, and interacts with virtual objects using their hand in front of the camera.

Remember Google Cardboard? ThinVeil is that, without the cardboard, and with your hands.

It's for developers who want to build phone-based experiences in a virtual space, such as games, tours, training or education, without writing sensor, motion or computer-vision code. The developer provides the virtual space and what happens when the player interacts. The SDK handles the sensors, calibration, movement, hand input and object interaction.

**Status:** early setup. The folders are in place, but the SDK and the apps aren't built yet. ThinVeil is being built for Kiroween 2026, in the Skeleton Crew category.

## Use cases

- Games, such as the escape room in `apps/escape-room/`.
- Training, such as Fire Drill in `apps/fire-drill/`, or training in your real workplace by scanning it with a phone app.
- Education and museums.
- Real estate walkthroughs.
- Product viewing.

## Folder layout

This is the planned layout. Folders that aren't built yet hold a README that describes their purpose.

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

## Running the tests and checks

You need Node 22 or later. The project has no dependencies, so there's nothing to install.

```
npm test          # unit tests, with Node's built-in test runner
npm run check     # project checks
npm run serve     # local server at http://localhost:8080/
```

`npm run check` runs seven checks that keep the live site working: the CSP and import map hash, inline code, paths, imports (including filename case, which GitHub Pages cares about and Windows doesn't), pure files, syntax, and asset sizes. [scripts/README.md](scripts/README.md) lists what fails each one.

Two Kiro hooks in `.kiro/hooks/` run these for you. Saving a file in `sdk/` or `tests/` runs `npm test`, and saving an HTML, CSS or JS file runs `npm run check`.

## Local and phone testing

- **On this computer:** run `npm run serve` and open http://localhost:8080/. Like GitHub Pages, the server is case-sensitive and serves a folder's index.html. It only accepts connections from this computer, serves only files inside the repo and never serves `.git`.
- **On a phone, the simple way:** merge to main and open the live site. GitHub Pages uses HTTPS, which the camera and motion sensors need.
- **Optional, Android before merging:** connect the phone by USB, open `chrome://inspect/#devices` in desktop Chrome, and set up port forwarding from port 8080 to `localhost:8080`. Then open http://localhost:8080/ in Chrome on the phone. Chrome treats localhost as secure, so the camera and sensors work.
- **Optional, iPhone before merging:** install `cloudflared` and run `cloudflared tunnel --url http://localhost:8080`. It prints a temporary https:// address to open in Safari. Test traffic goes through Cloudflare, and anyone with the address can reach the server while the tunnel runs, so stop it when you're done.

## Publishing on GitHub Pages

The site is published straight from the main branch, with no build step. The repo owner turns this on once in the repo settings on GitHub:

**Settings → Pages → Source → "Deploy from a branch" → main / root**

The site is then at https://atomic-brick.github.io/thin-veil/.

## Build your own with Kiro

Kiro can make a new ThinVeil app with you through an interview. In a Kiro chat, type `/new-experience-interview`, or add `#new-experience-interview` to a message. Kiro asks one question at a time about the place and its mood, the goal, the objects and what unlocks what, whether the player walks, the win and lose text, and your sounds and assets. The interview lives in `.kiro/steering/new-experience-interview.md`.

Kiro writes nothing until you confirm a summary of your answers. It then writes the app's spec in `.kiro/specs/<app-name>/` for you to review. Once you approve the spec, Kiro creates `apps/<app-name>/` and `tests/<app-name>.test.mjs`, and runs the tests and checks.

The app files need the SDK's scene format, which comes with the space component. Until the SDK has one, Kiro stops after writing the spec.

## How Kiro was used

See [KIRO_USAGE.md](KIRO_USAGE.md).

## License

MIT. See [LICENSE](LICENSE).
