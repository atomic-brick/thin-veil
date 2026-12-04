// Actors: figures that aren't objects of the scene, such as the watcher addon's
// ghost. An actor can't be targeted, held or used, and it isn't part of a
// scene in scene.js, so it stays when another scene loads. Browser code.

import {
  Color, DoubleSide, FrontSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, TextureLoader, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneModel } from 'three/addons/utils/SkeletonUtils.js';
import { DEFAULTS } from '../core/scene-format.js';
import { shapePose } from '../core/shapes.js';
import { actorLookProblem, photoSize, yawToFace, DEFAULT_ALPHA_TEST } from '../core/actor-look.js';
import { assetUrl, disposeTree, UNIT_SHAPES } from './build.js';

const radians = (degrees) => (degrees * Math.PI) / 180;

/** How high a figure's voice is above its feet, in metres: about its mouth. */
export const VOICE_HEIGHT = 1.4;

/** The render order of an overlay figure: after everything else. */
export const OVERLAY_ORDER = 999;

/**
 * What an actor looks like: parts made of built-in shapes, or a model.
 * @typedef {object} ActorLook
 * @property {Array<{ shape: 'box' | 'cylinder' | 'sphere' | 'plane', size: [number, number, number], color?: string, position: [number, number, number], rotation?: [number, number, number] }>} [parts]
 *   Built-in shapes. Each is centered at `position`, in metres from the figure's feet, with +z its front, and turned by `rotation` in degrees.
 * @property {string} [model]  Or a .glb in the app's assets/ folder. Its front is +z, and its origin is at its feet.
 * @property {string} [image]  Or a photo: a .png or .webp in the app's assets/ folder, on a plane standing on the floor. It needs `height`, and can have `tint`, `unlit`, `alphaTest` and `billboard`. See PhotoLook in core/actor-look.js.
 * @property {number} [height]  A photo's height in metres.
 * @property {string} [tint]  A photo's tint, '#rrggbb'.
 * @property {boolean} [unlit]  A photo the scene's lights don't change. Default true.
 * @property {boolean} [overlay]  A figure drawn over everything, with no depth test, such as a reflection in a mirror.
 * @property {number} [alphaTest]  A photo's alpha cut, 0 to 1. Default 0.5.
 * @property {boolean} [billboard]  A photo that always faces the camera around the vertical axis. Default true.
 */

/**
 * The photo's plane: `height` tall, as wide as the image is, with its feet at the origin and its front toward +z.
 * With `billboard`, it turns about the vertical axis to face the camera each time it is drawn, so it is never seen edge-on.
 * @param {import('../core/actor-look.js').PhotoLook} look
 * @param {import('three').Texture} texture  The loaded image. Its `image` has the width and height.
 * @returns {{ figure: Group, mesh: Mesh, material: import('three').Material, geometry: PlaneGeometry }}
 */
export function buildPhotoFigure(look, texture) {
  const { width, height } = photoSize(look.height, texture.image?.width, texture.image?.height);
  texture.colorSpace = SRGBColorSpace;
  const parameters = {
    map: texture,
    color: new Color(look.tint ?? '#ffffff'),
    transparent: true,
    alphaTest: look.alphaTest ?? DEFAULT_ALPHA_TEST,
    side: DoubleSide,
    fog: true,
  };
  const material = look.unlit === false ? new MeshStandardMaterial({ ...parameters, roughness: 1, metalness: 0 }) : new MeshBasicMaterial(parameters);
  const geometry = new PlaneGeometry(1, 1);
  // The plane's bottom edge is at y = 0, so the figure stands on the floor at its position.
  geometry.translate(0, 0.5, 0);
  const mesh = new Mesh(geometry, material);
  mesh.scale.set(width, height, 1);
  const figure = new Group();
  figure.name = 'actor';
  figure.add(mesh);
  if (look.billboard !== false) {
    const camera = new Vector3();
    const place = new Vector3();
    mesh.onBeforeRender = (renderer, scene, viewer) => {
      // Called just before the plane is drawn, with the camera that draws it: turn about the vertical axis toward it.
      mesh.getWorldPosition(place);
      viewer.getWorldPosition(camera);
      const parentYaw = figure.rotation.y;
      mesh.rotation.y = yawToFace(place.x, place.z, camera.x, camera.z) - parentYaw;
      mesh.updateMatrix();
      mesh.matrixWorld.multiplyMatrices(figure.matrixWorld, mesh.matrix);
    };
  }
  return { figure, mesh, material, geometry };
}

/**
 * @typedef {object} ActorPose
 * @property {[number, number, number]} position  Where the figure's feet are, in metres from the calibration spot.
 * @property {number} yaw  Radians about +y. 0 faces +z, like a glTF model.
 * @property {number} opacity  0 to 1. The figure is hidden at 0.
 * @property {number} [tilt]  A lean to the side, in radians about the figure's own front-to-back axis, such as a head tilt. Default 0.
 */

/**
 * A figure in the scene.
 * @typedef {object} Actor
 * @property {(pose: ActorPose) => void} setPose
 * @property {() => void} remove  Takes the figure out of the scene and frees it. Removing twice is harmless.
 */

/**
 * Builds a figure. It's not in the scene until the caller adds `figure` to one.
 * Every figure has its own materials, so fading one doesn't fade the scene's shapes.
 * @param {ActorLook} look
 * @returns {Promise<Actor & { figure: Group }>}
 */
export async function buildActor(look) {
  const problem = actorLookProblem(look);
  if (problem) throw new TypeError(problem);
  const photo = typeof look.image === 'string';
  let figure = new Group();
  figure.name = 'actor';
  const materials = [];
  const geometries = [];
  let source = null;
  let texture = null;
  /** The alpha test a photo had when it was built: it scales with the opacity, so a fading photo keeps its edge. */
  let photoAlphaTest = 0;

  if (photo) {
    try {
      texture = await new TextureLoader().loadAsync(assetUrl(look.image));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Couldn't load "${look.image}" for the figure: ${reason}. Check that the file is in the app's assets/ folder and that the name matches exactly.`);
    }
    const built = buildPhotoFigure(look, texture);
    figure = built.figure;
    materials.push(built.material);
    geometries.push(built.geometry);
    photoAlphaTest = built.material.alphaTest;
  } else if (look.model) {
    let gltf;
    try {
      gltf = await new GLTFLoader().loadAsync(assetUrl(look.model));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Couldn't load "${look.model}" for the figure from addons.watcher.model: ${reason}. Check that the file is in the app's assets/ folder and that the name matches exactly.`);
    }
    source = gltf.scene;
    const copy = cloneModel(source);
    copy.traverse((node) => {
      if (!node.isMesh) return;
      const list = Array.isArray(node.material) ? node.material : [node.material];
      const own = list.map((material) => {
        const clone = material.clone();
        clone.transparent = true;
        materials.push(clone);
        return clone;
      });
      node.material = Array.isArray(node.material) ? own : own[0];
    });
    figure.add(copy);
  } else {
    for (const part of look.parts) {
      const material = new MeshStandardMaterial({
        color: new Color(part.color ?? DEFAULTS.shapeColor),
        roughness: 0.85,
        metalness: 0,
        transparent: true,
        side: part.shape === 'plane' ? DoubleSide : FrontSide,
      });
      const geometry = UNIT_SHAPES[part.shape]();
      const mesh = new Mesh(geometry, material);
      const { scale, rotation } = shapePose(part.shape, part.size);
      mesh.scale.set(scale[0], scale[1], scale[2]);
      mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
      const holder = new Group();
      holder.position.set(part.position[0], part.position[1], part.position[2]);
      const turn = part.rotation ?? [0, 0, 0];
      holder.rotation.set(radians(turn[0]), radians(turn[1]), radians(turn[2]));
      holder.add(mesh);
      figure.add(holder);
      materials.push(material);
      geometries.push(geometry);
    }
  }

  // Where the figure's sounds come from: a point at its head, which moves and turns with it.
  const voice = new Object3D();
  voice.name = 'voice';
  voice.position.y = photo ? Math.min(VOICE_HEIGHT, look.height * 0.85) : VOICE_HEIGHT;
  figure.add(voice);

  if (look.overlay === true) {
    // Drawn last, and without asking what is in front of it, so a wall doesn't hide it.
    figure.traverse((node) => {
      if (node.isMesh) node.renderOrder = OVERLAY_ORDER;
    });
    for (const material of materials) material.depthTest = false;
  }

  let removed = false;
  return {
    figure,
    voice,
    setPose({ position, yaw, opacity, tilt = 0 }) {
      if (removed) return;
      figure.position.set(position[0], position[1], position[2]);
      // The tilt is a lean about the figure's own front-to-back axis, after it has turned by the yaw.
      figure.rotation.set(0, yaw, tilt);
      figure.visible = opacity > 0.001;
      for (const material of materials) {
        material.opacity = opacity;
        // Below full opacity the figure doesn't hide what's behind it, so it fades in cleanly.
        material.depthWrite = opacity >= 0.999;
        // A photo's alpha is multiplied by the opacity, so its cut scales with it: otherwise a half see-through
        // photo would fall under the cut and vanish.
        // It never reaches 0, because three.js compiles the cut in only for a material that starts above 0.
        if (photo) material.alphaTest = Math.max(0.001, photoAlphaTest * opacity);
      }
    },
    remove() {
      if (removed) return;
      removed = true;
      figure.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      texture?.dispose();
      if (source) disposeTree(source);
    },
  };
}
