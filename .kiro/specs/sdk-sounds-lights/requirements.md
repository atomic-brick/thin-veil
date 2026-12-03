# Requirements: sound formats and lights that follow an object

Two small SDK additions the Fire Drill restyle needs. Apps can use their own `.wav` sounds, and a fire's light can follow the fire.

## User stories

### 1. Sound formats
As an app developer, I want to use `.wav` and `.ogg` sounds as well as `.mp3`, so I can ship small synthesised sounds without converting them.

1. WHEN a sound's `file` ends in `.mp3`, `.wav` or `.ogg` THEN the SDK SHALL accept it in `validateScene`.
2. WHEN a sound's `file` has another extension THEN the SDK SHALL report a problem that names the three accepted formats.
3. WHEN a sound file is in a format the browser can decode THEN the space SHALL load and play it as it does an `.mp3`.

### 2. A light that follows an object
As an app developer, I want a light to follow an object, so a fire's light goes out with the fire.

1. WHEN a light has `follow: 'object-id'` THEN the space SHALL place it at that object's position, plus the light's optional `offset` `[x, y, z]`.
2. WHILE the followed object is hidden THEN the light SHALL be off.
3. WHEN `object:used` reports progress for the followed object THEN the light's intensity SHALL be its own intensity times `1 - progress`, never below 0.
4. WHEN the light also has `flicker` THEN the flicker SHALL still apply on top.
5. WHEN `follow` names an object that isn't in the same scene THEN `validateScene` SHALL report the scene, the light and the field, and list the objects that exist.
6. WHEN a light has `offset` and no `follow` THEN `validateScene` SHALL report that `offset` is only for lights that follow an object.
