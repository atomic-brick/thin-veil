# vendor/three

Three.js r187 (npm `three@0.187.0`, MIT), pinned. It renders the virtual space, and only the space component's browser files import it.

These are the files we use, plus the files they import, byte for byte as published, in Three.js's own folder layout:

| File | Bytes | sha256 |
|---|---|---|
| `build/three.module.js` | 658900 | `104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341` |
| `build/three.core.js` | 1474799 | `613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578` |
| `examples/jsm/loaders/GLTFLoader.js` | 119861 | `532ac726e120039acbcd6cf54328c57acbf7b438176afaa6951257126d11bff1` |
| `examples/jsm/utils/BufferGeometryUtils.js` | 39153 | `7bda2a8ba836b2bcf67cb938d4b9e1bb5d1b1bc616817103ed858c0b58296ce7` |
| `examples/jsm/utils/SkeletonUtils.js` | 11535 | `b1632a703206c3d830de9fcbe515696770d04b71a15ee6b50afa6d2c3298c86f` |
| `LICENSE` | 1081 | `8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc` |

`three.module.js` imports `three.core.js`. `GLTFLoader.js` imports `three`, `BufferGeometryUtils.js` and `SkeletonUtils.js`, and both utils import `three`. Each page's import map maps `three` to `build/three.module.js` and `three/addons/` to `examples/jsm/`.

## Where they came from

The files come from `https://registry.npmjs.org/three/-/three-0.187.0.tgz` (4,795,351 bytes). Its sha512 matches the registry's `integrity` for 0.187.0: `sha512-Qiu7R+Cmh8CstZsY1uJOSWnVlfo7ZtNLV7mF8Jltk3LB3AtDu9cRZlcnRKkAk8Y4z6KKw35z7Y7Urd7jWY8etA==`. They were copied unchanged from the package's `package/` folder. `tests/space-vendor.test.mjs` checks the sha256 of each file, so an accidental edit or line-ending change fails `npm test`.

To update Three.js, download the new tarball, check its sha512 against `https://registry.npmjs.org/three/<version>`, copy the same files, and update the table and the test.
