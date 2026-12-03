// Builds a scene's Three.js objects from its scene.js entry: the room (plain
// or a model, such as a phone scan), the background, the lights and the
// objects, and frees them again. Browser code.

import {
  AmbientLight, BoxGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, EquirectangularReflectionMapping, FrontSide, Group,
  HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, SphereGeometry, SRGBColorSpace,
  TextureLoader,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneModel } from 'three/addons/utils/SkeletonUtils.js';
import { DEFAULTS, DEFAULT_LIGHTS } from '../core/scene-format.js';
import { walkingArea } from '../core/room.js';
import { shapePose } from '../core/shapes.js';
import { createMaterialLibrary } from './materials.js';
import { createSceneEffects, FULL_QUALITY } from './scene-effects.js';

/** Three.js intensities for scene.js intensity 1. */
const AMBIENT_INTENSITY = 1.6;
const POINT_INTENSITY = 12;
const DIRECTIONAL_INTENSITY = 2;
const MARKER_RADIUS = 0.03;
const MARKER_COLOR = 0xffd27a;

/**
 * One object of the scene. The holder carries the scene.js position, rotation
 * and scale; the opener and turner inside it carry the open and turn poses.
 * @typedef {object} BuiltObject
 * @property {import('../core/scene-format.js').SceneObject} def
 * @property {Group} holder
 * @property {Group} opener
 * @property {Group} turner
 * @property {Mesh | null} marker  A hotspot's marker.
 */

/**
 * @typedef {object} BuiltScene
 * @property {import('../core/scene-format.js').SceneEntry} entry
 * @property {Group} root  Everything in the scene.
 * @property {Map<string, BuiltObject>} objects
 * @property {Color | import('three').Texture} background
 * @property {import('../core/room.js').Area} area  The walking area.
 * @property {ReturnType<typeof createSceneEffects>} effects  The scene's own lights, glow halos and particles.
 * @property {() => void} dispose  Frees the scene's GPU memory, including objects that were moved out of the root.
 */

/** Resolves an assets/ path against the page, the way the browser would. */
export const assetUrl = (path) => new URL(path, document.baseURI).href;

/** Wraps a load failure in an error that names the file, what uses it and the scene. */
export function loadError(path, what, sceneId, error) {
  const reason = error instanceof Error ? error.message : String(error);
  return new Error(`Couldn't load "${path}" for ${what} in scene "${sceneId}": ${reason}. Check that the file is in the app's assets/ folder and that the name matches exactly.`);
}

const words = (list) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/** Frees the geometries, materials and textures under a node. Freeing twice is harmless. */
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

/** Sets a node's position, rotation (degrees) and scale from scene.js. */
function place(node, { position = [0, 0, 0], rotation = [0, 0, 0], scale = 1 }) {
  node.position.set(position[0], position[1], position[2]);
  node.rotation.set(...rotation.map((degrees) => (degrees * Math.PI) / 180));
  if (typeof scale === 'number') node.scale.setScalar(scale);
  else node.scale.set(scale[0], scale[1], scale[2]);
}

/** Three.js's unit shapes: see core/shapes.js. Actors use them too. */
export const UNIT_SHAPES = {
  box: () => new BoxGeometry(1, 1, 1),
  cylinder: () => new CylinderGeometry(0.5, 0.5, 1, 32),
  sphere: () => new SphereGeometry(0.5, 32, 16),
  plane: () => new PlaneGeometry(1, 1),
};

/** Makes shape meshes for one scene, sharing one geometry per shape and one material per color. */
function shapeMaker(library) {
  const geometries = new Map();
  const materials = new Map();
  return {
    /** @param {{ shape: 'box' | 'cylinder' | 'sphere' | 'plane', size: [number, number, number], color?: string, material?: import('../core/materials.js').MaterialSpec }} item */
    make({ shape, size, color = DEFAULTS.shapeColor, material }) {
      if (!geometries.has(shape)) geometries.set(shape, UNIT_SHAPES[shape]());
      const key = `${color} ${shape === 'plane'}`;
      if (!material && !materials.has(key)) {
        materials.set(key, new MeshStandardMaterial({ color: new Color(color), roughness: 0.8, metalness: 0, side: shape === 'plane' ? DoubleSide : FrontSide }));
      }
      const look = material ? library.get(material, { plane: shape === 'plane' }) : materials.get(key);
      const mesh = new Mesh(geometries.get(shape), look);
      const { scale, rotation } = shapePose(shape, size);
      mesh.scale.set(scale[0], scale[1], scale[2]);
      mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
      return mesh;
    },
    dispose() {
      for (const geometry of geometries.values()) geometry.dispose();
      for (const material of materials.values()) material.dispose();
    },
  };
}

/** A furniture item or an object's look: a copy of its model, or its shape. */
const lookOf = (item, models, shapes) => (item.model ? cloneModel(models.get(item.model)) : shapes.make(item));

function plainRoom({ size, wallColor = DEFAULTS.wallColor, floorColor = DEFAULTS.floorColor, materials, furniture = [] }, models, shapes, library) {
  const [width, height, depth] = size;
  const colors = { walls: new Color(wallColor), ceiling: new Color(wallColor).multiplyScalar(0.8), floor: new Color(floorColor) };
  const roughness = { walls: 0.95, ceiling: 0.95, floor: 0.85 };
  const plain = new Map();
  /** A surface's material: its own from scene.js, with a texture tiled by the surface's size, or the plain color. */
  const surface = (kind, w, h) => {
    if (materials?.[kind]) return library.get(materials[kind], { size: [w, h], fallbackColor: `#${colors[kind].getHexString()}` });
    if (!plain.has(kind)) plain.set(kind, new MeshStandardMaterial({ color: colors[kind], roughness: roughness[kind], metalness: 0 }));
    return plain.get(kind);
  };
  const room = new Group();
  room.name = 'room';
  const face = (w, h, kind, place) => {
    const mesh = new Mesh(new PlaneGeometry(w, h), surface(kind, w, h));
    place(mesh);
    room.add(mesh);
  };
  face(width, depth, 'floor', (mesh) => mesh.rotation.set(-Math.PI / 2, 0, 0));
  face(width, depth, 'ceiling', (mesh) => {
    mesh.rotation.set(Math.PI / 2, 0, 0);
    mesh.position.y = height;
  });
  face(width, height, 'walls', (mesh) => mesh.position.set(0, height / 2, -depth / 2));
  face(width, height, 'walls', (mesh) => {
    mesh.rotation.y = Math.PI;
    mesh.position.set(0, height / 2, depth / 2);
  });
  face(depth, height, 'walls', (mesh) => {
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(-width / 2, height / 2, 0);
  });
  face(depth, height, 'walls', (mesh) => {
    mesh.rotation.y = -Math.PI / 2;
    mesh.position.set(width / 2, height / 2, 0);
  });
  furniture.forEach((item, k) => {
    const piece = new Group();
    piece.name = `furniture ${k}`;
    place(piece, item);
    piece.add(lookOf(item, models, shapes));
    room.add(piece);
  });
  return room;
}

function addLights({ lighting, atmosphere, lights: placed }, root) {
  const ambient = lighting?.ambient ?? DEFAULTS.ambient;
  // A scene with its own lights doesn't get the default light on top of them.
  const lights = lighting ? lighting.lights ?? [] : placed ? [] : DEFAULT_LIGHTS;
  if (atmosphere?.ambient) {
    root.add(new AmbientLight(new Color(atmosphere.ambient.color ?? DEFAULTS.lightColor), (atmosphere.ambient.intensity ?? 1) * AMBIENT_INTENSITY));
  } else if (ambient > 0) {
    root.add(new HemisphereLight(0xffffff, 0x8a8076, ambient * AMBIENT_INTENSITY));
  }
  for (const light of lights) {
    const color = new Color(light.color ?? DEFAULTS.lightColor);
    const intensity = light.intensity ?? DEFAULTS.lightIntensity;
    const made = light.type === 'point'
      ? new PointLight(color, intensity * POINT_INTENSITY, 0, 2)
      : new DirectionalLight(color, intensity * DIRECTIONAL_INTENSITY);
    made.position.set(light.position[0], light.position[1], light.position[2]);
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

/** Loads each model file once. Fails with the first file that didn't load, naming everything that uses it. */
async function loadModels(entry) {
  const users = new Map();
  const use = (path, what) => users.set(path, [...(users.get(path) ?? []), what]);
  if ('model' in entry.room && entry.room.model) use(entry.room.model, 'the room');
  ('furniture' in entry.room ? entry.room.furniture ?? [] : []).forEach((item, k) => {
    if (item.model) use(item.model, `room.furniture[${k}]`);
  });
  for (const object of entry.objects ?? []) if (object.model) use(object.model, `object "${object.id}"`);
  const loader = new GLTFLoader();
  const paths = [...users.keys()];
  const results = await Promise.allSettled(paths.map((path) => loader.loadAsync(assetUrl(path))));
  const models = new Map();
  results.forEach((result, k) => {
    if (result.status === 'fulfilled') models.set(paths[k], result.value.scene);
  });
  const failed = results.findIndex((result) => result.status === 'rejected');
  if (failed !== -1) {
    for (const model of models.values()) disposeTree(model);
    throw loadError(paths[failed], words(users.get(paths[failed])), entry.id, /** @type {PromiseRejectedResult} */ (results[failed]).reason);
  }
  return models;
}

/**
 * Builds a scene completely, so a failed load never leaves half a scene.
 * @param {import('../core/scene-format.js').SceneEntry} entry  A valid scene.
 * @param {import('./scene-effects.js').Quality} [quality]  What to leave turned down, on a slow device.
 * @returns {Promise<BuiltScene>}
 */
export async function buildScene(entry, quality = FULL_QUALITY) {
  const library = createMaterialLibrary();
  const [models, background, textures] = await Promise.all([
    loadModels(entry),
    loadBackground(entry).catch((error) => ({ error })),
    library.load(entry, assetUrl, loadError).then(() => null, (error) => ({ error })),
  ]);
  const failure = textures ?? ('error' in background ? background : null);
  if (failure) {
    for (const model of models.values()) disposeTree(model);
    library.dispose();
    throw failure.error;
  }

  const root = new Group();
  root.name = `scene ${entry.id}`;
  const shapes = shapeMaker(library);
  if ('model' in entry.room && entry.room.model) {
    const room = new Group();
    room.name = 'room';
    place(room, entry.room);
    room.add(cloneModel(models.get(entry.room.model)));
    root.add(room);
  } else {
    root.add(plainRoom(entry.room, models, shapes, library));
  }
  addLights(entry, root);

  const markerGeometry = new SphereGeometry(MARKER_RADIUS, 16, 12);
  const markerMaterial = new MeshBasicMaterial({ color: MARKER_COLOR, transparent: true, opacity: 0.9 });
  /** @type {Map<string, BuiltObject>} */
  const objects = new Map();
  for (const def of entry.objects ?? []) {
    const holder = new Group();
    holder.name = def.id;
    place(holder, def);
    holder.visible = def.hidden !== true;
    const opener = new Group();
    const turner = new Group();
    holder.add(opener);
    opener.add(turner);
    let marker = null;
    if (def.model || def.shape) {
      turner.add(lookOf(def, models, shapes));
    } else {
      const box = new Mesh(new BoxGeometry(def.size[0], def.size[1], def.size[2]));
      box.visible = false;
      turner.add(box);
      marker = new Mesh(markerGeometry, markerMaterial);
      marker.name = `${def.id} marker`;
      holder.add(marker);
    }
    root.add(holder);
    objects.set(def.id, { def, holder, opener, turner, marker });
  }

  const effects = createSceneEffects(entry, root, objects, quality);

  return {
    entry,
    root,
    objects,
    background,
    effects,
    area: walkingArea(entry.room),
    dispose() {
      effects.dispose();
      disposeTree(root);
      for (const object of objects.values()) disposeTree(object.holder);
      for (const model of models.values()) disposeTree(model);
      shapes.dispose();
      library.dispose();
      markerGeometry.dispose();
      markerMaterial.dispose();
      if ('isTexture' in background) background.dispose();
    },
  };
}
