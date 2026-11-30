// Tests for the timer's stylesheet (spec events-ui, 6.7): text of at least
// 16px, contrast of at least 4.5:1, and nothing that flashes or animates.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../sdk/addons/timer/timer.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every rule as { selector, declarations }. */
function cssRules(source) {
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: match[1].trim().replace(/\s+/g, ' '),
    declarations: Object.fromEntries(match[2].split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
      const colon = part.indexOf(':');
      return [part.slice(0, colon).trim(), part.slice(colon + 1).trim()];
    })),
  }));
}

/** Contrast ratio between two colors, as WCAG defines it. */
function contrast(a, b) {
  const luminance = (hex) => {
    const [r, g, b2] = [1, 3, 5]
      .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const rules = cssRules(css);
const timer = rules.find((rule) => rule.selector === '.tv-timer');
const low = rules.find((rule) => rule.selector === '.tv-timer-low');
const color = (name) => timer.declarations[`--${name}`];

test('the timer\'s text has at least 4.5:1 contrast, in its normal and warning styles', () => {
  for (const name of ['tv-timer-text', 'tv-timer-low']) {
    assert.match(color(name), /^#[0-9a-f]{6}$/, name);
    const ratio = contrast(color(name), color('tv-timer-bg'));
    assert.ok(ratio >= 4.5, `${name} on tv-timer-bg is ${ratio.toFixed(2)}:1`);
  }
  assert.equal(timer.declarations.color, 'var(--tv-timer-text)');
  assert.equal(timer.declarations.background, 'var(--tv-timer-bg)');
  assert.equal(low.declarations.color, 'var(--tv-timer-low)');
});

test('the timer\'s text is at least 16px', () => {
  assert.match(timer.declarations['font-size'], /^max\(16px, [\d.]+rem\)$/);
  assert.equal(low.declarations['font-size'], undefined);
});

test('the warning doesn\'t rely on color alone: the border gets thicker', () => {
  assert.match(timer.declarations.border, /^2px solid /);
  assert.equal(low.declarations['border-width'], '4px');
});

test('nothing flashes or animates', () => {
  assert.doesNotMatch(css, /animation|transition|@keyframes|blink/);
});
