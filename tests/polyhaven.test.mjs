// Tests for tools/polyhaven.mjs: packing a glTF and its files into one .glb, the
// download steps with a fake fetch, and the command line. No network.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  packGlb, unpackGlb, creditLine, downloadModel, downloadTexture, parseArgs,
} from '../tools/polyhaven.mjs';
import { isNodeFile } from '../scripts/checks/project.mjs';

// A tiny model: one triangle with a texture. The .bin is 38 bytes and the "image" 5 bytes, so
// neither is a multiple of 4 and the packing has to pad them.
const POSITIONS = Buffer.alloc(38);
for (let i = 0; i < 38; i++) POSITIONS[i] = (i * 7 + 3) % 251;
const IMAGE = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x42]);

const tinyGltf = () => ({
  asset: { version: '2.0', generator: 'a fixture' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
  textures: [{ source: 0 }],
  images: [{ uri: 'textures/tiny_diff_1k.jpg' }],
  accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
  buffers: [{ uri: 'tiny.bin', byteLength: 38 }],
});

const tinyFiles = () => new Map([['tiny.bin', POSITIONS], ['textures/tiny_diff_1k.jpg', IMAGE]]);

test('packGlb makes one .glb: a header, a JSON chunk padded with spaces, and a BIN chunk padded with zeros', () => {
  const glb = packGlb(tinyGltf(), tinyFiles());
  assert.equal(glb.toString('latin1', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(4), 2, 'version 2');
  assert.equal(glb.readUInt32LE(8), glb.length, 'the header knows the total length');
  assert.equal(glb.length % 4, 0);
  const jsonLength = glb.readUInt32LE(12);
  assert.equal(glb.toString('latin1', 16, 20), 'JSON');
  assert.equal(jsonLength % 4, 0, 'the JSON chunk is 4-byte aligned');
  const jsonText = glb.toString('utf8', 20, 20 + jsonLength);
  assert.ok(jsonText.endsWith('}') || jsonText.endsWith(' '), 'padding is spaces');
  assert.doesNotThrow(() => JSON.parse(jsonText));
  const binAt = 20 + jsonLength;
  const binLength = glb.readUInt32LE(binAt);
  assert.equal(glb.readUInt32LE(binAt + 4), 0x004e4942, 'a BIN chunk');
  assert.equal(binLength % 4, 0, 'the BIN chunk is 4-byte aligned');
  assert.equal(binAt + 8 + binLength, glb.length, 'and it ends the file');
  // 38 bytes pad to 40, then 5 bytes of image pad to 8.
  assert.equal(binLength, 48);
  assert.ok(glb.subarray(binAt + 8 + 38, binAt + 8 + 40).every((byte) => byte === 0), 'zero padding after the .bin');
});

test('packGlb embeds the .bin and the image as bufferViews, and drops every uri', () => {
  const { json, bin } = unpackGlb(packGlb(tinyGltf(), tinyFiles()));
  assert.equal(json.buffers.length, 1);
  assert.deepEqual(json.buffers[0], { byteLength: bin.length });
  assert.equal(JSON.stringify(json).includes('"uri"'), false, 'no uri is left');
  assert.deepEqual(json.bufferViews[0], { buffer: 0, byteOffset: 0, byteLength: 36 }, 'the mesh data keeps its place');
  const image = json.images[0];
  assert.equal(image.mimeType, 'image/jpeg');
  const view = json.bufferViews[image.bufferView];
  assert.equal(view.buffer, 0);
  assert.equal(view.byteOffset % 4, 0, 'each piece starts on a 4-byte boundary');
  assert.deepEqual(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength), IMAGE, 'the image bytes are intact');
  assert.deepEqual(bin.subarray(0, 38), POSITIONS, 'and the .bin bytes');
  // Everything else in the glTF stays as it was.
  assert.deepEqual(json.accessors, tinyGltf().accessors);
  assert.deepEqual(json.materials, tinyGltf().materials);
  assert.deepEqual(json.asset, tinyGltf().asset);
});

test('packGlb joins several buffers into one, and moves the bufferViews that pointed into later ones', () => {
  const second = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]);
  const gltf = tinyGltf();
  gltf.buffers.push({ uri: 'second.bin', byteLength: 8 });
  gltf.bufferViews.push({ buffer: 1, byteOffset: 2, byteLength: 4 });
  const files = tinyFiles().set('second.bin', second);
  const { json, bin } = unpackGlb(packGlb(gltf, files));
  assert.equal(json.buffers.length, 1);
  const moved = json.bufferViews[1];
  assert.equal(moved.buffer, 0);
  assert.equal(moved.byteOffset, 40 + 2, 'the second buffer starts after the first, padded to 40');
  assert.deepEqual(bin.subarray(moved.byteOffset, moved.byteOffset + 4), Buffer.from([3, 4, 5, 6]));
});

test('packGlb reads data: URIs, and leaves its input alone', () => {
  const gltf = tinyGltf();
  gltf.buffers[0].uri = `data:application/octet-stream;base64,${POSITIONS.toString('base64')}`;
  gltf.images[0].uri = `data:image/png;base64,${IMAGE.toString('base64')}`;
  const before = JSON.stringify(gltf);
  const { json, bin } = unpackGlb(packGlb(gltf, new Map()));
  assert.equal(JSON.stringify(gltf), before, 'the input glTF is unchanged');
  assert.equal(json.images[0].mimeType, 'image/png');
  assert.deepEqual(bin.subarray(0, 38), POSITIONS);
});

test('packGlb says which file is missing and which image type it can\'t use', () => {
  assert.throws(() => packGlb(tinyGltf(), new Map([['tiny.bin', POSITIONS]])), /images\[0\] uses "textures\/tiny_diff_1k\.jpg", but that file wasn't downloaded/);
  assert.throws(() => packGlb(tinyGltf(), new Map()), /buffers\[0\] uses "tiny\.bin"/);
  const exr = tinyGltf();
  exr.images[0].uri = 'textures/tiny.exr';
  assert.throws(() => packGlb(exr, tinyFiles().set('textures/tiny.exr', IMAGE)), /isn't a \.jpg, \.png or \.webp/);
  assert.throws(() => packGlb(null, new Map()), /parsed \.gltf object/);
});

test('unpackGlb rejects a file that is not a .glb', () => {
  assert.throws(() => unpackGlb(Buffer.from('this is plain text, not a model')), /not a binary glTF/);
  const glb = packGlb(tinyGltf(), tinyFiles());
  assert.throws(() => unpackGlb(glb.subarray(0, glb.length - 4)), /says it is/);
});

/** A fake fetch for Poly Haven: urls to what they answer. */
function fakeFetch(answers) {
  const asked = [];
  const fetcher = async (url) => {
    asked.push(url);
    if (!(url in answers)) return { ok: false, status: 404 };
    const body = answers[url];
    const bytes = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(bytes.toString('utf8')),
      text: async () => bytes.toString('utf8'),
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    };
  };
  fetcher.asked = asked;
  return fetcher;
}

const md5 = (bytes) => createHash('md5').update(bytes).digest('hex');
const API = 'https://api.polyhaven.com';
const modelAnswers = () => ({
  [`${API}/files/Tiny_01`]: {
    gltf: {
      '1k': {
        gltf: {
          url: 'https://dl.example/Tiny_01_1k.gltf',
          include: {
            'tiny.bin': { url: 'https://dl.example/tiny.bin', md5: md5(POSITIONS) },
            'textures/tiny_diff_1k.jpg': { url: 'https://dl.example/tiny_diff_1k.jpg', md5: md5(IMAGE) },
          },
        },
      },
      '4k': { gltf: { url: 'https://dl.example/never.gltf', include: {} } },
    },
  },
  [`${API}/info/Tiny_01`]: { name: 'Tiny 01', authors: { 'Someone Kind': 'All' } },
  'https://dl.example/Tiny_01_1k.gltf': tinyGltf(),
  'https://dl.example/tiny.bin': POSITIONS,
  'https://dl.example/tiny_diff_1k.jpg': IMAGE,
});

function withFolder(run) {
  const folder = mkdtempSync(join(tmpdir(), 'polyhaven-test-'));
  return run(folder).finally(() => rmSync(folder, { recursive: true, force: true }));
}

test('downloadModel gets the 1k glTF and its include list, and writes one lowercase .glb', () => withFolder(async (folder) => {
  const fetcher = fakeFetch(modelAnswers());
  const result = await downloadModel('Tiny_01', folder, fetcher);
  assert.deepEqual(readdirSync(folder), ['tiny_01.glb'], 'one file, named in lowercase');
  assert.equal(result.file, join(folder, 'tiny_01.glb'));
  const glb = readFileSync(result.file);
  assert.equal(result.bytes, glb.length);
  const { json, bin } = unpackGlb(glb);
  assert.deepEqual(bin.subarray(0, 38), POSITIONS);
  assert.equal(json.images[0].mimeType, 'image/jpeg');
  assert.ok(!fetcher.asked.includes('https://dl.example/never.gltf'), 'only the 1k files are downloaded');
  assert.equal(result.credit, 'Tiny 01 by Someone Kind, from Poly Haven (CC0): https://polyhaven.com/a/Tiny_01');
}));

test('downloadModel says what went wrong: a damaged file, a missing file, or an asset that is not a model', async () => {
  const damaged = modelAnswers();
  damaged['https://dl.example/tiny.bin'] = Buffer.from('not what md5 promised');
  await withFolder(async (folder) => {
    await assert.rejects(downloadModel('Tiny_01', folder, fakeFetch(damaged)), /tiny\.bin came down damaged/);
  });
  const missing = modelAnswers();
  delete missing['https://dl.example/tiny_diff_1k.jpg'];
  await withFolder(async (folder) => {
    await assert.rejects(downloadModel('Tiny_01', folder, fakeFetch(missing)), /answered 404 for textures\/tiny_diff_1k\.jpg/);
  });
  await withFolder(async (folder) => {
    const texture = { [`${API}/files/Flat_01`]: { Diffuse: { '1k': { jpg: { url: 'https://dl.example/flat.jpg' } } } } };
    await assert.rejects(downloadModel('Flat_01', folder, fakeFetch(texture)), /has no 1k glTF.*add --texture/);
    await assert.rejects(downloadModel('Nope_01', folder, fakeFetch({})), /answered 404 for the file list of "Nope_01"/);
  });
});

test('downloadTexture downloads only the 1k Diffuse .jpg', () => withFolder(async (folder) => {
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xd9, 1, 2, 3]);
  const answers = {
    [`${API}/files/Flat_01`]: {
      Diffuse: {
        '1k': { jpg: { url: 'https://dl.example/flat_diff_1k.jpg', md5: md5(jpg) }, png: { url: 'https://dl.example/never.png' } },
        '2k': { jpg: { url: 'https://dl.example/never.jpg' } },
      },
      nor_gl: { '1k': { jpg: { url: 'https://dl.example/never-normal.jpg' } } },
    },
    'https://dl.example/flat_diff_1k.jpg': jpg,
  };
  const fetcher = fakeFetch(answers);
  const result = await downloadTexture('Flat_01', folder, fetcher);
  assert.deepEqual(readdirSync(folder), ['flat_01.jpg']);
  assert.deepEqual(readFileSync(result.file), jpg);
  assert.equal(result.bytes, 7);
  assert.equal(fetcher.asked.filter((url) => url.startsWith('https://dl.')).length, 1, 'one download');
  assert.match(result.credit, /^Flat_01, from Poly Haven \(CC0\): https:\/\/polyhaven\.com\/a\/Flat_01$/, 'with no info, the id stands in for the name');
  await assert.rejects(downloadTexture('Tiny_01', folder, fakeFetch(modelAnswers())), /has no 1k Diffuse \.jpg.*leave out --texture/);
}));

test('creditLine names the asset, its authors and CC0', () => {
  assert.equal(creditLine('A_01', { name: 'A 01', authors: { One: 'x', Two: 'y' } }), 'A 01 by One and Two, from Poly Haven (CC0): https://polyhaven.com/a/A_01');
  assert.equal(creditLine('A_01', null), 'A_01, from Poly Haven (CC0): https://polyhaven.com/a/A_01');
});

test('parseArgs reads the id, the folder and --texture, and explains a wrong command', () => {
  assert.deepEqual(parseArgs(['Rockingchair_01', 'assets']), { id: 'Rockingchair_01', outFolder: 'assets', texture: false });
  assert.deepEqual(parseArgs(['--texture', 'decrepit_wallpaper', 'assets']), { id: 'decrepit_wallpaper', outFolder: 'assets', texture: true });
  assert.throws(() => parseArgs([]), /Usage: node tools\/polyhaven\.mjs <asset-id> <out-folder> \[--texture\]/);
  assert.throws(() => parseArgs(['a', 'b', 'c']), /Usage/);
  assert.throws(() => parseArgs(['a', 'b', '--big']), /Unknown option --big/);
});

test('the tool is a Node file for the checks, and says its assets are CC0', () => {
  assert.equal(isNodeFile('tools/polyhaven.mjs'), true);
  assert.equal(isNodeFile('tools/recorder/web.js'), false, 'the recorder runs in the browser');
  const source = readFileSync(new URL('../tools/polyhaven.mjs', import.meta.url), 'utf8');
  assert.match(source, /CC0/);
  assert.doesNotMatch(source, /from 'three'|require\(/, 'no dependencies');
});
