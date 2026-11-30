# Escape room

The Silent Study, the first app built on ThinVeil. The player calibrates in the middle of their real room and stands in a virtual Victorian study at night. They solve a short puzzle chain and escape through the door before the candle burns out, in 5 minutes. A ghost watches from a corner, and if time runs out, she glides to the player over 2 seconds, with no sound and no jump scare. It's played standing still.

The start screen shows the content notice ("Contains a ghost, darkness and a countdown. No gore and no jump scares.") and offers calm mode. In calm mode there's no countdown, so the player can't lose, and the ghost stays in her corner.

## How to play

Look around by moving the phone (or by dragging the mouse or pressing the arrow keys on a desktop). Tap an object to use it, or pinch it in front of the camera.

1. Tap the plaque below the portrait on the left. It says: "She played her song every night".
2. Turn the music box on the desk, one tap per step. After a full turn of 4 steps, the locked desk drawer slides open.
3. Pick up the brass key from the open drawer.
4. Bring the key to the study door ahead. The door slides open, and you escape.

If you offer the door anything else, or try the drawer or door while they're locked, a hint says what's wrong.

## The room

The room is 4 × 2.8 × 4 m, centered on the calibration spot, and you face the door at the start.

| Where | What |
|---|---|
| Ahead | The study door and the grandfather clock |
| Left | The desk with the music box and a candle, the portrait, the plaque and the drawer |
| Right | Two bookshelves |
| Behind | The ghost's corner |

## Files

- `scene.js`: the whole room as plain data. The title, notice, calm mode, endings, the timer (300 seconds), the study with its furniture, lighting and five objects, and the watcher. It uses only built-in shapes and colors.
- `main.js`, `index.html` and `style.css`: not written yet. They wait for `sdk/index.js` from the integration pull request. `main.js` adds the four puzzle rules (see the spec in `.kiro/specs/escape-room/`).
- `assets/`: empty. This version has no model, image or sound files.

`endings` in `scene.js` is a new scene field that `validateScene` doesn't know yet. The integration pull request adds it.

## Optional later upgrades

Real assets can replace the built-in shapes later. None are needed to play.

Models (`.glb`, low-poly, in `assets/`): the desk, the grandfather clock, the bookshelves, the portrait, the music box, the brass key, the study door and the ghost.

Sounds (MP3, in `assets/`). Each one needs a caption in `scene.js`, so the app works with the sound off:

| Sound | Caption |
|---|---|
| Music box tune, when it turns | "A music box plays a slow tune" |
| Drawer unlocking | "A lock clicks" |
| Door sliding open | "The door slides open" |
| Clock ticking, looping | "A clock ticks" |
| Candle going out, on timeout | "The candle goes out" |

Every asset must be free to use (CC0 or your own) and credited in the root README.
