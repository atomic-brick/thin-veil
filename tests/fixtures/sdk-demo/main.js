// The SDK demo's main.js, written the way an app's would be, with the real
// sdk/index.js. It also keeps a list of events, and puts the running app on
// window.thinVeilDemo, so headless.mjs can check the flow.

import { startApp, on, open } from '../../../sdk/index.js';
import { scene } from './scene.js';

/** The events the headless check looks at. */
const WATCHED = [
  'calibration:completed', 'scene:loaded', 'object:picked', 'object:accepted', 'object:rejected', 'object:opened',
  'hint:shown', 'sound:played', 'steps:taken', 'game:ended', 'hand:tapped', 'hand:held', 'watcher:approached',
];
/** Each watched event with its detail and the time it happened, on the page's clock. */
const seen = [];

// A rule added before startApp(), as most apps will write them.
on('object:accepted', 'chest', () => open('door'));

const app = await startApp({
  scene,
  // Rules can also come as a function, called once with the helpers.
  rules: (sdk) => {
    sdk.on('object:opened', 'door', () => sdk.endGame('win'));
    for (const name of WATCHED) sdk.on(name, (detail) => seen.push({ name, detail, at: performance.now() }));
  },
});

window.thinVeilDemo = { app, seen };
