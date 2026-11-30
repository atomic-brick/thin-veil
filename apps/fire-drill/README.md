# Fire Drill

The second app built on ThinVeil: fire safety training. The player walks around one room and practices putting out fires, in scenarios picked from a menu: a small fire put out with an extinguisher, and if there's time, a kitchen grease fire and an electrical fire. A wrong choice shows a calm hint and counts as a mistake, never a scare.

Calm mode is the default, and an optional timer gives a pressure mode. The start screen shows a short content notice about fire. The end screen shows a session report that the player can download as JSON or CSV. Nothing is sent.

The room is the built-in room, or a real room scanned with a phone app and exported as `.glb`.

Planned files: `index.html`, `scene.js` (the room and the scenarios, as plain data), `main.js` (what happens when the player interacts), `style.css` and `assets/` (models, textures and sounds).

Not built yet.
