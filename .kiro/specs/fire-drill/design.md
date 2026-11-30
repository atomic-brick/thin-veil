# Fire Drill: design

## Approach

`scene.js` defines the room once, as a `room` constant with its furniture, and three scenes that reuse it, each with its own objects and endings. It uses the scene format from `sdk/space/core/scene-format.js`, plus two things from the integration pull request: per-scene `endings`, and the timer addon's `optional` switch. `main.js` adds each scenario's rules with the helpers from `sdk/events/` (`on`, `show`, `hide`, `open` and `endGame`), and a small timer for the flame pulse. The SDK already provides walking, the scenario menu and the session report.

## Room

5 × 2.8 × 5 m, centered on the calibration spot. The player faces −Z at the start.

| Where | What |
|---|---|
| Ahead, on the −Z wall | The counter with the stove and its knob, the water jug and the pan lid. The fire blanket hangs beside it. |
| Right, on the +X wall | The door, with the extinguisher on the wall beside it. |
| Left, on the −X wall | The desk with the bin beside it, a wall socket by the desk, and the breaker box above. |

Light office walls and a grey floor, a red extinguisher, and orange and yellow flames. Default lighting.

## How each step uses the SDK

- **Pull:** the pin is a small cylinder with `open: { slide }` on a mounted extinguisher that has no abilities. A held object moves to the held view, and the format has no parent field, so the pin can't stay on the extinguisher once it's picked up. So Pull comes first, at the wall. On `object:opened` for the pin, `main.js` hides the pin and the mounted extinguisher, and shows the pickable `extinguisher`, which starts hidden in the same place.
- **Aim, Squeeze, Sweep:** the fire's target is a box at the base of the flames, with `use: { items: ['extinguisher'], seconds: 4, sweep: true, wrongHint }` and a clue. Sweep only counts while the camera sees the hand, so touch and mouse players just hold.
- **Shrinking flames:** each fire has three flame shapes, which are objects with no abilities, so `main.js` can hide them. `object:used` gives the progress.
- **Wrong choices:** `use`'s `wrongHint` and `accept`'s `hint` both emit `object:rejected` and `hint:shown`, so the session report counts a mistake.
- **Grease fire:** the pan has `accept: { accepts: ['fire-blanket', 'pan-lid'], hint }`. An accepted item is used up, so `main.js` shows a matching cover shape on the pan. The knob is an upright lever with `turn: { steps: 4 }`: each step is a quarter turn, so it lies flat, which is off, when `value` is 1 or 3. A turn with 2 steps would be a half turn, and a centered shape looks the same after one.
- **Electrical fire:** the CO2 extinguisher is the "Small fire" one with its own pin, a clue on the mounted and the pickable extinguisher, and a black `co2-sign` above it on the wall, which stays when the extinguisher is picked up. The breaker box's cover has `open: { slide: [0, 0, 0.35] }`, which slides it 0.35 m along the wall off the box. The switch behind it starts hidden, and is an upright lever like the knob, with `turn: { steps: 4, axis: 'x' }`. The knob faces the player and turns about z, and the switch is on the left wall, so it turns about x.
  - **Fire:** while the power is on, the fire is `socket-fire-live`, with only a clue. `main.js` swaps it for `socket-fire`, which has `use` and a clue, when the switch is off (`value` 1 or 3), and swaps back when it's on again (0 or 2).
- **Pressure mode:** `addons: { timer: { seconds: 90, optional: { label: 'Pressure mode', default: false } } }`. The start screen shows the switch, off by default, and the SDK saves it for this app only. While it's off there's no countdown. While it's on, every `scene:loaded` starts a full 90 seconds. Fire Drill doesn't set `calmMode`, so the start screen doesn't offer calm mode.
- **Pulse:** every 0.6 seconds, `main.js` swaps each burning fire's two tip shapes with `show` and `hide`. It skips the pulse when `settings.reduceMotion` is on, and stops it when the fire is out.

```js
on('object:opened', 'pin', () => { hide('pin'); hide('extinguisher-mount'); show('extinguisher'); });
on('object:used', 'bin-fire', ({ progress }) => {
  if (progress >= 1 / 3) hide('bin-flame-outer');
  if (progress >= 2 / 3) hide('bin-flame-middle');
});
on('object:completed', 'bin-fire', () => { hide('bin-flame-inner'); hide('bin-fire'); endGame('win'); });
```

## Endings

Each scene sets its own `endings` in its scene entry, which would override app-level endings, and Fire Drill sets none at the app level. Every ending has `delaySeconds: 0`. Timeouts only happen in pressure mode.

| Scenario | Win: "Fire out" | Timeout: "Time's up" |
|---|---|---|
| Small fire | You pulled the pin, aimed at the base, squeezed and swept. The bin fire is out. | Take your time: pull the pin, aim at the base of the fire, then squeeze and sweep. |
| Kitchen grease fire | You smothered the pan instead of using water, and turned off the heat. | Cover the pan with the lid or the fire blanket, then turn off the heat. Never use water. |
| Electrical fire | You cut the power first, then used the CO2 extinguisher, not water. | Switch off the power at the breaker box first, then use the CO2 extinguisher. |

## Gaps in the SDK, and dependencies

- **Integration pull request:** per-scene `endings`, the timer addon's `optional` switch, and settings saved per app. None of them is on main yet.
- **No cones or animation:** the flames are stretched spheres, and the pulse is `main.js` swapping shapes.
- **Aiming wrong:** nothing happens when the extinguisher is used on nothing, so there's no event for a hint. The target is only the base, and tapping the fire shows the tip.
- **Water on the bin fire:** water does work on a paper fire, so the hint only points to the extinguisher. It still counts as a mistake, because every `wrongHint` does.
- **Electrical fire, power on:** the live fire has no `use` and no `accept`, so offering it water or the extinguisher only shows its clue, and the report doesn't count a mistake. Only `wrongHint` and `accept`'s `hint` count one, and either would also make the extinguisher work on the live fire.
- **Electrical fire, the held extinguisher:** the SDK can't target an object the player holds, so the extinguisher's clue shows on the wall, and again if the player puts it back, but not in hand.
- **`sdk/index.js`** (Dec 1) creates the space, the rule helpers and the settings `main.js` reads. The app files wait for it.

## Testing

- `tests/fire-drill.test.mjs` imports `scene.js` and `validateScene`. It checks that there are no problems, that every scene has the shared room, the ids, abilities, texts and endings of each scenario, and the timer settings.
- By hand, for each scenario: on desktop with the mouse, on a phone with touch and with the hand, seated with the hold-to-walk button, with reduce motion on, and with pressure mode on and off.
