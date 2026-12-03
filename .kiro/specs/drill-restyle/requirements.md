# Requirements: Fire Drill restyle

Fire Drill should look and sound like real safety training. This changes only `apps/fire-drill/` (and its tests). It uses SDK features already on main: atmosphere, lights with `flicker` and `follow`, materials with texture presets, glow, particles, twist, pull, the aiming label, haptics, the coach, and `.wav` sounds.

## User stories

### 1. The kitchen
As a trainee, I want a bright office kitchenette, so the drill feels like a real workplace.

1. WHEN a scenario loads THEN the SDK SHALL show a tiled floor, light plaster walls, wood cabinets, a metal counter with a sink, a fridge, a microwave, a stove with knobs, a wall clock, a fire safety poster and a smoke detector on the ceiling.
2. WHEN a scenario loads THEN the SDK SHALL show an exit sign over the door that glows green.
3. WHEN a scenario loads THEN the room SHALL be lit by daylight-style ambient light and a ceiling light, with only a light fog, because a fire is already burning.

### 2. Fire that looks real
As a trainee, I want each fire to look alive, and to shrink as I put it out.

1. WHEN a scenario loads THEN each fire SHALL be layered flames with an emissive core and glow halos, rising smoke and embers, and an orange point light that flickers by 0.35 and follows the fire.
2. WHEN `object:used` reports progress on a fire THEN its light, glow halos and flames SHALL shrink together, so a fire put out is dark.
3. WHEN a fire is out THEN its smoke SHALL linger for about 3 seconds before it stops.
4. WHEN the player covers the grease fire THEN its flames, glow, embers and light SHALL go out together.

### 3. Extinguishers
As a trainee, I want to see which kind of extinguisher I'm picking up.

1. Each extinguisher object SHALL be one cylinder: red for water, near-black for carbon dioxide.
2. WHEN the player looks at an extinguisher station THEN the wall SHALL show a bracket, a coloured type sign above it (blue WATER, black CO2, yellow WET CHEMICAL) and a hose beside it.
3. WHEN the player aims at an extinguisher THEN the aiming label SHALL name its type, such as "Carbon dioxide extinguisher".
4. WHEN the player squeezes THEN spray particles SHALL come out only while `object:used` events keep arriving.

### 4. Gestures
1. The extinguisher's pin SHALL be pulled with the `pull` gesture (pinch and move toward you, or press and drag down).
2. The fire's target SHALL be named so the aiming label says to aim at its base.
3. The stove knob and the breaker switch SHALL use `turn` (twist), and the breaker cover SHALL be pulled open.

### 5. Sound
1. The scene SHALL list synthesised `.wav` sounds with captions: smoke alarm (loop), fire crackle (loop), extinguisher hiss (while squeezing), pin click, knob click, breaker clunk and success chime.
2. `assets/make-sounds.mjs` SHALL make them with no dependencies, as mono 22.05 kHz files, under 2 MB in all.

### 6. Training UI
1. WHILE a scenario is being played THEN a panel SHALL show the scenario's checklist, ticking each step as it happens: Pull, Aim, Squeeze, Sweep for an extinguisher, with Cut the power first in the electrical fire, and Smother the pan and Turn the heat off in the grease fire.
2. The panel SHALL show a short instructor tip for the scenario, such as "Never use water on a grease fire."
3. WHEN the game ends THEN a report card SHALL show the time taken, steps done and whether they were in the right order, the mistakes (such as the wrong extinguisher), a short lesson, and buttons Retry and Next scenario (after a win), and a way to the SDK's full report with its downloads.
4. The theme SHALL use white and dark grey with safety red and yellow, a bold sans-serif, and the SDK's CSS variables. Text SHALL be at least 16 px with at least 4.5:1 contrast, and buttons at least 44 x 44 px.
