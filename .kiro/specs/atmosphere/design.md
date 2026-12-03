# Atmosphere and materials: design

## Approach

New files carry the work. Pure logic goes in `sdk/space/core/`, tested in Node. Browser code goes in `sdk/space/web/`, thin, and calls the pure files. `scene-format.js`, `build.js` and `space.js` get small edits that call the new files.

## Pure files (`core/`)

- `atmosphere-format.js`: the validators for `atmosphere`, `lights`, `particles`, `material` and `glow`, and the limits (`MAX_PARTICLES` 300, `MAX_FLICKER` 0.4). `validateScene` calls them with its own helpers (report, color and vector checks), so messages read the same as the rest.
- `materials.js`: the preset names with their default roughness and metalness, `resolveMaterial(spec, { size, fallbackColor })` which fills defaults and the repeat, and `collectMaterials(entry)` which lists every material in a scene with a label for error messages.
- `flicker.js`: `flickerFactor(seconds, { amount, speed, seed }, reduceMotion)`. Value noise on a lattice at `min(speed, 3)` points a second with smoothstep between points. The factor stays between `1 - amount` and 1. With reduce motion it's 1.
- `particles.js`: a seeded random generator and the particle simulation on typed arrays. `createParticles`, `stepParticles(state, dt, { emitting, reduceMotion })`, `alphaOf`. Each kind has a profile (drift, speed, gravity, size). Lifetime is `count / rate`.
- `quality.js`: `createFrameMonitor()`. It takes each frame's timestamp, groups frames in half-second windows, and reports once when the rate stays under 30 fps for 3 seconds. Gaps over one second (a hidden tab, a scene load) reset it.

## Browser files (`web/`)

- `texture-paint.js`: one painter per preset, drawing with a seeded generator on a canvas of 256 or 512 px that tiles.
- `materials.js`: `createMaterialLibrary()`. Canvases are cached for the whole page. Textures (a clone of the canvas texture with its repeat) and `MeshStandardMaterial`s are cached by key per scene. `.jpg` and `.webp` textures are loaded before the scene is built.
- `lights.js`: builds `PointLight` and `SpotLight`, updates flicker each frame, and switches shadows on or off.
- `glow.js`: additive sprites with a shared radial gradient texture. Sprites live in the scene root, not in the object, so they don't count in the object's targeting box. Each frame they follow their object and hide with it.
- `atmosphere.js`: sets the fog and a CSS overlay for vignette and grain, with the grain painted on a canvas and used as a `blob:` background, which the CSP allows.
- `particles.js`: `Points` with a 4-component color attribute, so each particle fades in and out. It reads the simulation each frame.

## Edits to existing files

- `scene-format.js`: field lists, the typedefs, one call into `atmosphere-format.js` per scene, and one for each object and furniture item.
- `build.js`: material library passed to `shapeMaker` and the room faces; extra lights; glow and particle building; they're part of the built scene and freed with it.
- `space.js`: per-frame updates, the frame monitor, a `showMessage` option, shadows on the renderer, and `object:used` listening.
- `sdk/index.js`: passes `showMessage: (text) => ui?.showMessage(text)` to `createSpace`.

## Decisions

- `atmosphere.ambient` replaces the `lighting.ambient` light. A scene with `lights` and no `lighting` gets no default directional light, since its own lights are the point of it.
- A texture's `color` tints it. A room surface with a texture ignores `wallColor` and `floorColor`.
- `repeat` is how many times the texture tiles across a surface. Room surfaces default to one tile a metre, shapes to 1.
- Spot lights point straight down unless they have `target`.
- Flicker `speed` is limited to 3 by validation and again in code.
