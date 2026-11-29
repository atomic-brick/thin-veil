# sdk/shared

Pure helpers that two or more SDK components use, starting with `math.js` for rotations and angles.

- Everything here is pure: no browser APIs and no clock reads, so tests can import it in Node.
- A helper that only one component uses stays in that component. It moves here when a second component needs it.

Not built yet.
