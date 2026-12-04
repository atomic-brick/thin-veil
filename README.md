# ThinVeil

ThinVeil is a browser SDK that turns a phone into a window into a virtual space. The player stands in their real room, looks around by moving the phone, walks by taking real steps, and interacts with virtual objects using their hand in front of the camera.

Remember Google Cardboard? ThinVeil is that, without the cardboard, and with your hands.

It's for developers who want to build phone-based experiences in a virtual space, such as games, tours, training or education, without writing sensor, motion or computer-vision code. The developer provides the virtual space and what happens when the player interacts. The SDK handles the sensors, calibration, movement, hand input and object interaction.

**Status:** built for Kiroween 2026, in the Skeleton Crew category. Both apps are playable. The SDK's components are joined in `sdk/index.js`: touch and mouse always work as hand gestures, and the camera hand is on once the player turns on hand mode.

**Play it:**

- Site: https://atomic-brick.github.io/thin-veil/
- The Silent Study (escape room): https://atomic-brick.github.io/thin-veil/apps/escape-room/
- Fire Drill: https://atomic-brick.github.io/thin-veil/apps/fire-drill/

## Use cases

- Games, such as the escape room in `apps/escape-room/`.
- Training, such as Fire Drill in `apps/fire-drill/`, or training in your real workplace by scanning it with a phone app.
- Education and museums.
- Real estate walkthroughs.
- Product viewing.

## Using the SDK

An app is a folder in `apps/` with an `index.html`, a `scene.js` that describes the space as plain data, and a `main.js` that says what happens when the player interacts. Apps import only `sdk/index.js`.

`scene.js`, with one scene:

```js
export const scene = {
  title: 'My room',
  endings: { win: { title: 'You got out', text: 'The door swings open.' }, delaySeconds: 2 },
  scenes: [{
    id: 'room',
    title: 'Room',
    room: { size: [4, 2.6, 4] },
    objects: [
      { id: 'brass-key', shape: 'sphere', size: [0.15, 0.15, 0.15], position: [-1, 1.5, -1.5], color: '#d4af37', abilities: { pickUp: true } },
      { id: 'lock', shape: 'box', size: [0.3, 0.3, 0.1], position: [1, 1.5, -1.9], abilities: { accept: { accepts: ['brass-key'], hint: 'It needs a key.' } } },
      { id: 'door', shape: 'box', size: [0.9, 2, 0.08], position: [0, 1, 1.96], abilities: { open: { locked: true, hint: 'Locked.', slide: [0.9, 0, 0] } } },
    ],
  }],
};
```

`main.js`:

```js
import { startApp, on, open, endGame } from '../../sdk/index.js';
import { scene } from './scene.js';

on('object:accepted', 'lock', () => open('door'));
on('object:opened', 'door', () => endGame('win'));

startApp({ scene });
```

`startApp` shows the start screen, asks for motion permission when the browser needs it, calibrates, loads the scene (or a scenario menu when there are several scenes), and ends with a session report. `on`, `show`, `hide`, `open`, `setText`, `endGame`, `playSound` and `stopSound` are the helpers for rules.

The page needs `sdk/support.js` (it says why when a browser can't run ThinVeil), an import map for Three.js, and a Content-Security-Policy that holds the import map's hash. `tests/fixtures/sdk-demo/index.html` is a page that works, and `npm run check` tells you the right hash when it's wrong.

- **Scene format:** every field and its default are in `sdk/space/core/scene-format.js`. `npm run check` validates each app's `scene.js` and says where each problem is and how to fix it.
- **Shapes or models:** an object can be a built-in shape, as above, or a `.glb` model, so an app can be played before it has any assets.
- **Addons:** `addons: { timer: { seconds: 600 } }` adds a countdown that ends the game with `timeout`. Add `optional: { label: 'Pressure mode', default: false }` to make it the player's choice, with a toggle on the start screen. `addons: { watcher: { position: [1.5, 0, -2], parts: [...] } }` adds a figure that watches, and comes to the player when time runs out. See each addon's README.
- **Endings:** `endings` sets the end screen's title and text for `win`, `lose` and `timeout`, and a pause before it. A scene can have its own.
- **Hand input:** touch and mouse are hand gestures on every device: a tap selects, a long press picks up, and a long press on nothing while holding an object lets go. The start and settings screens have a "Hand mode (uses the camera)" toggle, off to start with. Turning it on, after calibrating, shows the camera explanation, and the camera starts only when the player taps Allow. Touch and mouse keep working with it on, and if the camera fails the SDK says why and turns the toggle off. Nothing is sent.
- **Settings:** the player's settings are saved on the device under a key with the app's folder in it, so two apps don't share them. An app that doesn't set `calmMode: true` shows no calm mode toggle.
- **A copy to start from:** `tests/fixtures/sdk-demo/` is a small app made only of shapes, with two scenes, rules, endings, the timer and the watcher. `node tests/fixtures/sdk-demo/headless.mjs` plays it through in a headless Edge or Chrome.

## Folder layout

This is the layout of the repo now, except `tools/recorder/`, which is not built yet and holds only a README that describes its purpose.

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

The app files use the SDK's scene format, in `sdk/space/core/scene-format.js`.

## How Kiro was used

See [KIRO_USAGE.md](KIRO_USAGE.md).

## License

MIT. See [LICENSE](LICENSE).
