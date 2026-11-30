# vendor/mediapipe

MediaPipe Hand Landmarker: `@mediapipe/tasks-vision` 1.2.3 (Apache-2.0), pinned. Only the hand component's browser files (`sdk/hand/web.js`) import it, and only when hand input is first turned on.

## Files

| File | Bytes | sha256 |
|---|---|---|
| `vision_bundle.mjs` | 155990 | `fb0c02c296f44ce0cc324ba16bd646d8773eb4a7847db4019cc4d0430db7a9b5` |
| `wasm/vision_wasm_internal.js` | 336624 | `2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309` |
| `wasm/vision_wasm_internal.wasm` | 14665716 | `225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf` |
| `hand_landmarker.task` | 7819105 | `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` |
| `LICENSE` | 12331 | `8707eef0533987efc5b155d64761eeb6e20793f50b9bd1a68dad1cf4719d0ed8` |

The largest file is the WebAssembly binary at 14.7 MB, well under GitHub's 50 MB warning limit. `tests/hand-vendor.test.mjs` pins every size and hash above and fails if a file changes, if another file appears here, or if this table stops matching.

## Where each file came from

Checked on 2026-11-30.

- **Library files** (`vision_bundle.mjs`, the two `wasm/` files): from `npm pack @mediapipe/tasks-vision@1.2.3`. The tarball's sha512 integrity (`sha512-sxJyfhbN+EamexhaaCmUlw7v8vWWMum7VDsORe6d4c8Dk/xlI4qiIgoSw9cE9hpvYhVRRVLIA8y605FbqWkNeQ==`) and sha1 (`269f616515f3e244c9812e7738aa71551cbd9822`) matched the registry's `dist` values before anything was copied. The files are unchanged.
- **Not copied:** the CommonJS and script bundles, the source maps, `vision.d.ts`, and the `vision_wasm_module_internal.*` pair, which is used only by `FilesetResolver.forVisionTasks(path, true)`. Version 1.2.3 ships no `nosimd` build, so there is none to copy.
- **LICENSE:** the npm package has no license file, so this is the Apache License 2.0 text from `https://raw.githubusercontent.com/google-ai-edge/mediapipe/master/LICENSE`.
- **Model:** `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task`. On the day it was downloaded, `latest` and `.../float16/1/hand_landmarker.task` were the same file (identical bytes and sha256, last modified 2023-04-26 on Google's side), so this is float16 version 1, as `.kiro/steering/tech.md` says.

## Privacy

The bundle contains code that posts usage logs to `https://odml.pa.googleapis.com/v1/log` (the package points to https://goo.gle/mediapipe-privacy). We haven't observed whether it runs in our pages. Every page that loads hand input must keep `connect-src 'self' blob:` in its Content-Security-Policy, so the browser blocks that request and the page contacts no other site. When that request fails, the bundle's logger records an error and stops its timer. Whether the browser's CSP report shows up in the console is for the device checklist to confirm.

## Updating

Download the new package with `npm pack`, compare its integrity with `npm view <package>@<version> dist`, copy the same files, then update the table above and the pins in `tests/hand-vendor.test.mjs` together.
