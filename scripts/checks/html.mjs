// A small HTML reader for our own pages. It finds tags, attributes and the
// text inside <script> and <style>, which is all the checks need. It isn't a
// full HTML parser, so keep pages simple and well formed.

const RAW_TEXT = new Set(['script', 'style']);
const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

/**
 * @typedef {object} HtmlElement
 * @property {string} tag  Lowercase tag name.
 * @property {boolean} end  True for an end tag, such as </head>.
 * @property {Record<string, string>} attrs  Decoded attribute values, by lowercase name.
 * @property {number} line  1-based line of the tag.
 * @property {string} [text]  Raw text inside <script> or <style>.
 */

/**
 * Reads the elements of an HTML page in source order. Newlines are
 * normalized to LF first, as the browser's HTML parser does.
 * @param {string} source
 * @returns {HtmlElement[]}
 */
export function parseHtml(source) {
  const text = source.replace(/\r\n?/g, '\n');
  const lineAt = lineCounter(text);
  const elements = [];
  const tagName = /[A-Za-z][A-Za-z0-9-]*/y;
  let i = 0;
  while (i < text.length) {
    const lt = text.indexOf('<', i);
    if (lt === -1) break;
    if (text.startsWith('<!--', lt)) {
      const close = text.indexOf('-->', lt + 4);
      i = close === -1 ? text.length : close + 3;
      continue;
    }
    if (text[lt + 1] === '!' || text[lt + 1] === '?') {
      const close = text.indexOf('>', lt);
      i = close === -1 ? text.length : close + 1;
      continue;
    }
    const end = text[lt + 1] === '/';
    tagName.lastIndex = lt + (end ? 2 : 1);
    const name = tagName.exec(text);
    if (!name) {
      i = lt + 1;
      continue;
    }
    const tag = name[0].toLowerCase();
    const line = lineAt(lt);
    if (end) {
      const close = text.indexOf('>', tagName.lastIndex);
      i = close === -1 ? text.length : close + 1;
      elements.push({ tag, end: true, attrs: {}, line });
      continue;
    }
    const { attrs, next } = readAttributes(text, tagName.lastIndex);
    const element = { tag, end: false, attrs, line };
    i = next;
    if (RAW_TEXT.has(tag)) {
      const closeTag = new RegExp(`</${tag}[\\s/>]`, 'ig');
      closeTag.lastIndex = i;
      const close = closeTag.exec(text);
      const stop = close ? close.index : text.length;
      element.text = text.slice(i, stop);
      i = stop;
    }
    elements.push(element);
  }
  return elements;
}

/** Reads attributes from just after a tag name to the closing `>`. */
function readAttributes(text, start) {
  const attrs = {};
  const attrName = /[^\s"'>/=]+/y;
  let j = start;
  for (;;) {
    while (j < text.length && /[\s/]/.test(text[j])) j++;
    if (j >= text.length) break;
    if (text[j] === '>') {
      j++;
      break;
    }
    attrName.lastIndex = j;
    const match = attrName.exec(text);
    if (!match) {
      j++;
      continue;
    }
    const name = match[0].toLowerCase();
    j = attrName.lastIndex;
    let k = j;
    while (k < text.length && /\s/.test(text[k])) k++;
    let value = '';
    if (text[k] === '=') {
      k++;
      while (k < text.length && /\s/.test(text[k])) k++;
      const quote = text[k];
      if (quote === '"' || quote === "'") {
        const close = text.indexOf(quote, k + 1);
        const stop = close === -1 ? text.length : close;
        value = text.slice(k + 1, stop);
        j = stop + 1;
      } else {
        let stop = k;
        while (stop < text.length && !/[\s>]/.test(text[stop])) stop++;
        value = text.slice(k, stop);
        j = stop;
      }
    }
    // Browsers keep the first copy of a repeated attribute.
    if (!(name in attrs)) attrs[name] = decodeEntities(value);
  }
  return { attrs, next: j };
}

/** Returns a function that gives the line number of a position. Positions must not go backwards. */
function lineCounter(text) {
  let pos = 0;
  let line = 1;
  return (target) => {
    for (; pos < target; pos++) if (text.charCodeAt(pos) === 10) line++;
    return line;
  };
}

/**
 * Decodes the character references an attribute value is likely to use.
 * @param {string} value
 */
export function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, body) => {
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X';
      const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

/**
 * Splits a Content-Security-Policy into its directives.
 * @param {string} policy
 * @returns {Map<string, string[]>}  Lowercase directive name to its sources.
 */
export function parseCsp(policy) {
  const directives = new Map();
  for (const part of policy.split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    const name = tokens[0].toLowerCase();
    // Browsers ignore a repeated directive.
    if (!directives.has(name)) directives.set(name, tokens.slice(1));
  }
  return directives;
}

/** True for a <script type="importmap"> element. */
export function isImportMap(element) {
  return element.tag === 'script' && !element.end && (element.attrs.type ?? '').trim().toLowerCase() === 'importmap';
}

/** True for the <meta http-equiv="Content-Security-Policy"> element. */
export function isCspMeta(element) {
  return element.tag === 'meta' && !element.end && (element.attrs['http-equiv'] ?? '').trim().toLowerCase() === 'content-security-policy';
}

/**
 * Reads a page's import map. Returns the address strings it maps to, or an
 * error message when the JSON isn't valid.
 * @param {string} text  The text inside <script type="importmap">.
 * @returns {{ imports: Record<string, string>, error?: string }}
 */
export function readImportMap(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { imports: {}, error: `The import map isn't valid JSON (${error.message}).` };
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return { imports: {}, error: 'The import map must be a JSON object with an "imports" object.' };
  }
  const imports = {};
  const keys = Object.keys(data);
  const unknown = keys.filter((key) => key !== 'imports');
  if (unknown.length > 0) {
    return { imports: {}, error: `The import map has ${unknown.map((key) => `"${key}"`).join(', ')}, but our pages only use "imports". Remove it.` };
  }
  for (const [specifier, address] of Object.entries(data.imports ?? {})) {
    if (typeof address !== 'string') {
      return { imports: {}, error: `The import map entry "${specifier}" must be a string path.` };
    }
    imports[specifier] = address;
  }
  return { imports };
}

/** Attributes that hold a single URL. */
const URL_ATTRIBUTES = ['src', 'href', 'poster', 'data', 'action', 'formaction'];

/** Tags whose href is a link to follow, not a file the page loads. */
const LINK_TAGS = new Set(['a', 'area']);

/**
 * Lists every URL in a page's tags, in source order.
 * `loads` is false for links the player follows, such as <a href>, and true
 * for files the page loads, such as scripts, stylesheets and images.
 * @param {HtmlElement[]} elements
 * @returns {{ ref: string, tag: string, attr: string, line: number, loads: boolean }[]}
 */
export function htmlRefs(elements) {
  const refs = [];
  for (const element of elements) {
    if (element.end) continue;
    for (const attr of URL_ATTRIBUTES) {
      const value = element.attrs[attr];
      if (value === undefined) continue;
      const loads = !(LINK_TAGS.has(element.tag) || attr === 'action' || attr === 'formaction');
      refs.push({ ref: value.trim(), tag: element.tag, attr, line: element.line, loads });
    }
    if (element.attrs.srcset !== undefined) {
      for (const candidate of element.attrs.srcset.split(',')) {
        const ref = candidate.trim().split(/\s+/)[0];
        if (ref) refs.push({ ref, tag: element.tag, attr: 'srcset', line: element.line, loads: true });
      }
    }
  }
  return refs;
}
