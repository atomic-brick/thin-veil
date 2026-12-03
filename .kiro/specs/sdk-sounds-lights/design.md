# Design: sound formats and lights that follow an object

## Sounds

`ASSET_TYPES.sound` in `sdk/space/core/scene-format.js` lists `.mp3`, `.wav` and `.ogg`. Nothing else changes: `sound.js` decodes with Three's `AudioLoader`, which hands the bytes to `decodeAudioData`, and the browser decides from the content. Safari doesn't decode `.ogg`, so the README says to prefer `.wav` or `.mp3` where Safari matters.

## Follow lights

- `atmosphere-format.js`: a light gets two optional fields, `follow` (an object id in the same scene) and `offset` (a Vec3). `checkAtmosphereFields` already receives the scene's objects by id, so `checkLights` uses that to check `follow`.
- `core/follow.js` (pure): `followScale(progress)` returns `1 - progress`, clamped to 0 to 1, and 0 for a value that isn't a number.
- `web/lights.js`: `createPlacedLights(defs, quality, objects)` puts a following light at the object's `position` plus `offset`. Each frame, `update` gets the scene's `followState(id)` and sets the intensity to `base * followScale(progress) * flicker`, or 0 while the object's holder is hidden. The light stays in the scene at intensity 0 rather than being switched off, so Three.js doesn't rebuild every material.
- `web/scene-effects.js`: remembers each object's last `progress` from `noteUsed(id, now, progress)` and `noteCompleted(id)`, and passes it to the lights.
- `web/space.js`: passes `progress` on `object:used`, and listens to `object:completed`.

## Tests and demo

`tests/space-atmosphere-format.test.mjs` covers the validation. `tests/space-follow.test.mjs` covers `followScale`. The space demo's candlelit scene gets a light that follows the candle.
