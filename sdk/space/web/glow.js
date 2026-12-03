// Glow: a soft additive halo on an object or a piece of furniture, such as a
// candle flame. The halo is a sprite in the scene root, not in the object, so
// it never counts in the object's targeting box. Browser code.

import { AdditiveBlending, Box3, CanvasTexture, Color, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three';

/** The halo's size in metres when scene.js gives none. */
const DEFAULT_SIZE = 0.4;

/** A white disc that fades out toward its edge. */
export function softDot(size = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.35, 'rgba(255, 255, 255, 0.45)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * Adds the halos of a scene to its root.
 * @param {import('../core/scene-format.js').SceneEntry} entry
 * @param {import('three').Group} root
 * @param {Map<string, import('./build.js').BuiltObject>} objects
 */
export function createGlows(entry, root, objects) {
  const texture = softDot();
  /** @type {{ sprite: Sprite, holder: import('three').Object3D | null, offset: Vector3 }[]} */
  const glows = [];
  const box = new Box3();
  const center = new Vector3();

  const add = (glow, holder, offset) => {
    const material = new SpriteMaterial({ map: texture, color: new Color(glow.color), blending: AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    const sprite = new Sprite(material);
    const size = glow.size ?? DEFAULT_SIZE;
    sprite.scale.set(size, size, 1);
    sprite.name = 'glow';
    // A sprite is never targeted, but keep it out of raycasts anyway.
    sprite.raycast = () => {};
    root.add(sprite);
    glows.push({ sprite, holder, offset });
  };

  for (const object of objects.values()) {
    if (!object.def.glow) continue;
    object.holder.updateMatrixWorld(true);
    box.setFromObject(object.holder);
    const offset = box.isEmpty() ? new Vector3() : object.holder.worldToLocal(box.getCenter(center));
    add(object.def.glow, object.holder, offset.clone());
  }
  const furniture = 'furniture' in entry.room ? entry.room.furniture ?? [] : [];
  furniture.forEach((item, k) => {
    if (!item.glow) return;
    const piece = root.getObjectByName('furniture ' + k);
    if (!piece) return;
    piece.updateMatrixWorld(true);
    box.setFromObject(piece);
    add(item.glow, null, box.isEmpty() ? new Vector3(...item.position) : box.getCenter(new Vector3()));
  });
  // A furniture halo never moves, so place it once.
  for (const glow of glows) if (!glow.holder) glow.sprite.position.copy(glow.offset);

  return {
    /** Moves each halo to its object, and hides it while the object is hidden or held. */
    update() {
      for (const { sprite, holder, offset } of glows) {
        if (!holder) continue;
        sprite.visible = holder.visible && holder.parent === root;
        if (sprite.visible) {
          holder.updateWorldMatrix(true, false);
          sprite.position.copy(offset).applyMatrix4(holder.matrixWorld);
        }
      }
    },
    dispose() {
      for (const { sprite } of glows) {
        root.remove(sprite);
        sprite.material.dispose();
      }
      texture.dispose();
    },
  };
}
