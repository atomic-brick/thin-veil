# SDK demo

A test page that runs the whole SDK through `sdk/index.js`, the way an app does: the start screen, motion permission, calibration, the scenario menu, play, and the end screen with the session report. Its scene is made only of built-in shapes, so it needs no models, and its one sound is silent. It isn't an app, and the project checks skip `tests/fixtures/`, so `tests/integration-demo.test.mjs` runs the CSP, inline code, paths and imports checks on it instead.

## By hand

Run `npm run serve` and open http://localhost:8080/tests/fixtures/sdk-demo/. On a desktop there are no motion sensors, so drag or use the arrow keys to look, and W A S D to walk. Click to tap, and press and hold for about half a second to hold.

In the study: tap the note, hold the key (to your left), hold the box (to your right) to see a rejection, then hold the chest (right again) to open the door and win. The hall is for walking.

## Scripted check

`node tests/fixtures/sdk-demo/headless.mjs` plays the page through in a headless Edge or Chrome with software WebGL, with real mouse clicks, drags, long presses and keys sent over the DevTools protocol, and prints each check. Add `--screenshot shot.png` to save what the page shows. It exits with code 1 when a check fails, and it isn't part of `npm test`, because it needs a browser.

Software WebGL is slow, and the page can be slower still while other programs run. The script waits for the page to confirm each action instead of using fixed pauses, and prints the pointer events the page saw when a check fails.
