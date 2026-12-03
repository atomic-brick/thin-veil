// The material library: turns a material from scene.js into a Three.js
// material. Preset textures are drawn once for the whole page and shared by
// every surface and scene. Browser code.

import { CanvasTexture, Color, DoubleSide, FrontSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader } from 'three';
import { isPreset, isTextTexture, materialImages, resolveMaterial, textTextureKey } from '../core/materials.js';
import { paintPreset, paintText } from './texture-paint.js';

/** Each preset's canvas, drawn the first time it's needed. Shared by every scene. */
const canvases = new Map();

function presetCanvas(name) {
  if (!canvases.has(name)) canvases.set(name, paintPreset(name));
  return canvases.get(name);
}

/** Each text texture's canvas, drawn the first time it's needed, by what identifies it. Shared by every scene. */
const textCanvases = new Map();

function textCanvas(spec) {
  const key = textTextureKey(spec);
  if (!textCanvases.has(key)) textCanvases.set(key, paintText(spec));
  return textCanvases.get(key);
}

/** What identifies a texture: a preset's name, an image's path, or a text texture's key. */
const keyOf = (texture) => (isTextTexture(texture) ? `text ${textTextureKey(texture)}` : texture);

/**
 * Creates the materials of one scene. Call load() first when the scene uses
 * image textures, then get() for each surface, then dispose() with the scene.
 */
export function createMaterialLibrary() {
  /** Image textures loaded from the app's assets/, by path. */
  const images = new Map();
  /** One texture per preset or image, as loaded or drawn. */
  const bases = new Map();
  /** One texture per texture and repeat, sharing the base's picture. */
  const tiled = new Map();
  const materials = new Map();

  /** The texture as loaded or drawn: `texture` is a preset's name, an image's path, or a text texture. */
  function baseFor(texture) {
    const key = keyOf(texture);
    if (!bases.has(key)) {
      if (isTextTexture(texture)) bases.set(key, new CanvasTexture(textCanvas(texture)));
      else if (isPreset(texture)) bases.set(key, new CanvasTexture(presetCanvas(texture)));
      else if (images.has(texture)) bases.set(key, images.get(texture));
      else throw new Error(`The texture "${texture}" wasn't loaded. Call load(entry) before get().`);
    }
    return bases.get(key);
  }

  function textureFor(name, repeat) {
    const key = `${keyOf(name)} ${repeat[0]} ${repeat[1]}`;
    if (!tiled.has(key)) {
      const texture = baseFor(name).clone();
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.repeat.set(repeat[0], repeat[1]);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      tiled.set(key, texture);
    }
    return tiled.get(key);
  }

  return {
    /**
     * Loads the image textures a scene uses. Fails with an error that names the file, what uses it and the scene.
     * @param {import('../core/scene-format.js').SceneEntry} entry
     * @param {(path: string) => string} assetUrl
     * @param {(path: string, what: string, sceneId: string, error: unknown) => Error} loadError
     */
    async load(entry, assetUrl, loadError) {
      const users = materialImages(entry);
      const loader = new TextureLoader();
      const paths = [...users.keys()];
      const results = await Promise.allSettled(paths.map((path) => loader.loadAsync(assetUrl(path))));
      results.forEach((result, k) => {
        if (result.status === 'fulfilled') images.set(paths[k], result.value);
      });
      const failed = results.findIndex((result) => result.status === 'rejected');
      if (failed !== -1) {
        this.dispose();
        throw loadError(paths[failed], users.get(paths[failed]).join(' and '), entry.id, /** @type {PromiseRejectedResult} */ (results[failed]).reason);
      }
    },

    /**
     * A material for a surface. The same look gives the same material.
     * @param {import('../core/materials.js').MaterialSpec | undefined} spec
     * @param {object} [surface]
     * @param {[number, number]} [surface.size]  The surface's width and height in metres, for the default repeat.
     * @param {string} [surface.fallbackColor]  The color when the material has none and no texture.
     * @param {boolean} [surface.plane]  True for a plane, which shows from both sides.
     * @returns {MeshStandardMaterial}
     */
    get(spec, { size, fallbackColor, plane = false } = {}) {
      const look = resolveMaterial(spec, { size, fallbackColor });
      const key = JSON.stringify([look, plane]);
      if (!materials.has(key)) {
        const material = new MeshStandardMaterial({
          color: new Color(look.color),
          roughness: look.roughness,
          metalness: look.metalness,
          side: plane ? DoubleSide : FrontSide,
        });
        if (look.texture) material.map = textureFor(look.texture, look.repeat);
        if (look.emissive) {
          material.emissive = new Color(look.emissive);
          material.emissiveIntensity = look.emissiveIntensity;
        }
        if (look.opacity < 1) {
          material.transparent = true;
          material.opacity = look.opacity;
        }
        materials.set(key, material);
      }
      return materials.get(key);
    },

    /** Frees the scene's materials and textures. The shared canvases stay for the next scene. */
    dispose() {
      for (const material of materials.values()) material.dispose();
      for (const texture of [...tiled.values(), ...bases.values(), ...images.values()]) texture.dispose();
      materials.clear();
      tiled.clear();
      bases.clear();
      images.clear();
    },
  };
}
