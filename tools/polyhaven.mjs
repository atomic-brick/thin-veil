// Downloads a CC0 asset from Poly Haven (polyhaven.com) for an app's assets/ folder.
// Node 22 or later, no dependencies.
//
//   node tools/polyhaven.mjs <asset-id> <out-folder>             a model, as one .glb
//   node tools/polyhaven.mjs <asset-id> <out-folder> --texture   a texture, as one .jpg
//
// A model: it reads the asset's file list, downloads the 1k glTF and every file it
// includes (the .bin and the .jpg images), and packs them into ONE binary .glb, the
// way the SDK loads models. A texture: it downloads only the 1k Diffuse .jpg.
// The file is named after the id in lowercase, such as rockingchair_01.glb, because
// scene.js only accepts lowercase asset paths. It prints the file size and a credit line.
// Poly Haven's assets are CC0: free to use, with no credit needed, but we credit them.

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'https://api.polyhaven.com';
const SITE = 'https://polyhaven.com/a';

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

const pad4 = (length) => (4 - (length % 4)) % 4;

/** The part of a file name from its last dot, in lowercase. */
const extensionOf = (name) => {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot).toLowerCase();
};

/** The MIME type of an image uri: from a data: URI's own header, or from a file name's extension. */
function mimeOf(uri) {
  if (uri.startsWith('data:')) {
    const type = uri.slice(5, uri.search(/[;,]/));
    return Object.values(MIME).includes(type) ? type : undefined;
  }
  return MIME[extensionOf(uri)];
}

/**
 * Turns a glTF's `uri` into its bytes: a file we downloaded, or a data: URI.
 * @param {string} uri
 * @param {Map<string, Buffer> | Record<string, Buffer>} files  The downloaded files, by the uri the glTF uses.
 * @param {string} what  Where the uri is, for the error message, such as 'buffers[0]'.
 * @returns {Buffer}
 */
function bytesOf(uri, files, what) {
  if (uri.startsWith('data:')) {
    const comma = uri.indexOf(',');
    const head = uri.slice(0, comma);
    const body = uri.slice(comma + 1);
    return head.endsWith(';base64') ? Buffer.from(body, 'base64') : Buffer.from(decodeURIComponent(body), 'latin1');
  }
  const name = decodeURIComponent(uri);
  const found = files instanceof Map ? files.get(name) : files[name];
  if (!found) {
    throw new Error(`The glTF's ${what} uses "${uri}", but that file wasn't downloaded. Check that the asset's "include" list has it.`);
  }
  return found;
}

/**
 * Packs a glTF and its files into one binary .glb. Every buffer goes into the single BIN chunk, and
 * every image goes in as a bufferView of it, so the `uri` fields go away. Each piece starts on a
 * 4-byte boundary, the JSON is padded with spaces and the BIN chunk with zeros. The input isn't changed.
 * @param {object} gltf  The parsed .gltf.
 * @param {Map<string, Buffer> | Record<string, Buffer>} files  What the glTF's uris point to, by uri.
 * @returns {Buffer}
 */
export function packGlb(gltf, files) {
  if (gltf === null || typeof gltf !== 'object' || Array.isArray(gltf)) {
    throw new TypeError('packGlb(gltf, files): gltf must be the parsed .gltf object.');
  }
  const json = structuredClone(gltf);
  const pieces = [];
  let length = 0;
  const append = (data) => {
    const start = length;
    pieces.push(data, Buffer.alloc(pad4(data.length)));
    length += data.length + pad4(data.length);
    return start;
  };

  // The buffers first. A bufferView that pointed into buffer i now points into the one buffer, shifted.
  const offsets = (json.buffers ?? []).map((buffer, i) => {
    const data = buffer.uri === undefined ? null : bytesOf(buffer.uri, files, `buffers[${i}]`);
    if (!data) throw new Error(`The glTF's buffers[${i}] has no uri, so there are no bytes to pack. A .glb has its own BIN chunk; start from the .gltf.`);
    return append(data);
  });
  for (const view of json.bufferViews ?? []) {
    view.byteOffset = (view.byteOffset ?? 0) + offsets[view.buffer];
    view.buffer = 0;
  }
  // Then the images, each as a new bufferView.
  json.bufferViews ??= [];
  for (const [i, image] of (json.images ?? []).entries()) {
    if (image.uri === undefined) continue;
    const mimeType = mimeOf(image.uri);
    if (!mimeType) throw new Error(`The glTF's images[${i}] is "${image.uri.slice(0, 40)}", which isn't a .jpg, .png or .webp. The SDK loads those.`);
    const data = bytesOf(image.uri, files, `images[${i}]`);
    json.bufferViews.push({ buffer: 0, byteOffset: append(data), byteLength: data.length });
    delete image.uri;
    image.bufferView = json.bufferViews.length - 1;
    image.mimeType = mimeType;
  }
  json.buffers = [{ byteLength: length }];

  const jsonBytes = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPadded = Buffer.concat([jsonBytes, Buffer.alloc(pad4(jsonBytes.length), 0x20)]);
  const bin = Buffer.concat(pieces);
  const total = 12 + 8 + jsonPadded.length + 8 + bin.length;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(GLB_MAGIC, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonPadded.length, 12);
  out.writeUInt32LE(CHUNK_JSON, 16);
  jsonPadded.copy(out, 20);
  const binAt = 20 + jsonPadded.length;
  out.writeUInt32LE(bin.length, binAt);
  out.writeUInt32LE(CHUNK_BIN, binAt + 4);
  bin.copy(out, binAt + 8);
  return out;
}

/**
 * Reads a .glb back into its JSON and its BIN chunk. For tests and for checking a download.
 * @param {Buffer} glb
 * @returns {{ json: any, bin: Buffer }}
 */
export function unpackGlb(glb) {
  if (glb.length < 20 || glb.readUInt32LE(0) !== GLB_MAGIC) throw new Error('This is not a binary glTF (.glb): it should start with "glTF".');
  if (glb.readUInt32LE(8) !== glb.length) throw new Error(`The .glb says it is ${glb.readUInt32LE(8)} bytes, but it is ${glb.length}.`);
  let json = null;
  let bin = Buffer.alloc(0);
  for (let at = 12; at < glb.length;) {
    const size = glb.readUInt32LE(at);
    const type = glb.readUInt32LE(at + 4);
    const body = glb.subarray(at + 8, at + 8 + size);
    if (type === CHUNK_JSON) json = JSON.parse(body.toString('utf8'));
    else if (type === CHUNK_BIN) bin = body;
    at += 8 + size;
  }
  if (!json) throw new Error('This .glb has no JSON chunk.');
  return { json, bin };
}

/** The credit line for an asset, such as 'Rockingchair 01 by Name, from Poly Haven (CC0): https://polyhaven.com/a/Rockingchair_01'. */
export function creditLine(id, info) {
  const name = typeof info?.name === 'string' ? info.name : id;
  const authors = info?.authors && typeof info.authors === 'object' ? Object.keys(info.authors) : [];
  return `${name}${authors.length > 0 ? ` by ${authors.join(' and ')}` : ''}, from Poly Haven (CC0): ${SITE}/${id}`;
}

/** @typedef {(url: string) => Promise<Response>} Fetcher */

async function getResponse(fetcher, url, what) {
  let response;
  try {
    response = await fetcher(url);
  } catch (error) {
    throw new Error(`Couldn't reach ${url} for ${what}: ${error instanceof Error ? error.message : error}. Check your internet connection and try again.`);
  }
  if (!response.ok) throw new Error(`${url} answered ${response.status} for ${what}. Check the asset id on polyhaven.com/a/<id>.`);
  return response;
}

/** Downloads a file and checks its md5, when Poly Haven gives one. */
async function download(fetcher, info, what) {
  const response = await getResponse(fetcher, info.url, what);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (typeof info.md5 === 'string' && createHash('md5').update(bytes).digest('hex') !== info.md5) {
    throw new Error(`${what} came down damaged (its md5 doesn't match what Poly Haven lists). Run the tool again.`);
  }
  return bytes;
}

/** The asset's file list, and its info when there is some (for the credit). */
async function lookUp(fetcher, id) {
  const files = await (await getResponse(fetcher, `${API}/files/${encodeURIComponent(id)}`, `the file list of "${id}"`)).json();
  let info = null;
  try {
    info = await (await getResponse(fetcher, `${API}/info/${encodeURIComponent(id)}`, `the info of "${id}"`)).json();
  } catch {
    // The credit then uses the id alone.
  }
  return { files, info };
}

/**
 * Downloads a model's 1k glTF and its files, and packs them into one .glb.
 * @param {string} id  Such as 'Rockingchair_01'.
 * @param {string} outFolder
 * @param {Fetcher} [fetcher]
 * @returns {Promise<{ file: string, bytes: number, credit: string }>}
 */
export async function downloadModel(id, outFolder, fetcher = fetch) {
  const { files, info } = await lookUp(fetcher, id);
  const entry = files?.gltf?.['1k']?.gltf;
  if (!entry?.url) throw new Error(`"${id}" has no 1k glTF on Poly Haven, so it isn't a model. For a texture, add --texture.`);
  const gltf = JSON.parse(await (await getResponse(fetcher, entry.url, `the glTF of "${id}"`)).text());
  const downloaded = new Map();
  for (const [name, file] of Object.entries(entry.include ?? {})) downloaded.set(name, await download(fetcher, file, name));
  const glb = packGlb(gltf, downloaded);
  mkdirSync(outFolder, { recursive: true });
  const file = join(outFolder, `${id.toLowerCase()}.glb`);
  writeFileSync(file, glb);
  return { file, bytes: glb.length, credit: creditLine(id, info) };
}

/**
 * Downloads a texture's 1k Diffuse .jpg.
 * @param {string} id  Such as 'decrepit_wallpaper'.
 * @param {string} outFolder
 * @param {Fetcher} [fetcher]
 * @returns {Promise<{ file: string, bytes: number, credit: string }>}
 */
export async function downloadTexture(id, outFolder, fetcher = fetch) {
  const { files, info } = await lookUp(fetcher, id);
  const diffuse = files?.Diffuse?.['1k']?.jpg;
  if (!diffuse?.url) throw new Error(`"${id}" has no 1k Diffuse .jpg on Poly Haven, so it isn't a texture. For a model, leave out --texture.`);
  const bytes = await download(fetcher, diffuse, `the Diffuse .jpg of "${id}"`);
  mkdirSync(outFolder, { recursive: true });
  const file = join(outFolder, `${id.toLowerCase()}.jpg`);
  writeFileSync(file, bytes);
  return { file, bytes: bytes.length, credit: creditLine(id, info) };
}

/**
 * Reads the command line.
 * @param {string[]} args  process.argv without the first two.
 * @returns {{ id: string, outFolder: string, texture: boolean }}
 */
export function parseArgs(args) {
  const flags = args.filter((arg) => arg.startsWith('--'));
  const rest = args.filter((arg) => !arg.startsWith('--'));
  const unknown = flags.filter((flag) => flag !== '--texture');
  if (unknown.length > 0) throw new Error(`Unknown option ${unknown[0]}. The only option is --texture.`);
  if (rest.length !== 2) {
    throw new Error('Usage: node tools/polyhaven.mjs <asset-id> <out-folder> [--texture]\n  such as: node tools/polyhaven.mjs Rockingchair_01 apps/escape-room/assets');
  }
  return { id: rest[0], outFolder: rest[1], texture: flags.includes('--texture') };
}

async function main() {
  try {
    const { id, outFolder, texture } = parseArgs(process.argv.slice(2));
    const result = await (texture ? downloadTexture : downloadModel)(id, resolve(outFolder));
    console.log(`${result.file}  ${(result.bytes / 1024).toFixed(0)} KB`);
    console.log(`Credit: ${result.credit}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

// Run only from the command line, not when a test imports this file.
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await main();
