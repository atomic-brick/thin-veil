# Design: Fire Drill restyle

## What changes, and what doesn't

Only `apps/fire-drill/` and `tests/fire-drill*.test.mjs`. The scenarios, their abilities and their wins stay the same. The look, the sound and the training UI are new.

## scene.js

Plain data, built from a few helpers in the same file:

- **Room.** `room.materials` give a tiled floor (`tiles`), plaster walls and ceiling. Furniture uses `wood`, `metal`, `tiles` and plain colours, with the clock, poster, fridge, microwave, sink, stove (with knob bases) and ceiling fixture as built-in shapes. The exit sign has an emissive green material and a glow. The smoke detector is an object with no abilities, so the alarm can come from it.
- **Light.** `atmosphere` has a daylight ambient and a light fog. `lights` has a ceiling light, and for each fire a point light with `flicker: { amount: 0.35 }` that `follow`s the fire's use target, so it dims with `object:used` progress and goes off when the fire is hidden. In the electrical scene two lights follow the live fire and the fire that can be put out, because only one of them is visible at a time. In the grease scene the light follows the outer flame, which main.js hides when the pan is covered.
- **Fire.** Each fire is flame layers (outer, middle, inner and two tips that swap to pulse) with emissive materials, and a glow halo on each layer, from large on the outer one to small on the inner one. main.js hides the layers at 1/3 and 2/3 progress, so the halos shrink with them. Embers are born at the middle layer, smoke at the outer layer and at a small `smoke` anchor that main.js hides 3 seconds after the fire is out, so smoke lingers.
- **Extinguishers.** Each is one cylinder. The detail is wall furniture: a back plate and two straps, a coloured sign above with two white bars, and a hose with a nozzle (or a horn for carbon dioxide) beside it. Object ids carry the type, so the aiming label reads "Water extinguisher" or "Carbon dioxide extinguisher". The pin is a flat gold disc, with `pull` and `open: { slide }`, so a pull opens it and `object:opened` follows.
- **Gestures.** `pull` for the pin and the breaker cover, `turn` for the stove knob and the breaker switch. The fire's use target is named `...-fire-base` so its label says "Bin fire base: keep pinching to use the water extinguisher".
- **Sound.** Each scene lists its `.wav` sounds with captions, positional where it makes sense.
- **Spray.** `{ kind: 'spray', at: <fire base>, whileUsed: true }`.

## main.js

Keeps the pulse, the shrinking layers and the wins. Adds: the pin flow for the scenario's extinguisher, sound triggers (pin click, knob click, breaker clunk, hiss while squeezing, success chime on a win, loops stopped when the game ends), smoke that lingers, and the training panel and report card.

## Training UI

- `core.js` (pure, so tests import it): each scenario's steps, tip and lesson, `stepFor(sceneId, eventName, detail)` which maps an SDK event to a checklist step, `mistakeFor(...)` which words a rejection, `createTraining()` which keeps the steps done in order with their times and the mistakes, and `summarise()` for the report card.
- `panel.js` (browser): the checklist panel and the report card, built with `textContent` only. The card is a `<dialog>` opened after the SDK's end screen, so it is on top. Retry and Next scenario use the SDK's scenario menu: `ui.showMenu()` closes the end screen, then the scenario's button is pressed. "Full report" closes the card, which shows the SDK's end screen with its JSON and CSV downloads.
- `style.css`: the safety theme. It sets the SDK's `--tv-*`, `--tv-timer-*` and `--tv-coach-*` variables with a more specific selector (`body .tv-ui`), because the SDK's stylesheet loads after the app's.

## Gaps and limits

- A light follows an object's position as written in `scene.js`.
- Aim has no SDK event, so main.js checks `getTarget()` and `getHeld()` every 150 ms and ticks Aim when the player points the extinguisher at the fire's base.
- Fog is on from the start, because every scenario starts with a fire.
- The SDK end screen still shows under the report card, for its downloads.
