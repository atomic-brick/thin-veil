# Atmosphere and materials: requirements

Generic `sdk/space` features that any app can switch on in `scene.js`. Each field goes on a scene entry (`scenes[n]`), next to `room` and `objects`. Everything is checked by `validateScene`.

## 1. Atmosphere

As an app developer, I want fog, a tinted ambient light, a vignette and film grain, so a scene has a mood without any code.

1. WHEN a scene has `atmosphere.fog { color, density }` THEN the SDK SHALL fade distant surfaces into that color, more with a higher density (0 to 1).
2. WHEN a scene has `atmosphere.ambient { color, intensity }` THEN the SDK SHALL use it as the scene's ambient light instead of the `lighting.ambient` light.
3. WHEN `atmosphere.vignette` is above 0 (0 to 1) THEN the SDK SHALL darken the screen edges with a CSS overlay of that strength.
4. WHEN `atmosphere.grain` is true THEN the SDK SHALL show a faint film grain as a CSS overlay.
5. WHILE reduce motion is on THEN the SDK SHALL leave the grain off.
6. IF `atmosphere` has an unknown field or a value out of range THEN `validateScene` SHALL report where it is and how to fix it.

## 2. Lights

As an app developer, I want point and spot lights that can flicker, such as candles.

1. WHEN a scene has `lights: [{ type, color, intensity, position, distance, castShadow, flicker }]` THEN the SDK SHALL add each light, `type` being `'point'` or `'spot'`.
2. WHEN a light has `flicker { amount, speed }` THEN the SDK SHALL vary its intensity with smooth noise, by at most `amount` (0 to 0.4), so the light is never fully off.
3. The SDK SHALL NOT change a flickering light's intensity by a large step more than 3 times a second, whatever `speed` says.
4. WHILE reduce motion is on THEN a flickering light SHALL stay steady.
5. IF more than one light has `castShadow: true` THEN `validateScene` SHALL report it.
6. IF a light has an unknown type or a bad field THEN `validateScene` SHALL report where it is and how to fix it.

## 3. Materials

As an app developer, I want walls, floors and shapes to look like wallpaper, wood or brick without image files.

1. WHEN a plain room has `materials { walls, floor, ceiling }`, or a furniture shape or a shape object has `material` THEN the SDK SHALL use `{ texture, color, roughness, metalness, emissive, emissiveIntensity, opacity, repeat }` for that surface.
2. WHEN `texture` is `'wallpaper'`, `'wood'`, `'floorboards'`, `'plaster'`, `'tiles'`, `'metal'`, `'brick'` or `'fabric'` THEN the SDK SHALL draw it on a canvas of at most 512 px with seeded code, so it looks the same on every device.
3. WHEN `texture` is a path to a `.jpg` or `.webp` in the app's `assets/` folder THEN the SDK SHALL load it, and IF it fails THEN the error SHALL name the file, what uses it and the scene.
4. The SDK SHALL draw each preset once and share it between every surface and scene that uses it.
5. IF a material has an unknown field, an unknown preset, a texture path that isn't a `.jpg` or `.webp` in `assets/`, or a value out of range THEN `validateScene` SHALL report where it is and how to fix it.
6. IF a model object or a model furniture item has a `material` THEN `validateScene` SHALL report that materials are for shapes.

## 4. Glow

1. WHEN an object or a furniture item has `glow { color, size }` THEN the SDK SHALL show a soft additive halo of that color and size in metres at its center.
2. The halo SHALL NOT change what the player can target.
3. WHILE the object is hidden or held THEN the halo SHALL be hidden.

## 5. Particles

1. WHEN a scene has `particles: [{ kind, area | at, count, color, rate }]` THEN the SDK SHALL drift that many particles (at most 300) of `kind` `'dust'`, `'embers'`, `'smoke'` or `'spray'`, inside `area { min, max }` or around the object `at`.
2. WHILE reduce motion is on THEN the SDK SHALL show only a few static particles.
3. WHEN an emitter has `at` and `whileUsed: true` THEN the SDK SHALL emit only while `object:used` events for that object keep arriving, and let the particles fade out when they stop.
4. IF an emitter has both or neither of `area` and `at`, an unknown kind, a count above 300, or an `at` that isn't an object of the scene THEN `validateScene` SHALL report where it is and how to fix it.

## 6. Performance

1. The SDK SHALL cap the pixel ratio at 2.
2. WHEN the frame rate stays under 30 fps for 3 seconds THEN the SDK SHALL turn off shadows and halve the particles.
3. WHEN it does so and something was turned down THEN the SDK SHALL say so once, with `ui.showMessage`.
4. The SDK SHALL keep the reduced quality for scenes loaded afterwards.
