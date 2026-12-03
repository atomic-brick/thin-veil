# tools

Helpers for working on the project. None of them is loaded by an app.

- `recorder/`: records sensor and hand samples as JSON (see its own README).
- `polyhaven.mjs`: downloads a free asset from Poly Haven for an app's `assets/` folder. Node 22 or later, no dependencies.

## polyhaven.mjs

```
node tools/polyhaven.mjs <asset-id> <out-folder> [--texture]
```

Poly Haven (polyhaven.com) publishes models and textures under CC0: free to use for anything, with no credit needed. We credit them anyway, in the README of each app that uses one. The tool reads `https://api.polyhaven.com/files/<asset-id>`, and it also reads `/info/<asset-id>` for the asset's name and authors.

| | What it downloads | What it writes |
|---|---|---|
| A model | The 1k glTF, and every file in its `include` list: the `.bin` and the `.jpg` images (diffuse, normal, and the ARM map for ambient occlusion, roughness and metalness) | One binary `<id>.glb`: the buffers joined into one BIN chunk, each image stored in it as a bufferView, the `uri` fields removed, and every piece aligned to 4 bytes |
| `--texture` | Only the 1k Diffuse `.jpg` | `<id>.jpg` |

- The file name is the id in lowercase, such as `rockingchair_01.glb`, because `scene.js` only accepts lowercase asset paths.
- Each download is checked against the md5 that Poly Haven lists.
- It prints the file size and a credit line, such as `Rockingchair 01 by Name, from Poly Haven (CC0): https://polyhaven.com/a/Rockingchair_01`. Copy the line into the app's README.
- Keep an app's models, textures and sounds to about 10 MB in total. A 1k model is usually 0.5 to 3 MB, so check the size it prints.
- A model's real size is in its accessors' `min` and `max`. Poly Haven models are in metres, with their origin on the floor.

Example:

```
node tools/polyhaven.mjs Rockingchair_01 apps/escape-room/assets
node tools/polyhaven.mjs decrepit_wallpaper apps/escape-room/assets --texture
```

Tests: `tests/polyhaven.test.mjs` packs a tiny fixture glTF, and runs the download steps with a fake `fetch`, so they use no network.
