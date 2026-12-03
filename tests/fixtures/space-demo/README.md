# Space demo

A test page for `sdk/space/`, with fake orientation, movement, hand and events, so the space can be tried before the other components exist. It isn't an app, and the project checks skip `tests/fixtures/`, so `tests/space-demo.test.mjs` runs the CSP, inline code, paths and imports checks on it instead.

## By hand

Run `npm run serve` and open http://localhost:8080/tests/fixtures/space-demo/. Pick a scene and press Start.

- Scenes: "The study" (abilities and shapes), "A scanned room" (a room model) and "The candlelit room", which shows the atmosphere: fog, vignette and grain, a flickering candle with the one shadow, every texture preset, glow halos, and dust, embers and smoke. Pick up the red can and hold it on the glowing flame to see the spray. The "Reduce motion" box turns the grain off, makes the light steady and leaves a few still particles.
- Look: drag, or the arrow keys. Walk: W A S D.
- Tap: a click, T, or the Tap button. Hold: a long press, or H while it's pressed. Use: U. Let go: R. Lose the hand: L.
- "Hand point follows the mouse" turns on the fake camera hand: the target follows the pointer, and moving the mouse sideways turns the wrist, for sweeping and for twisting. To twist the dial, turn it on, aim at the dial, press H and hold it, and move the mouse sideways; let go of H to snap the dial to the nearest step. To pull the orange crank or the green slider, hold H on it and move the mouse down by a fifth of the screen. The dial, lever, crank and slider show a label such as "Dial: pinch and twist" (with the fake hand) or "Dial: tap to turn, or press and drag sideways to twist" (without it).

Every event shows in the log, newest first.

## Scripted check

`node tests/fixtures/space-demo/headless.mjs` opens `index.html?auto` in a headless Edge or Chrome with software WebGL. The page runs a scripted check of the space, including the aiming label, a twist to one step and to two, a pull that stops early and one that completes, and a touch pull that opens the slider, and writes the result into the page, and the script prints each check. Add `--screenshot shot.png` to save what the page shows.
