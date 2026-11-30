// Actors: figures that aren't objects of the scene, such as the watcher addon's
// ghost. An actor can't be targeted, held or used, and it isn't part of a
// scene in scene.js, so it stays when another scene loads. Browser code.

import { Color, DoubleSide, FrontSide, Group, Mesh, MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneModel } from 'three/addons/utils/SkeletonUtils.js';
import { DEFAULTS } from '../core/scene-format.js';
import { shapePose } from '../core/shapes.js';
import { assetUrl, disposeTree, UNIT_SHAPES } from './build.js';

const radians = (degrees) => (degrees * Math.PI) / 180;

/**
 * What an actor looks like: parts made of built-in shapes, or a model.
 * @typedef {object} ActorLook
 * @property {Array<{ shape: 'box' | 'cylinder' | 'sphere' | 'plane', size: [number, number, number], color?: string, position: [number, number, number], rotation?: [number, number, number] }>} [parts]
 *   Built-in shapes. Each is centered at `position`, in metres from the figure's feet, with +z its front, and turned by `rotation` in degrees.
 * @property {string} [model]  Or a .glb in the app's assets/ folder. Its front is +z, and its origin is at its feet.
 */

/**
 * @typedef {object} ActorPose
 * @property {[number, number, number]} position  Where the figure's feet are, in metres from the calibration spot.
 * @property {number} yaw  Radians about +y. 0 faces +z, like a glTF model.
 * @property {number} opacity  0 to 1. The figure is hidden at 0.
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
  const hasParts = Array.isArray(look?.parts) && look.parts.length > 0;
  if (!hasParts && typeof look?.model !== 'string') {
    throw new TypeError("addActor(look): look needs parts, a list of shapes such as [{ shape: 'sphere', size: [0.2, 0.25, 0.2], position: [0, 1.6, 0] }], or a model such as 'assets/ghost.glb'.");
  }
  const figure = new Group();
  figure.name = 'actor';
  const materials = [];
  const geometries = [];
  let source = null;

  if (look.model) {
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

  let removed = false;
  return {
    figure,
    setPose({ position, yaw, opacity }) {
      if (removed) return;
      figure.position.set(position[0], position[1], position[2]);
      figure.rotation.set(0, yaw, 0);
      figure.visible = opacity > 0.001;
      for (const material of materials) {
        material.opacity = opacity;
        // Below full opacity the figure doesn't hide what's behind it, so it fades in cleanly.
        material.depthWrite = opacity >= 0.999;
      }
    },
    remove() {
      if (removed) return;
      removed = true;
      figure.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      if (source) disposeTree(source);
    },
  };
}
