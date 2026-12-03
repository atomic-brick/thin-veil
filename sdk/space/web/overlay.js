// What's drawn on top of the scene: the center reticle, the target's outline
// and the held object's view. The reticle and the held object are in their
// own scene, rendered after the depth buffer is cleared, so they never
// disappear into a wall. Browser code.

import {
  Box3, Box3Helper, CircleGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial,
  PerspectiveCamera, RingGeometry, Scene, Vector3,
} from 'three';
import { HELD_CORNER, heldOffset } from '../core/held.js';

const RETICLE_DISTANCE = 0.5;
const WHITE = 0xffffff;
const AMBER = 0xffb000;
const HELD_DISTANCE = 0.4;
const HELD_SIZE = 0.12;

const flat = (color, opacity = 1) => new MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });

/**
 * @param {Scene} world  The scene the outline goes in.
 */
export function createOverlay(world) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(70, 1, 0.01, 10);
  scene.add(new HemisphereLight(0xffffff, 0x666666, 2.2));
  const key = new DirectionalLight(0xffffff, 1.6);
  key.position.set(1, 2, 2);
  scene.add(key);

  // The reticle: a white ring when nothing is targeted; an amber dot in a larger amber ring on a target.
  const reticle = new Group();
  reticle.position.set(0, 0, -RETICLE_DISTANCE);
  const parts = {
    shadow: new Mesh(new RingGeometry(0.0046, 0.0097, 48), flat(0x000000, 0.45)),
    ring: new Mesh(new RingGeometry(0.0058, 0.0085, 48), flat(WHITE, 0.95)),
    halo: new Mesh(new RingGeometry(0.0108, 0.0142, 48), flat(0x000000, 0.45)),
    outer: new Mesh(new RingGeometry(0.0115, 0.0135, 48), flat(AMBER)),
    dot: new Mesh(new CircleGeometry(0.0042, 32), flat(AMBER)),
  };
  for (const part of Object.values(parts)) {
    part.renderOrder = 10;
    reticle.add(part);
  }
  scene.add(reticle);

  // The target's outline, in the world, drawn over everything.
  const outlineBox = new Box3();
  const outline = new Box3Helper(outlineBox, AMBER);
  outline.material.depthTest = false;
  outline.material.transparent = true;
  outline.renderOrder = 10;
  outline.visible = false;
  world.add(outline);

  // The held object, at the lower right of the view, or at the hand point.
  const heldAnchor = new Group();
  heldAnchor.rotation.set(0.35, -0.6, 0);
  scene.add(heldAnchor);
  let heldSize = HELD_SIZE;
  let heldAt = HELD_CORNER;
  /** @type {{ holder: import('three').Object3D, parent: import('three').Object3D, position: Vector3, quaternion: import('three').Quaternion, scale: Vector3 } | null} */
  let held = null;

  /** Puts the anchor at the held point, and returns half the view's size at the held distance. */
  function placeAnchor() {
    const halfHeight = HELD_DISTANCE * Math.tan((camera.fov * Math.PI) / 360);
    const halfWidth = halfHeight * camera.aspect;
    const offset = heldOffset(heldAt, halfWidth, halfHeight);
    heldAnchor.position.set(offset.x, offset.y, -HELD_DISTANCE);
    return { halfWidth, halfHeight };
  }

  function placeHeld() {
    const { halfWidth, halfHeight } = placeAnchor();
    heldSize = Math.min(HELD_SIZE, Math.min(halfWidth, halfHeight) * 0.7);
    if (held) fit(held.holder);
  }

  function fit(holder) {
    holder.position.set(0, 0, 0);
    holder.quaternion.identity();
    holder.scale.setScalar(1);
    heldAnchor.remove(holder);
    holder.updateMatrixWorld(true);
    const box = new Box3().setFromObject(holder);
    const size = box.getSize(new Vector3());
    const scale = heldSize / Math.max(size.x, size.y, size.z, 1e-3);
    holder.scale.setScalar(scale);
    holder.position.copy(box.getCenter(new Vector3()).multiplyScalar(-scale));
    heldAnchor.add(holder);
  }

  return {
    scene,
    camera,

    /** Matches the main camera's view. */
    setView(fov, aspect) {
      camera.fov = fov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      placeHeld();
    },

    /**
     * @param {{ visible: boolean, active: boolean }} state  visible is false while the hand point is used.
     */
    setReticle({ visible, active }) {
      reticle.visible = visible;
      parts.ring.visible = !active;
      parts.shadow.visible = !active;
      parts.halo.visible = active;
      parts.outer.visible = active;
      parts.dot.visible = active;
    },

    /**
     * @param {{ min: number[], max: number[] } | null} box  The target's box, or null for no outline.
     */
    setOutline(box) {
      outline.visible = box !== null;
      if (box) {
        outlineBox.min.fromArray(box.min);
        outlineBox.max.fromArray(box.max);
      }
    },

    /**
     * Moves the held object on the screen.
     * @param {{ x: number, y: number }} point  0..1 across and down. The lower right is the default.
     */
    setHeldPoint(point) {
      heldAt = point;
      placeAnchor();
    },

    /** Shows an object in the player's hand, remembering where it was. */
    hold(holder) {
      if (held) this.release();
      held = { holder, parent: holder.parent, position: holder.position.clone(), quaternion: holder.quaternion.clone(), scale: holder.scale.clone() };
      fit(holder);
    },

    /** Puts the held object back where it was. */
    release() {
      if (!held) return;
      const { holder, parent, position, quaternion, scale } = held;
      held = null;
      parent?.add(holder);
      holder.position.copy(position);
      holder.quaternion.copy(quaternion);
      holder.scale.copy(scale);
    },

    /** Frees the overlay's GPU memory. It can still be drawn again after a restart. */
    dispose() {
      this.release();
      outline.visible = false;
      outline.geometry.dispose();
      outline.material.dispose();
      for (const part of Object.values(parts)) {
        part.geometry.dispose();
        part.material.dispose();
      }
    },
  };
}
