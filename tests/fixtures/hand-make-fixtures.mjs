// Makes the synthetic hand fixtures in this folder: node tests/fixtures/hand-make-fixtures.mjs
// Each fixture has its own seed, so running this again writes identical files.
// tests/hand-fixtures.test.mjs checks that the committed files match a fresh run.
//
// Format: { source, name, description, seed, screen, aspect, mirrored, frames }.
// Each frame is { time, landmarks }, with time in ms and landmarks either null (no hand)
// or 21 [x, y] pairs in 0..1 video space, in MediaPipe's landmark order.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const FRAME_MS = 1000 / 30;
export const SCREEN = { width: 390, height: 844 };
// Width divided by height of a portrait phone camera video (240 x 320).
export const ASPECT = 0.75;
export const NOISE = 0.0015;

// An open hand in hand units: wrist at 0,0, wrist to middle finger base = 1, fingers up (negative y).
const SKELETON = [
  [0, 0],
  [-0.25, -0.15], [-0.45, -0.35], [-0.6, -0.55], [-0.7, -0.75],
  [-0.25, -0.95], [-0.28, -1.3], [-0.3, -1.5], [-0.32, -1.7],
  [0, -1], [0, -1.4], [0, -1.65], [0, -1.85],
  [0.22, -0.95], [0.25, -1.3], [0.28, -1.5], [0.3, -1.7],
  [0.42, -0.85], [0.47, -1.1], [0.51, -1.25], [0.55, -1.4],
];
const THUMB = SKELETON[4];
const INDEX = SKELETON[8];
const MIDDLE = [(THUMB[0] + INDEX[0]) / 2, (THUMB[1] + INDEX[1]) / 2];

/** Pinch ratio of the open skeleton. */
export const OPEN_RATIO = Math.hypot(INDEX[0] - THUMB[0], INDEX[1] - THUMB[1]);
const DIRECTION = [(INDEX[0] - THUMB[0]) / OPEN_RATIO, (INDEX[1] - THUMB[1]) / OPEN_RATIO];
/** Angle of the index base to pinky base line when the hand isn't turned. */
export const BASE_TURN = Math.atan2(SKELETON[17][1] - SKELETON[5][1], SKELETON[17][0] - SKELETON[5][0]);

/** Pose: wrist position in 0..1 video space, hand size in video heights, turn in radians, pinch ratio. */
export const OPEN = { x: 0.5, y: 0.72, size: 0.18, turn: 0, ratio: OPEN_RATIO };
export const PINCHED = { ...OPEN, ratio: 0.1 };

/**
 * The 21 landmarks for a pose. The thumb and index tips sit on either side of their open midpoint,
 * `ratio` hand sizes apart, so the pinch point doesn't move as the fingers close.
 * @param {{ x: number, y: number, size: number, turn: number, ratio: number }} pose
 * @param {() => number} [noise]
 * @returns {{ x: number, y: number }[]}
 */
export function handLandmarks(pose, noise = () => 0) {
  const points = SKELETON.map((p) => p.slice());
  const half = pose.ratio / 2;
  points[4] = [MIDDLE[0] - DIRECTION[0] * half, MIDDLE[1] - DIRECTION[1] * half];
  points[8] = [MIDDLE[0] + DIRECTION[0] * half, MIDDLE[1] + DIRECTION[1] * half];
  const cos = Math.cos(pose.turn);
  const sin = Math.sin(pose.turn);
  return points.map(([hx, hy]) => {
    const rx = hx * cos - hy * sin;
    const ry = hx * sin + hy * cos;
    return { x: pose.x + (rx * pose.size) / ASPECT + noise(), y: pose.y + ry * pose.size + noise() };
  });
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(seed, sd) {
  const rand = mulberry32(seed);
  return () => sd * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}

const hold = (n, pose) => Array.from({ length: n }, () => pose);
const gone = (n) => Array.from({ length: n }, () => null);
function move(n, from, to) {
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 1) / n;
    const pose = {};
    for (const key of Object.keys(from)) pose[key] = from[key] + (to[key] - from[key]) * t;
    return pose;
  });
}

const TURNED = 0.7;

/** Every fixture: its name, seed, what it shows and its poses (null = no hand). */
export const FIXTURES = [
  {
    name: 'hand-open-hand',
    seed: 11,
    description: 'Open hand moving across the screen and turning, never pinching. Expect no events.',
    poses() {
      const a = { ...OPEN, x: 0.3, y: 0.78, turn: -0.3 };
      const b = { ...OPEN, x: 0.7, y: 0.62, turn: 0.35, ratio: 0.75 };
      return [...move(45, a, b), ...move(45, b, a)];
    },
  },
  {
    name: 'hand-quick-pinch',
    seed: 12,
    description: 'Still hand pinches for about 130 ms, then opens. Expect one hand:tapped.',
    poses: () => [...hold(15, OPEN), ...move(2, OPEN, PINCHED), ...hold(3, PINCHED), ...move(2, PINCHED, OPEN), ...hold(15, OPEN)],
  },
  {
    name: 'hand-held-pinch',
    seed: 13,
    description: 'Still hand pinches for about 1 s, then opens. Expect hand:held, then hand:released.',
    poses: () => [...hold(10, OPEN), ...move(3, OPEN, PINCHED), ...hold(30, PINCHED), ...move(3, PINCHED, OPEN), ...hold(10, OPEN)],
  },
  {
    name: 'hand-wrist-turn',
    seed: 14,
    description: 'Hand pinches, holds, turns 40 degrees while holding, then opens. Expect hand:held, one hand:used, hand:released.',
    poses() {
      const turned = { ...PINCHED, turn: TURNED };
      const open = { ...OPEN, turn: TURNED };
      return [
        ...hold(10, OPEN), ...move(3, OPEN, PINCHED), ...hold(12, PINCHED),
        ...move(15, PINCHED, turned), ...hold(6, turned), ...move(3, turned, open), ...hold(10, open),
      ];
    },
  },
  {
    name: 'hand-drag-pinch',
    seed: 15,
    description: 'Hand pinches and moves about 78 px in 200 ms, then opens. Expect no events.',
    poses() {
      const left = { ...OPEN, x: 0.3 };
      const right = { ...OPEN, x: 0.5 };
      const leftPinched = { ...left, ratio: 0.1 };
      const rightPinched = { ...right, ratio: 0.1 };
      return [...hold(10, left), ...move(2, left, leftPinched), ...move(4, leftPinched, rightPinched), ...move(2, rightPinched, right), ...hold(10, right)];
    },
  },
  {
    name: 'hand-hover-pinch',
    seed: 16,
    description: 'Fingers hover with a pinch ratio between 0.30 and 0.35, inside the hysteresis band. Expect no events.',
    poses() {
      const near = { ...OPEN, ratio: 0.33 };
      const hover = Array.from({ length: 40 }, (_, i) => ({ ...OPEN, ratio: 0.325 + 0.025 * Math.sin(i * 0.5) }));
      return [...hold(10, OPEN), ...move(3, OPEN, near), ...hover, ...move(3, near, OPEN), ...hold(10, OPEN)];
    },
  },
  {
    name: 'hand-lost',
    seed: 17,
    description: 'Open hand, then no hand for 1 s, then the hand again. Expect one hand:lost and no hint.',
    poses: () => [...hold(15, OPEN), ...gone(30), ...hold(10, OPEN)],
  },
  {
    name: 'hand-no-hand',
    seed: 18,
    description: 'No hand for 4 s after the camera starts. Expect one hint:shown and no hand:lost.',
    poses: () => gone(120),
  },
  {
    name: 'hand-dropout-hold',
    seed: 19,
    description: 'Held pinch with 5 missed detections (about 170 ms) in the middle. Expect hand:held, then hand:released, nothing else.',
    poses: () => [
      ...hold(10, OPEN), ...move(3, OPEN, PINCHED), ...hold(15, PINCHED), ...gone(5),
      ...hold(15, PINCHED), ...move(3, PINCHED, OPEN), ...hold(10, OPEN),
    ],
  },
];

const round = (v) => Math.round(v * 1e4) / 1e4 + 0;

/** Builds one fixture object from its definition. */
export function buildFixture(def) {
  const noise = gaussian(def.seed, NOISE);
  const frames = def.poses().map((pose, i) => ({
    time: Math.round(1000 + i * FRAME_MS),
    landmarks: pose ? handLandmarks(pose, noise).map((p) => [round(p.x), round(p.y)]) : null,
  }));
  return {
    source: 'synthetic',
    name: def.name,
    description: def.description,
    seed: def.seed,
    screen: SCREEN,
    aspect: ASPECT,
    mirrored: false,
    frames,
  };
}

/** The file text for a fixture: one frame per line, LF line endings. */
export function formatFixture(fixture) {
  const { frames, ...head } = fixture;
  const lines = Object.entries(head).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
  return ['{', ...lines, '  "frames": [', frames.map((f) => '    ' + JSON.stringify(f)).join(',\n'), '  ]', '}', ''].join('\n');
}

/** URL of a fixture file in this folder. */
export function fixtureUrl(name) {
  return new URL(`./${name}.synthetic.json`, import.meta.url);
}

/**
 * Reads a fixture and turns each landmark into a MediaPipe-style { x, y } object.
 * @param {string} name
 */
export function readFixture(name) {
  const fixture = JSON.parse(readFileSync(fixtureUrl(name), 'utf8'));
  for (const frame of fixture.frames) {
    if (frame.landmarks) frame.landmarks = frame.landmarks.map(([x, y]) => ({ x, y }));
  }
  return fixture;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const def of FIXTURES) {
    writeFileSync(fixtureUrl(def.name), formatFixture(buildFixture(def)));
    console.log(`wrote tests/fixtures/${def.name}.synthetic.json`);
  }
}
