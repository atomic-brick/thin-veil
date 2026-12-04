// Tests for actors that are a photo (spec study-restyle, "feat: actors can be a photo"): the checks on
// the look, the plane's size, how it turns, and the figure the browser code builds with the real
// Three.js. web/actor.js imports 'three' by its bare name, as the browser's import map does, so this
// test gives Node the same map before it imports the file. The image loader gets a fake page.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import { actorLookProblem, photoSize, yawToFace, MAX_PHOTO_HEIGHT, DEFAULT_ALPHA_TEST } from '../sdk/space/core/actor-look.js';

const vendor = new URL('../vendor/three/', import.meta.url).href;
/** The page's import map: 'three' and 'three/addons/' are the vendored files. */
function resolveThree(specifier, context, next) {
  if (specifier === 'three') return { url: `${vendor}build/three.module.js`, shortCircuit: true };
  if (specifier.startsWith('three/addons/')) return { url: `${vendor}examples/jsm/${specifier.slice('three/addons/'.length)}`, shortCircuit: true };
  return next(specifier, context);
}
if (nodeModule.registerHooks) {
  nodeModule.registerHooks({ resolve: resolveThree });
} else {
  // Older Node 22: hooks run on their own thread, so they come in as a module.
  nodeModule.register(`data:text/javascript,${encodeURIComponent(`export const resolve = async (s, c, n) => (${resolveThree.toString().replace('function resolveThree', 'function')})(s, c, n); const vendor = ${JSON.stringify(vendor)};`)}`);
}

const THREE = await import('three');
const { buildActor, buildPhotoFigure } = await import('../sdk/space/web/actor.js');

const near = (actual, expected, message, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} is not ${expected}`);

const look = (extra = {}) => ({ image: 'assets/ghost.png', height: 1.65, ...extra });

test('actorLookProblem accepts parts, a model and a photo, and says what is wrong with anything else', () => {
  assert.equal(actorLookProblem({ parts: [{ shape: 'sphere', size: [1, 1, 1], position: [0, 1, 0] }] }), null);
  assert.equal(actorLookProblem({ model: 'assets/ghost.glb' }), null);
  assert.equal(actorLookProblem(look()), null);
  assert.equal(actorLookProblem(look({ tint: '#c3d3f2', unlit: false, alphaTest: 0.3, billboard: false })), null);
  assert.match(actorLookProblem(null), /look must be an object/);
  assert.match(actorLookProblem({}), /needs parts, a list of shapes.*or a model.*or an image such as/);
  assert.match(actorLookProblem(look({ parts: [] })), /an image, and parts or a model too/);
  assert.match(actorLookProblem(look({ model: 'assets/ghost.glb' })), /an image, and parts or a model too/);
  assert.match(actorLookProblem(look({ image: 'assets/ghost.jpg' })), /must be a \.png or \.webp in the app's assets\/ folder/);
  assert.match(actorLookProblem(look({ image: 'assets/Ghost.png' })), /lowercase/);
  assert.match(actorLookProblem(look({ image: '../ghost.png' })), /assets\/ folder/);
  assert.match(actorLookProblem(look({ image: 'https://example.com/assets/ghost.png' })), /assets\/ folder/);
  assert.match(actorLookProblem({ image: 'assets/ghost.png' }), /height is needed for an image/);
  assert.match(actorLookProblem(look({ height: 0 })), /above 0 and up to 10/);
  assert.match(actorLookProblem(look({ height: MAX_PHOTO_HEIGHT + 1 })), /up to 10/);
  assert.match(actorLookProblem(look({ tint: 'blue' })), /tint must be a color such as '#c3d3f2'/);
  assert.match(actorLookProblem(look({ alphaTest: 2 })), /alphaTest must be from 0 to 1/);
  assert.match(actorLookProblem(look({ unlit: 'yes' })), /unlit must be true or false/);
  assert.match(actorLookProblem(look({ billboard: 1 })), /billboard must be true or false/);
  assert.match(actorLookProblem(look({ height2: 1 })), /"height2" isn't a field of an image look/);
});

test('photoSize keeps the image\'s proportions, and yawToFace turns toward a point', () => {
  assert.deepEqual(photoSize(1.65, 400, 800), { width: 0.825, height: 1.65 });
  assert.deepEqual(photoSize(2, 800, 400), { width: 4, height: 2 });
  assert.deepEqual(photoSize(1.65, 0, 0), { width: 1.65, height: 1.65 }, 'an image with no size is square');
  near(yawToFace(0, 0, 0, 5), 0, 'toward +z is 0');
  near(yawToFace(0, 0, 5, 0), Math.PI / 2, 'toward +x');
  near(yawToFace(0, 0, 0, -5), Math.PI, 'toward -z');
  near(yawToFace(1, 1, 1, 1), 0, 'the same spot');
  assert.equal(DEFAULT_ALPHA_TEST, 0.5);
});

const texture = () => new THREE.Texture({ width: 400, height: 800 });

test('the photo is one plane, as tall as asked, as wide as the image, standing on the floor', () => {
  const { figure } = buildPhotoFigure(look(), texture());
  figure.position.set(1.4, 0, 1.5);
  figure.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(figure);
  near(box.min.y, 0, 'its feet are on the floor');
  near(box.max.y, 1.65, 'and it is height tall');
  near(box.max.x - box.min.x, 0.825, 'half as wide as tall, like the image');
  near((box.max.x + box.min.x) / 2, 1.4, 'centered on its position');
  assert.equal(figure.children.length, 1);
  assert.equal(figure.children[0].geometry.type, 'PlaneGeometry');
});

test('the photo is unlit, fogged, edge-cut and tinted, as asked', () => {
  const photo = buildPhotoFigure(look({ tint: '#c3d3f2' }), texture());
  const { material } = photo;
  assert.equal(material.type, 'MeshBasicMaterial', 'unlit: the lights do not change it');
  assert.equal(material.fog, true, 'but the fog does');
  assert.equal(material.transparent, true);
  assert.equal(material.alphaTest, 0.5, 'the default cut is a half');
  assert.equal(material.side, THREE.DoubleSide);
  assert.equal(material.color.getHexString(), 'c3d3f2', 'the tint');
  assert.equal(material.map.colorSpace, THREE.SRGBColorSpace);
  assert.equal(buildPhotoFigure(look({ alphaTest: 0.3 }), texture()).material.alphaTest, 0.3);
  assert.equal(buildPhotoFigure(look(), texture()).material.color.getHexString(), 'ffffff', 'no tint by default');
  assert.equal(buildPhotoFigure(look({ unlit: false }), texture()).material.type, 'MeshStandardMaterial', 'lit when asked');
});

/** Where the plane's front (+z) points in the world, as [x, y, z]. */
const frontOf = (mesh) => new THREE.Vector3(0, 0, 1).transformDirection(mesh.matrixWorld).toArray();

test('the photo always turns to face the camera around the vertical axis, whatever the pose\'s yaw', () => {
  const { figure, mesh } = buildPhotoFigure(look(), texture());
  figure.position.set(2, 0, 3);
  for (const yaw of [0, 1, -2.5, Math.PI]) {
    figure.rotation.set(0, yaw, 0);
    figure.updateMatrixWorld(true);
    for (const at of [[0, 1.5, 0], [-3, 1.5, 4], [5, 2, 3], [2, 1.5, -6]]) {
      const camera = new THREE.PerspectiveCamera();
      camera.position.set(...at);
      camera.updateMatrixWorld(true);
      mesh.onBeforeRender(null, null, camera);
      const front = frontOf(mesh);
      const wanted = new THREE.Vector3(at[0] - 2, 0, at[2] - 3).normalize();
      near(front[0], wanted.x, `yaw ${yaw}, camera ${at}: front x`);
      near(front[2], wanted.z, `yaw ${yaw}, camera ${at}: front z`);
      near(front[1], 0, 'it never tips: only the vertical axis turns');
      // Its feet stay on the floor and it stays upright.
      const up = new THREE.Vector3(0, 1, 0).transformDirection(mesh.matrixWorld).toArray();
      near(up[1], 1, 'upright');
    }
  }
});

test('with billboard false, the pose\'s yaw turns the plane, and the camera does not', () => {
  const { figure, mesh } = buildPhotoFigure(look({ billboard: false }), texture());
  figure.rotation.set(0, 1, 0);
  figure.updateMatrixWorld(true);
  const before = frontOf(mesh);
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(-5, 1.5, 4);
  camera.updateMatrixWorld(true);
  mesh.onBeforeRender(null, null, camera);
  assert.deepEqual(frontOf(mesh).map((n) => n.toFixed(6)), before.map((n) => n.toFixed(6)));
  near(before[0], Math.sin(1)); // yaw 1 about +y turns +z toward +x
  near(before[2], Math.cos(1));
});

/** A page for the image loader: images that load at once, with the size we say. */
function withFakePage(run) {
  const saved = globalThis.document;
  const requested = [];
  globalThis.document = {
    baseURI: 'http://localhost/apps/escape-room/',
    createElementNS: () => {
      const listeners = {};
      const image = {
        width: 400,
        height: 800,
        addEventListener: (name, fn) => { listeners[name] = fn; },
        removeEventListener: () => {},
        set src(value) {
          requested.push(value);
          const fail = value.includes('missing');
          setTimeout(() => listeners[fail ? 'error' : 'load']?.call(image, { message: 'not found' }), 0);
        },
      };
      return image;
    },
  };
  return Promise.resolve(run(requested)).finally(() => { globalThis.document = saved; });
}

test('buildActor loads the image from the app, and the actor fades without losing its edge', () => withFakePage(async (requested) => {
  const actor = await buildActor(look({ tint: '#c3d3f2' }));
  assert.deepEqual(requested, ['http://localhost/apps/escape-room/assets/ghost.png'], 'one image, from the app\'s assets/ folder');
  const mesh = actor.figure.children[0];
  actor.setPose({ position: [1.4, 0.04, 1.5], yaw: 0.5, opacity: 0.5 });
  assert.deepEqual(actor.figure.position.toArray(), [1.4, 0.04, 1.5]);
  assert.equal(actor.figure.rotation.y, 0.5);
  assert.equal(actor.figure.visible, true);
  assert.equal(mesh.material.opacity, 0.5);
  assert.equal(mesh.material.depthWrite, false, 'below full opacity it does not hide what is behind it');
  // The photo's alpha is multiplied by the opacity, so the cut scales with it, or a half see-through photo would vanish.
  near(mesh.material.alphaTest, 0.25, 'the cut scales with the opacity');
  actor.setPose({ position: [1.4, 0, 1.5], yaw: 0, opacity: 1 });
  assert.equal(mesh.material.alphaTest, 0.5);
  assert.equal(mesh.material.depthWrite, true);
  actor.setPose({ position: [1.4, 0, 1.5], yaw: 0, opacity: 0 });
  assert.equal(actor.figure.visible, false, 'hidden at 0');
  assert.ok(mesh.material.alphaTest > 0, 'but the cut stays above 0, so the material keeps it');
  let disposed = 0;
  mesh.material.addEventListener('dispose', () => { disposed += 1; });
  actor.remove();
  actor.remove();
  assert.equal(disposed, 1, 'its material is freed once');
  actor.setPose({ position: [9, 9, 9], yaw: 0, opacity: 1 });
  assert.notDeepEqual(actor.figure.position.toArray(), [9, 9, 9], 'a removed actor ignores poses');
}));

test('a pose can tilt the figure about its own front-to-back axis, after the yaw', () => withFakePage(async () => {
  const actor = await buildActor(look({ billboard: false }));
  actor.setPose({ position: [0, 0, 0], yaw: 0.5, opacity: 1, tilt: 0.1 });
  assert.deepEqual(actor.figure.rotation.toArray().slice(0, 3), [0, 0.5, 0.1]);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(actor.figure.quaternion);
  near(Math.hypot(up.x, up.z), Math.sin(0.1), 'its head leans by the tilt');
  actor.setPose({ position: [0, 0, 0], yaw: 0.5, opacity: 1 });
  assert.equal(actor.figure.rotation.z, 0, 'no tilt by default');
}));

test('an overlay figure is drawn last and without a depth test, whatever its look', () => withFakePage(async () => {
  const { OVERLAY_ORDER } = await import('../sdk/space/web/actor.js');
  const meshesOf = (actor) => { const found = []; actor.figure.traverse((node) => { if (node.isMesh) found.push(node); }); return found; };
  const photo = await buildActor(look({ overlay: true }));
  const parts = await buildActor({ overlay: true, parts: [{ shape: 'sphere', size: [0.2, 0.25, 0.2], position: [0, 1.6, 0] }, { shape: 'box', size: [0.2, 0.2, 0.2], position: [0, 1, 0] }] });
  for (const actor of [photo, parts]) {
    assert.ok(meshesOf(actor).length > 0);
    for (const mesh of meshesOf(actor)) {
      assert.equal(mesh.renderOrder, OVERLAY_ORDER, 'after everything else');
      assert.equal(mesh.material.depthTest, false, 'with no depth test, so a wall does not hide it');
    }
  }
  const plain = await buildActor(look());
  assert.equal(meshesOf(plain)[0].renderOrder, 0);
  assert.equal(meshesOf(plain)[0].material.depthTest, true);
  assert.match(actorLookProblem({ ...look(), overlay: 'yes' }), /overlay must be true or false/);
  assert.match(actorLookProblem({ parts: [{}], overlay: 1 }), /overlay must be true or false/);
  assert.equal(actorLookProblem({ parts: [{ shape: 'box' }], overlay: true }), null);
}));

test('buildActor says what is wrong with a look before it loads anything, and names a file that is missing', () => withFakePage(async (requested) => {
  await assert.rejects(buildActor({ image: 'assets/ghost.jpg', height: 1 }), (error) => error instanceof TypeError && /must be a \.png or \.webp/.test(error.message));
  await assert.rejects(buildActor({ image: 'assets/ghost.png' }), /height is needed for an image/);
  await assert.rejects(buildActor({}), /needs parts/);
  assert.deepEqual(requested, [], 'nothing was loaded');
  await assert.rejects(buildActor({ image: 'assets/missing.png', height: 1 }), /Couldn't load "assets\/missing\.png" for the figure.*assets\/ folder and that the name matches exactly/);
}));

test('shapes and models still work as before', () => withFakePage(async () => {
  const actor = await buildActor({ parts: [{ shape: 'sphere', size: [0.2, 0.25, 0.2], position: [0, 1.6, 0], color: '#ece8e1' }] });
  actor.setPose({ position: [1, 0, 1], yaw: 0, opacity: 0.5 });
  assert.equal(actor.figure.children.length, 2, 'the shape, and the point its sounds come from');
  assert.equal(actor.figure.children[0].children[0].material.opacity, 0.5);
  assert.equal(actor.figure.children[0].children[0].material.alphaTest, 0, 'no cut for shapes');
}));
