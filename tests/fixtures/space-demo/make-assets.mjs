// Makes the demo's test assets: low-poly .glb models built from boxes, and
// a silent .mp3. The output is the same on every run, and space-demo.test.mjs
// checks that the committed files match it.
//
//   node tests/fixtures/space-demo/make-assets.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

/**
 * @typedef {object} BoxPart
 * @property {[number, number, number]} center
 * @property {[number, number, number]} size
 * @property {[number, number, number]} color  Linear RGB, 0 to 1.
 * @property {[number, number, number]} [emissive]
 */

/** The 24 vertices, normals and 36 indices of a box, wound counter-clockwise seen from outside. */
function boxGeometry({ center, size }) {
  const positions = [];
  const normals = [];
  const indices = [];
  for (let axis = 0; axis < 3; axis++) {
    for (const sign of [1, -1]) {
      const u = (axis + 1) % 3;
      const v = (axis + 2) % 3;
      const base = positions.length / 3;
      const corners = sign > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[-1, -1], [-1, 1], [1, 1], [1, -1]];
      for (const [cu, cv] of corners) {
        const point = [0, 0, 0];
        point[axis] = center[axis] + (sign * size[axis]) / 2;
        point[u] = center[u] + (cu * size[u]) / 2;
        point[v] = center[v] + (cv * size[v]) / 2;
        positions.push(...point);
        const normal = [0, 0, 0];
        normal[axis] = sign;
        normals.push(...normal);
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  return { positions, normals, indices };
}

const pad4 = (length) => (4 - (length % 4)) % 4;

/**
 * A .glb file with one node, whose mesh has one primitive and one material per part.
 * @param {string} name
 * @param {BoxPart[]} parts
 * @returns {Buffer}
 */
export function boxesGlb(name, parts) {
  const geometries = parts.map(boxGeometry);
  const vertexCount = geometries.reduce((sum, g) => sum + g.positions.length / 3, 0);
  const indexCount = geometries.reduce((sum, g) => sum + g.indices.length, 0);
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const indices = new Uint16Array(indexCount);
  const accessors = [];
  const primitives = [];
  let vertexOffset = 0;
  let indexOffset = 0;
  geometries.forEach((geometry, k) => {
    positions.set(geometry.positions, vertexOffset * 3);
    normals.set(geometry.normals, vertexOffset * 3);
    indices.set(geometry.indices, indexOffset);
    const count = geometry.positions.length / 3;
    const min = [0, 1, 2].map((axis) => Math.min(...geometry.positions.filter((_, i) => i % 3 === axis)));
    const max = [0, 1, 2].map((axis) => Math.max(...geometry.positions.filter((_, i) => i % 3 === axis)));
    const first = accessors.length;
    accessors.push(
      { bufferView: 0, byteOffset: vertexOffset * 12, componentType: 5126, count, type: 'VEC3', min: min.map(Math.fround), max: max.map(Math.fround) },
      { bufferView: 1, byteOffset: vertexOffset * 12, componentType: 5126, count, type: 'VEC3' },
      { bufferView: 2, byteOffset: indexOffset * 2, componentType: 5123, count: geometry.indices.length, type: 'SCALAR' },
    );
    primitives.push({ attributes: { POSITION: first, NORMAL: first + 1 }, indices: first + 2, material: k });
    vertexOffset += count;
    indexOffset += geometry.indices.length;
  });
  const materials = parts.map((part) => ({
    pbrMetallicRoughness: { baseColorFactor: [...part.color, 1], metallicFactor: 0, roughnessFactor: 0.75 },
    ...(part.emissive ? { emissiveFactor: part.emissive } : {}),
  }));
  const bin = Buffer.concat([Buffer.from(positions.buffer), Buffer.from(normals.buffer), Buffer.from(indices.buffer)]);
  const binPadded = Buffer.concat([bin, Buffer.alloc(pad4(bin.length))]);
  const json = {
    asset: { version: '2.0', generator: 'ThinVeil space demo make-assets.mjs' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives }],
    materials,
    buffers: [{ byteLength: binPadded.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positions.byteLength, target: 34962 },
      { buffer: 0, byteOffset: positions.byteLength, byteLength: normals.byteLength, target: 34962 },
      { buffer: 0, byteOffset: positions.byteLength + normals.byteLength, byteLength: indices.byteLength, target: 34963 },
    ],
    accessors,
  };
  const jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPadded = Buffer.concat([jsonBytes, Buffer.alloc(pad4(jsonBytes.length), 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonPadded.length + 8 + binPadded.length, 8);
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(data.length, 0);
    head.writeUInt32LE(type, 4);
    return Buffer.concat([head, data]);
  };
  return Buffer.concat([header, chunk(0x4e4f534a, jsonPadded), chunk(0x004e4942, binPadded)]);
}

/**
 * About a second of silent MPEG-1 Layer III audio: 39 mono frames at 128 kbps
 * and 44.1 kHz, each with zeroed side information, which decoders play as silence.
 * @returns {Buffer}
 */
export function silentMp3() {
  const frame = Buffer.alloc(417);
  frame.set([0xff, 0xfb, 0x90, 0xc0], 0);
  return Buffer.concat(Array.from({ length: 39 }, () => frame));
}

const brown = [0.35, 0.2, 0.1];
const gold = [0.85, 0.62, 0.15];
const dark = [0.08, 0.08, 0.09];

/** Every demo asset, by file name. */
export function makeAssets() {
  return {
    'key.glb': boxesGlb('key', [
      { center: [0, 0, 0], size: [0.1, 0.02, 0.012], color: gold },
      { center: [-0.065, 0, 0], size: [0.035, 0.035, 0.012], color: gold },
      { center: [0.04, -0.015, 0], size: [0.012, 0.02, 0.012], color: gold },
    ]),
    'chest.glb': boxesGlb('chest', [
      { center: [0, 0.18, 0], size: [0.6, 0.36, 0.38], color: brown },
      { center: [0, 0.38, 0], size: [0.62, 0.06, 0.4], color: [0.28, 0.15, 0.08] },
      { center: [0, 0.3, 0.2], size: [0.08, 0.1, 0.02], color: gold },
    ]),
    'cabinet.glb': boxesGlb('cabinet', [
      { center: [0, 0.45, 0], size: [0.6, 0.9, 0.45], color: [0.42, 0.3, 0.2] },
    ]),
    'drawer.glb': boxesGlb('drawer', [
      { center: [0, 0, 0], size: [0.52, 0.2, 0.06], color: [0.5, 0.36, 0.24] },
      { center: [0, 0, 0.04], size: [0.12, 0.03, 0.03], color: gold },
    ]),
    'dial.glb': boxesGlb('dial', [
      { center: [0, 0, 0], size: [0.24, 0.24, 0.03], color: [0.7, 0.7, 0.72] },
      { center: [0, 0.055, 0.025], size: [0.025, 0.1, 0.02], color: [0.75, 0.1, 0.08] },
      { center: [0, 0, 0.025], size: [0.04, 0.04, 0.025], color: dark },
    ]),
    'door.glb': boxesGlb('door', [
      { center: [0.45, 1, 0], size: [0.9, 2, 0.05], color: [0.3, 0.18, 0.1] },
      { center: [0.8, 1, 0.04], size: [0.05, 0.05, 0.04], color: gold },
    ]),
    'extinguisher.glb': boxesGlb('extinguisher', [
      { center: [0, 0.22, 0], size: [0.14, 0.44, 0.14], color: [0.75, 0.05, 0.04] },
      { center: [0, 0.47, 0], size: [0.06, 0.06, 0.06], color: dark },
      { center: [0.06, 0.48, 0], size: [0.1, 0.02, 0.03], color: dark },
    ]),
    'fire.glb': boxesGlb('fire', [
      { center: [0, 0.15, 0], size: [0.45, 0.3, 0.45], color: [1, 0.35, 0.02], emissive: [1, 0.3, 0] },
      { center: [0, 0.4, 0], size: [0.28, 0.25, 0.28], color: [1, 0.7, 0.1], emissive: [1, 0.6, 0.05] },
    ]),
    'room-scan.glb': boxesGlb('room-scan', [
      { center: [0, -0.05, 0], size: [3.4, 0.1, 2.8], color: [0.45, 0.42, 0.38] },
      { center: [0, 1.2, -1.45], size: [3.4, 2.4, 0.1], color: [0.62, 0.6, 0.55] },
      { center: [0, 1.2, 1.45], size: [3.4, 2.4, 0.1], color: [0.62, 0.6, 0.55] },
      { center: [-1.75, 1.2, 0], size: [0.1, 2.4, 3], color: [0.58, 0.56, 0.52] },
      { center: [1.75, 1.2, 0], size: [0.1, 2.4, 3], color: [0.58, 0.56, 0.52] },
      { center: [1.1, 0.38, -1], size: [0.9, 0.76, 0.6], color: [0.3, 0.33, 0.45] },
      { center: [-1.2, 0.22, 0.6], size: [0.6, 0.44, 1.4], color: [0.36, 0.22, 0.16] },
    ]),
    'silent.mp3': silentMp3(),
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const folder = fileURLToPath(new URL('./assets/', import.meta.url));
  mkdirSync(folder, { recursive: true });
  for (const [name, bytes] of Object.entries(makeAssets())) {
    writeFileSync(`${folder}${name}`, bytes);
    console.log(`${name}: ${bytes.length} bytes`);
  }
}
