// Builds a scene's Three.js objects from its scene.js entry: the room, the
// background and the lights. Browser code.

import {
  Color, DirectionalLight, EquirectangularReflectionMapping, Group, HemisphereLight, Mesh,
  MeshStandardMaterial, PlaneGeometry, PointLight, SRGBColorSpace, TextureLoader,
} from 'three';
import { DEFAULTS, DEFAULT_LIGHTS } from '../core/scene-format.js';
import { walkingArea } from '../core/room.js';

/** Three.js intensities for scene.js intensity 1. */
const AMBIENT_INTENSITY = 1.6;
const POINT_INTENSITY = 12;
const DIRECTIONAL_INTENSITY = 2;

/**
 * @typedef {object} BuiltScene
 * @property {import('../core/scene-format.js').SceneEntry} entry
 * @property {Group} root  Everything in the scene.
 * @property {Color | import('three').Texture} background
 * @property {import('../core/room.js').Area} area  The walking area.
 * @property {() => void} dispose  Frees the scene's GPU memory.
 */

/** Resolves an assets/ path against the page, the way the browser would. */
export const assetUrl = (path) => new URL(path, document.baseURI).href;

/** Wraps a load failure in an error that names the file, what uses it and the scene. */
export function loadError(path, what, sceneId, error) {
  const reason = error instanceof Error ? error.message : String(error);
  return new Error(`Couldn't load "${path}" for ${what} in scene "${sceneId}": ${reason}. Check that the file is in the app's assets/ folder and that the name matches exactly.`);
}

function plainRoom({ size, wallColor = DEFAULTS.wallColor, floorColor = DEFAULTS.floorColor }) {
  const [width, height, depth] = size;
  const walls = new MeshStandardMaterial({ color: new Color(wallColor), roughness: 0.95, metalness: 0 });
  const ceiling = new MeshStandardMaterial({ color: new Color(wallColor).multiplyScalar(0.8), roughness: 0.95, metalness: 0 });
  const floor = new MeshStandardMaterial({ color: new Color(floorColor), roughness: 0.85, metalness: 0 });
  const room = new Group();
  room.name = 'room';
  const face = (w, h, material, place) => {
    const mesh = new Mesh(new PlaneGeometry(w, h), material);
    place(mesh);
    room.add(mesh);
  };
  face(width, depth, floor, (mesh) => mesh.rotation.set(-Math.PI / 2, 0, 0));
  face(width, depth, ceiling, (mesh) => {
    mesh.rotation.set(Math.PI / 2, 0, 0);
    mesh.position.y = height;
  });
  face(width, height, walls, (mesh) => mesh.position.set(0, height / 2, -depth / 2));
  face(width, height, walls, (mesh) => {
    mesh.rotation.y = Math.PI;
    mesh.position.set(0, height / 2, depth / 2);
  });
  face(depth, height, walls, (mesh) => {
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(-width / 2, height / 2, 0);
  });
  face(depth, height, walls, (mesh) => {
    mesh.rotation.y = -Math.PI / 2;
    mesh.position.set(width / 2, height / 2, 0);
  });
  return room;
}

function addLights(root, lighting) {
  const ambient = lighting?.ambient ?? DEFAULTS.ambient;
  const lights = lighting ? lighting.lights ?? [] : DEFAULT_LIGHTS;
  if (ambient > 0) root.add(new HemisphereLight(0xffffff, 0x8a8076, ambient * AMBIENT_INTENSITY));
  for (const light of lights) {
    const color = new Color(light.color ?? DEFAULTS.lightColor);
    const intensity = light.intensity ?? DEFAULTS.lightIntensity;
    const made = light.type === 'point'
      ? new PointLight(color, intensity * POINT_INTENSITY, 0, 2)
      : new DirectionalLight(color, intensity * DIRECTIONAL_INTENSITY);
    made.position.set(...light.position);
    root.add(made);
  }
}

async function loadBackground(entry) {
  const value = entry.background ?? DEFAULTS.background;
  if (value.startsWith('#')) return new Color(value);
  try {
    const texture = await new TextureLoader().loadAsync(assetUrl(value));
    texture.mapping = EquirectangularReflectionMapping;
    texture.colorSpace = SRGBColorSpace;
    return texture;
  } catch (error) {
    throw loadError(value, 'the background', entry.id, error);
  }
}

/** Frees the geometries, materials and textures under a node. */
export function disposeTree(root) {
  const textures = new Set();
  root.traverse((node) => {
    node.geometry?.dispose();
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      material.dispose();
    }
  });
  for (const texture of textures) {
    texture.source?.data?.close?.();
    texture.dispose();
  }
}

/**
 * Builds a scene completely, so a failed load never leaves half a scene.
 * @param {import('../core/scene-format.js').SceneEntry} entry  A valid scene.
 * @returns {Promise<BuiltScene>}
 */
export async function buildScene(entry) {
  const root = new Group();
  root.name = `scene ${entry.id}`;
  const background = await loadBackground(entry);
  root.add(plainRoom(entry.room));
  addLights(root, entry.lighting);
  return {
    entry,
    root,
    background,
    area: walkingArea(entry.room),
    dispose() {
      disposeTree(root);
      if ('isTexture' in background) background.dispose();
    },
  };
}
