# Escape room: design

## Approach

The app is data plus four rules. `scene.js` describes one scene in the scene format from `sdk/space/core/scene-format.js`: a plain room with furniture shapes, five shape objects with abilities, lighting, the endings, and the timer addon. The app's title is "The Silent Study", and its one scene is "The study". `main.js` adds the puzzle chain with the rule helpers from `sdk/events/` (`on`, `open`, `show` and `endGame`), through `sdk/index.js` once it exists. There are no model, image or sound files.

## Layout

The room is 4 × 2.8 × 4 m, centered on the calibration spot. The player faces −Z at the start.

| Where | What |
|---|---|
| Ahead, on the −Z wall | The study door, a box that slides 0.9 m sideways along the wall. The grandfather clock stands beside it. |
| Left, on the −X wall | The desk, with the drawer facing the player and the music box on top. The portrait hangs above the desk, with the plaque below it. |
| Right, on the +X wall | Two bookshelves. |
| Behind, in the far corner opposite the door | The ghost. |

- **Colours:** dark walls (`#2b2622`) and floor (`#3a2a1f`), wood browns for the furniture, and brass (`#c9a227`) for the key and the plaque.
- **Lighting:** ambient 0.35, and one warm point light (`#ffb36b`) above the desk for the candlelight.
- **The drawer** slides 0.35 m toward the player. The scene format has no parent field, so the key doesn't move with the drawer. It appears where the open drawer ends up.
- **Reach:** every object is about 2 m or less from the calibration spot, inside the default reach of 3 m.

## Puzzle rules in main.js

```js
const stopWinding = on('object:turned', 'music-box', ({ value }) => {
  if (value === 0) { stopWinding(); open('desk-drawer'); } // one full turn of 4 steps
});
on('object:opened', 'desk-drawer', () => show('brass-key'));
on('object:accepted', 'study-door', () => open('study-door'));
on('object:opened', 'study-door', () => endGame('win'));
```

The timer ends the game with `timeout` after 300 seconds. `endGame` works once per scene, so a win and a timeout can't both end it. In calm mode the timer is hidden and never ends the game.

## Dependencies

- **Endings:** the end screen's titles on main are fixed in `sdk/ui/core.js`. The integration pull request is adding an `endings` option to `scene.js`, and this app uses it:
  ```js
  endings: {
    win: { title: 'You escaped', text: "The door slides open. You're free." },
    timeout: { title: "Time's up", text: "The candle goes out. She's beside you now." },
    delaySeconds: 2.5,
  },
  ```
  `delaySeconds` holds the end screen for 2.5 seconds after the game ends, so the ghost's 2-second glide plays first.
- **The ghost** needs the watcher addon (Dec 2, no spec yet) for her look, her corner, the slow turn, the 2-second glide and staying still in calm mode.
- **`sdk/index.js`** (Dec 1) creates the space, the rule helpers and the addons. The app files wait for it.

## Testing

- `tests/escape-room.test.mjs` imports `scene.js` and `validateScene`, which are pure. It checks that there are no problems, and that the objects, abilities, texts and timer setting match requirements 1, 2, 3 and 5.
- By hand, on desktop with the mouse and on a phone with touch: solve the chain, let the time run out, and play once in calm mode.
