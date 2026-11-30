// A stand-in for the space's addActor(look), for the watcher demo. It draws a
// small dark room and the actors with Three.js, following the contract in
// .kiro/specs/watcher/integration-notes.md, so the space can take it over.
// Every setPose is logged, so the demo's checks can see what was drawn.

import {
  BoxGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, FrontSide, Group, HemisphereLight, Mesh,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Scene, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { shapePose } from '../../../sdk/space/core/shapes.js';

const UNIT = {
  box: () => new BoxGeometry(1, 1, 1),
  cylinder: () => new CylinderGeometry(0.5, 0.5, 1, 32),
  sphere: () => new SphereGeometry(0.5, 32, 16),
  plane: () => new PlaneGeometry(1, 1),
};
const radians = (degrees) => (degrees * Math.PI) / 180;

/**
 * @param {HTMLElement} container
 * @param {() => { x: number, z: number }} eye  The player's position; the camera is there, 1.5 m up.
 */
export function createActorHost(container, eye) {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  Object.assign(renderer.domElement.style, { display: 'block', width: '100%', height: '100%' });
  container.append(renderer.domElement);
  const scene = new Scene();
  scene.background = new Color('#141218');
  const camera = new PerspectiveCamera(70, 1, 0.05, 50);

  const room = new MeshStandardMaterial({ color: '#4a4440', roughness: 0.95, side: DoubleSide });
  const floor = new Mesh(new PlaneGeometry(6, 6), new MeshStandardMaterial({ color: '#2e2622', roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  const back = new Mesh(new PlaneGeometry(6, 2.8), room);
  back.position.set(0, 1.4, -3);
  const side = new Mesh(new PlaneGeometry(6, 2.8), room);
  side.rotation.y = Math.PI / 2;
  side.position.set(-3, 1.4, 0);
  scene.add(floor, back, side, new HemisphereLight(0xdfe6ff, 0x3a3230, 1.1));
  const key = new DirectionalLight(0xffffff, 1.2);
  key.position.set(-1, 3, 2);
  const lamp = new PointLight(0xbfd0ff, 6, 0, 2);
  lamp.position.set(1, 2.4, -1.5);
  scene.add(key, lamp);

  const actors = new Set();
  /** Every pose any actor was given, with the time. */
  const poses = [];
  let lookAt = new Vector3(0, 1.2, -2);

  function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();
  renderer.setAnimationLoop(() => {
    const { x, z } = eye();
    camera.position.set(x, 1.5, z);
    camera.lookAt(lookAt);
    renderer.render(scene, camera);
  });

  return {
    poses,
    actorCount: () => actors.size,
    /** Points the camera at a point, such as the watcher. */
    look(point) {
      lookAt = new Vector3(point[0], point[1], point[2]);
    },

    /**
     * The contract: puts a figure in the scene, made of built-in shapes or a .glb model.
     * @param {{ parts?: { shape: string, size: number[], color?: string, position: number[], rotation?: number[] }[], model?: string }} look
     */
    async addActor(look) {
      const figure = new Group();
      const materials = [];
      const geometries = [];
      if (look.model) {
        const gltf = await new GLTFLoader().loadAsync(new URL(look.model, document.baseURI).href);
        const copy = clone(gltf.scene);
        copy.traverse((node) => {
          if (!node.isMesh) return;
          node.material = node.material.clone();
          node.material.transparent = true;
          materials.push(node.material);
        });
        figure.add(copy);
      } else {
        for (const part of look.parts) {
          const material = new MeshStandardMaterial({ color: new Color(part.color ?? '#9a958c'), roughness: 0.85, transparent: true, side: part.shape === 'plane' ? DoubleSide : FrontSide });
          const geometry = UNIT[part.shape]();
          const mesh = new Mesh(geometry, material);
          const { scale, rotation } = shapePose(/** @type {any} */ (part.shape), /** @type {any} */ (part.size));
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
      scene.add(figure);
      actors.add(figure);
      return {
        setPose({ position, yaw, opacity }) {
          figure.position.set(position[0], position[1], position[2]);
          figure.rotation.set(0, yaw, 0);
          figure.visible = opacity > 0.001;
          for (const material of materials) {
            material.opacity = opacity;
            material.depthWrite = opacity >= 0.999;
          }
          // The animation frame's own time, which the addon steps by, rather than the moment of the call.
          const time = document.timeline?.currentTime;
          poses.push({ time: typeof time === 'number' ? time : performance.now(), position: [...position], yaw, opacity });
        },
        remove() {
          scene.remove(figure);
          actors.delete(figure);
          for (const geometry of geometries) geometry.dispose();
          for (const material of materials) material.dispose();
        },
      };
    },
  };
}
