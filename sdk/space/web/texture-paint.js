// Draws the texture presets on a canvas, with seeded code and no image files.
// Every preset tiles: what leaves one edge comes back on the other. Browser
// code, because it draws with a canvas.

import { createRandom } from '../core/flicker.js';
import { layoutText, resolveTextTexture, textTextureSize } from '../core/materials.js';

/** Canvas sizes, in pixels. Nothing is above 512. */
const SIZES = { wallpaper: 512, wood: 512, floorboards: 512, plaster: 256, tiles: 512, metal: 256, brick: 512, fabric: 256 };

const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));

/** A color from a base [r, g, b], lightened or darkened by `shift` (-1 to 1), as 'rgb(...)'. */
function shade([r, g, b], shift) {
  const amount = shift * 255;
  return `rgb(${clamp(r + amount)}, ${clamp(g + amount)}, ${clamp(b + amount)})`;
}

/** Draws `draw(dx, dy)` at the tile's own place and at its neighbors', so shapes over an edge wrap. */
function wrapped(size, draw) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(dx, dy);
}

/** Light and dark specks, for a worn look. */
function speckle(ctx, size, random, count, strength) {
  for (let k = 0; k < count; k++) {
    ctx.fillStyle = random() < 0.5 ? `rgba(255, 255, 255, ${strength * random()})` : `rgba(0, 0, 0, ${strength * random()})`;
    ctx.fillRect(random() * size, random() * size, 1 + random() * 1.5, 1 + random() * 1.5);
  }
}

const painters = {
  plaster(ctx, size, random) {
    ctx.fillStyle = '#d6d0c4';
    ctx.fillRect(0, 0, size, size);
    for (let k = 0; k < 14; k++) {
      const x = random() * size;
      const y = random() * size;
      const radius = 30 + random() * 60;
      wrapped(size, (dx, dy) => {
        const gradient = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
        const tone = random() < 0.5 ? '255, 255, 255' : '90, 80, 60';
        gradient.addColorStop(0, `rgba(${tone}, 0.10)`);
        gradient.addColorStop(1, `rgba(${tone}, 0)`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
      });
    }
    speckle(ctx, size, random, 2200, 0.12);
  },

  wood(ctx, size, random) {
    const base = [138, 90, 52];
    ctx.fillStyle = shade(base, 0);
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const phase = random() * Math.PI * 2;
      const periods = 1 + Math.floor(random() * 3);
      const wave = 2 + random() * 5;
      ctx.strokeStyle = shade(base, (random() - 0.5) * 0.28);
      ctx.lineWidth = 1 + random() * 1.6;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 8) {
        const py = y + Math.sin((x / size) * Math.PI * 2 * periods + phase) * wave;
        if (x === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
    }
    for (let k = 0; k < 3; k++) {
      const x = random() * size;
      const y = random() * size;
      ctx.strokeStyle = 'rgba(40, 20, 8, 0.5)';
      ctx.lineWidth = 2;
      for (let ring = 1; ring <= 4; ring++) {
        ctx.beginPath();
        ctx.ellipse(x, y, ring * 5, ring * 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    speckle(ctx, size, random, 600, 0.08);
  },

  floorboards(ctx, size, random) {
    const boards = 4;
    const height = size / boards;
    for (let row = 0; row < boards; row++) {
      const base = [150 + random() * 20, 100 + random() * 14, 60 + random() * 10];
      const y0 = row * height;
      ctx.fillStyle = shade(base, 0);
      ctx.fillRect(0, y0, size, height);
      for (let y = y0 + 2; y < y0 + height - 2; y += 3) {
        ctx.strokeStyle = shade(base, (random() - 0.5) * 0.22);
        ctx.lineWidth = 1;
        ctx.beginPath();
        const phase = random() * Math.PI * 2;
        for (let x = 0; x <= size; x += 8) {
          const py = y + Math.sin((x / size) * Math.PI * 2 + phase) * 1.5;
          if (x === 0) ctx.moveTo(x, py);
          else ctx.lineTo(x, py);
        }
        ctx.stroke();
      }
      const joint = random() * size;
      ctx.fillStyle = 'rgba(30, 15, 5, 0.75)';
      ctx.fillRect(joint, y0, 2, height);
      ctx.fillStyle = 'rgba(30, 15, 5, 0.85)';
      ctx.fillRect(0, y0, size, 2);
    }
  },

  tiles(ctx, size, random) {
    const count = 4;
    const tile = size / count;
    ctx.fillStyle = '#8d887d';
    ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        const base = (row + col) % 2 === 0 ? [222, 218, 206] : [196, 204, 204];
        ctx.fillStyle = shade(base, (random() - 0.5) * 0.06);
        ctx.fillRect(col * tile + 3, row * tile + 3, tile - 6, tile - 6);
        const gradient = ctx.createLinearGradient(col * tile, row * tile, col * tile + tile, row * tile + tile);
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0.10)');
        ctx.fillStyle = gradient;
        ctx.fillRect(col * tile + 3, row * tile + 3, tile - 6, tile - 6);
      }
    }
  },

  metal(ctx, size, random) {
    const gradient = ctx.createLinearGradient(0, 0, 0, size);
    gradient.addColorStop(0, '#9aa0a6');
    gradient.addColorStop(0.5, '#868c92');
    gradient.addColorStop(1, '#9aa0a6');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    for (let k = 0; k < 700; k++) {
      ctx.strokeStyle = random() < 0.5 ? `rgba(255, 255, 255, ${0.04 + random() * 0.1})` : `rgba(0, 0, 0, ${0.04 + random() * 0.1})`;
      ctx.lineWidth = 1;
      const y = random() * size;
      const x = random() * size;
      const length = 20 + random() * 120;
      wrapped(size, (dx, dy) => {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.lineTo(x + dx + length, y + dy);
        ctx.stroke();
      });
    }
    for (let k = 0; k < 12; k++) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      const x = random() * size;
      const y = random() * size;
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - 0.5) * 40, y + (random() - 0.5) * 40);
      ctx.stroke();
    }
  },

  brick(ctx, size, random) {
    const rows = 8;
    const height = size / rows;
    const width = size / 4;
    ctx.fillStyle = '#b8b0a0';
    ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < rows; row++) {
      const offset = row % 2 === 0 ? 0 : width / 2;
      for (let col = -1; col < 4; col++) {
        const base = [142 + random() * 24, 72 + random() * 14, 52 + random() * 12];
        const x = col * width + offset;
        wrapped(size, (dx, dy) => {
          if (dy !== 0) return;
          ctx.fillStyle = shade(base, 0);
          ctx.fillRect(x + dx + 2, row * height + 2, width - 4, height - 4);
        });
      }
    }
    speckle(ctx, size, random, 1800, 0.14);
  },

  fabric(ctx, size, random) {
    ctx.fillStyle = '#5b4a6a';
    ctx.fillRect(0, 0, size, size);
    for (let k = 0; k < size; k += 2) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.05 + random() * 0.07})`;
      ctx.fillRect(0, k, size, 1);
      ctx.fillStyle = `rgba(0, 0, 0, ${0.05 + random() * 0.07})`;
      ctx.fillRect(k, 0, 1, size);
    }
    speckle(ctx, size, random, 1500, 0.08);
  },

  /** A damask: a lattice of mirrored leaf shapes on stripes. The motif is drawn at the corners and the center, so it tiles. */
  wallpaper(ctx, size, random) {
    ctx.fillStyle = '#6b2c35';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (let x = 0; x < size; x += size / 8) ctx.fillRect(x, 0, size / 16, size);

    const motif = (cx, cy, scale) => {
      ctx.fillStyle = '#c9a66b';
      ctx.strokeStyle = '#8f6f3d';
      ctx.lineWidth = 1.5;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 70 * scale);
        ctx.bezierCurveTo(cx + side * 60 * scale, cy - 50 * scale, cx + side * 55 * scale, cy + 20 * scale, cx, cy + 70 * scale);
        ctx.bezierCurveTo(cx + side * 20 * scale, cy + 20 * scale, cx + side * 15 * scale, cy - 20 * scale, cx, cy - 70 * scale);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.bezierCurveTo(cx + side * 70 * scale, cy - 10 * scale, cx + side * 75 * scale, cy + 25 * scale, cx + side * 50 * scale, cy + 40 * scale);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx, cy - 22 * scale);
      ctx.lineTo(cx + 12 * scale, cy);
      ctx.lineTo(cx, cy + 22 * scale);
      ctx.lineTo(cx - 12 * scale, cy);
      ctx.closePath();
      ctx.fillStyle = '#6b2c35';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy - 55 * scale, 5 * scale, 0, Math.PI * 2);
      ctx.fillStyle = '#e4cc9a';
      ctx.fill();
    };
    const lean = 0.9 + random() * 0.1;
    wrapped(size, (dx, dy) => {
      motif(size / 4 + dx, size / 4 + dy, lean);
      motif((3 * size) / 4 + dx, (3 * size) / 4 + dy, lean);
    });
    ctx.fillStyle = 'rgba(228, 204, 154, 0.55)';
    wrapped(size, (dx, dy) => {
      for (const [x, y] of [[size / 4, (3 * size) / 4], [(3 * size) / 4, size / 4]]) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    speckle(ctx, size, random, 900, 0.06);
  },
};

/** The font of a text texture: bold, in a sans-serif every device has. */
const TEXT_FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

/**
 * Draws a text texture on a new canvas: bold text, centered, on a background, with a thin frame in the text's
 * color. The canvas is 512 pixels wide at the most.
 * @param {import('../core/materials.js').TextTexture} spec
 * @returns {HTMLCanvasElement}
 */
export function paintText(spec) {
  const { text, background, color, aspect } = resolveTextTexture(spec);
  const { width, height } = textTextureSize(aspect);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, height * 0.035);
  ctx.strokeRect(height * 0.06, height * 0.06, width - height * 0.12, height - height * 0.12);
  ctx.globalAlpha = 1;
  const measure = (line) => {
    ctx.font = `bold 100px ${TEXT_FONT}`;
    return ctx.measureText(line).width;
  };
  const { lines, size } = layoutText(text, width, height, measure);
  ctx.font = `bold ${Math.floor(size)}px ${TEXT_FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const step = size * 1.08;
  lines.forEach((line, k) => ctx.fillText(line, width / 2, height / 2 + (k - (lines.length - 1) / 2) * step));
  return canvas;
}

/**
 * Draws a preset on a new canvas. The same name always gives the same picture.
 * @param {string} name  One of the texture presets.
 * @returns {HTMLCanvasElement}
 */
export function paintPreset(name) {
  const size = SIZES[name];
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  // A seed from the name, so each preset has its own picture, the same on every device.
  let seed = 17;
  for (const letter of name) seed = Math.imul(seed, 31) + letter.charCodeAt(0);
  painters[name](ctx, size, createRandom(seed));
  return canvas;
}
