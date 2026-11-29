# sdk/hand

Hand input. Finds the player's hand in camera frames and turns it into four gestures:

- tap (quick pinch): select
- hold (pinch and keep): pick up
- use (wrist turn, or bring to a target while holding): use
- release (open hand): let go

Camera frames are processed on the device only, and never stored or sent. Every gesture has a touch and mouse fallback. This component also draws the hand marker, and it's the only one that uses MediaPipe.

Planned files: `index.js` (public API), `core.js` (pure logic) and `web.js` (browser code).

Not built yet.
