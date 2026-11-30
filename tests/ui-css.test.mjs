// Tests for the ui stylesheet (spec events-ui, 4.15 and 4.16): text of at
// least 16px, contrast of at least 4.5:1, and targets of at least 44 x 44 px.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../sdk/ui/ui.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every rule as { selector, declarations }, including rules inside @media blocks. */
function cssRules(source) {
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: match[1].trim().replace(/\s+/g, ' '),
    declarations: Object.fromEntries(match[2].split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
      const colon = part.indexOf(':');
      return [part.slice(0, colon).trim(), part.slice(colon + 1).trim()];
    })),
  }));
}

/** Relative luminance, as WCAG defines it. */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio between two colors, as WCAG defines it. */
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const rules = cssRules(css);
const root = rules.find((rule) => rule.selector === '.tv-ui');
const colors = Object.fromEntries(Object.entries(root.declarations)
  .filter(([name]) => name.startsWith('--tv-'))
  .map(([name, value]) => [name.slice(2), value]));

test('the contrast formula gives the known ratios', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(Math.round(contrast('#767676', '#ffffff') * 100) / 100, 4.54);
});

test('every color is a six-digit hex value', () => {
  assert.deepEqual(Object.keys(colors).sort(), ['tv-accent', 'tv-accent-text', 'tv-bg', 'tv-focus', 'tv-muted', 'tv-surface', 'tv-text']);
  for (const [name, value] of Object.entries(colors)) assert.match(value, /^#[0-9a-f]{6}$/, name);
});

test('text colors have at least 4.5:1 contrast on every background they sit on', () => {
  const pairs = [
    ['tv-text', 'tv-bg'], ['tv-text', 'tv-surface'], ['tv-muted', 'tv-bg'], ['tv-muted', 'tv-surface'], ['tv-accent-text', 'tv-accent'],
  ];
  for (const [text, background] of pairs) {
    const ratio = contrast(colors[text], colors[background]);
    assert.ok(ratio >= 4.5, `${text} on ${background} is ${ratio.toFixed(2)}:1`);
  }
});

test('the focus ring has at least 3:1 contrast with the backgrounds', () => {
  for (const background of ['tv-bg', 'tv-surface']) {
    assert.ok(contrast(colors['tv-focus'], colors[background]) >= 3, background);
  }
});

test('every text color and background uses the checked colors', () => {
  const textColors = new Set(['var(--tv-text)', 'var(--tv-muted)', 'var(--tv-accent-text)']);
  const backgrounds = new Set(['var(--tv-bg)', 'var(--tv-surface)', 'var(--tv-accent)', 'transparent']);
  for (const { selector, declarations } of rules) {
    if (declarations.color) assert.ok(textColors.has(declarations.color), `${selector} color: ${declarations.color}`);
    if (declarations.background && !selector.endsWith('::backdrop')) {
      assert.ok(backgrounds.has(declarations.background), `${selector} background: ${declarations.background}`);
    }
  }
});

test('every font size is at least 16px', () => {
  const sizes = rules.filter((rule) => rule.declarations['font-size']);
  assert.ok(sizes.length > 0);
  for (const { selector, declarations } of sizes) {
    assert.match(declarations['font-size'], /^max\(16px, [\d.]+rem\)$/, selector);
  }
});

test('buttons, links styled as buttons, toggles and summaries are at least 44 x 44 px', () => {
  for (const selector of ['.tv-ui-button', '.tv-ui-toggle', '.tv-ui summary']) {
    const rule = rules.find((item) => item.selector === selector);
    assert.ok(rule, selector);
    assert.equal(rule.declarations['min-width'], '44px', selector);
    assert.equal(rule.declarations['min-height'], '44px', selector);
  }
});

test('with reduce motion, messages fade without moving', () => {
  const reduced = rules.filter((rule) => rule.selector === '.tv-ui-reduce-motion .tv-ui-message' || rule.selector === '.tv-ui .tv-ui-message');
  assert.equal(reduced.length, 2, 'the reduce-motion class and the device setting');
  for (const { declarations } of reduced) {
    assert.equal(declarations.transform, 'translate(-50%, 0)');
    assert.doesNotMatch(declarations.transition, /transform/);
  }
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});
