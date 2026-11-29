// A small JavaScript lexer for the checks. It splits code into names,
// strings, templates, regular expressions and punctuation, and skips
// comments, so the checks never mistake a comment or a string for code.
// It isn't a full parser: `node --check` is what catches syntax errors.

/** Keywords after which a `/` starts a regular expression, not a division. */
const BEFORE_EXPRESSION = new Set([
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw',
  'case', 'do', 'else', 'yield', 'await', 'export', 'default', 'extends',
]);

/**
 * @typedef {object} Token
 * @property {'name' | 'num' | 'str' | 'tpl' | 'tplpart' | 'regex' | 'punct'} type
 *   `tpl` is the start of a template literal; `tplpart` is any later piece of one.
 * @property {string} value  For strings and templates, the text inside the quotes.
 * @property {number} line  1-based line where the token starts.
 * @property {boolean} [complete]  For `tpl`: true when the template has no `${...}`.
 */

/**
 * Splits JavaScript source into tokens.
 * @param {string} source
 * @returns {{ tokens: Token[], error: { message: string, line: number } | null }}
 */
export function lexJs(source) {
  const text = source.replace(/\r\n?/g, '\n');
  const tokens = [];
  // One entry per open `{`: 'brace' for code, 'tpl' for a `${` inside a template.
  const braces = [];
  let i = 0;
  let line = 1;

  const fail = (message, at) => ({ tokens, error: { message, line: at } });

  if (text.startsWith('#!')) {
    while (i < text.length && text[i] !== '\n') i++;
  }

  // Reads template text from i up to the closing backtick or the next `${`.
  const readTemplate = () => {
    let value = '';
    while (i < text.length) {
      const ch = text[i];
      if (ch === '\\') {
        if (text[i + 1] === '\n') line++;
        value += text[i + 1] ?? '';
        i += 2;
        continue;
      }
      if (ch === '`') {
        i++;
        return { value, closed: true };
      }
      if (ch === '$' && text[i + 1] === '{') {
        i += 2;
        braces.push('tpl');
        return { value, closed: false };
      }
      if (ch === '\n') line++;
      value += ch;
      i++;
    }
    return null;
  };

  while (i < text.length) {
    const ch = text[i];

    if (ch === '\n') {
      line++;
      i++;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\f' || ch === '\v' || ch === '\u00a0' || ch === '\ufeff') {
      i++;
      continue;
    }

    // Comments
    if (ch === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && text[i + 1] === '*') {
      const start = line;
      const close = text.indexOf('*/', i + 2);
      if (close === -1) return fail('a /* comment is never closed', start);
      for (let k = i; k < close; k++) if (text[k] === '\n') line++;
      i = close + 2;
      continue;
    }

    // Strings
    if (ch === '"' || ch === "'") {
      const start = line;
      let value = '';
      i++;
      for (;;) {
        if (i >= text.length || text[i] === '\n') return fail('a string is never closed', start);
        const c = text[i];
        if (c === '\\') {
          const next = text[i + 1] ?? '';
          if (next === '\n') line++;
          value += ESCAPES[next] ?? next;
          i += 2;
          continue;
        }
        if (c === ch) {
          i++;
          break;
        }
        value += c;
        i++;
      }
      tokens.push({ type: 'str', value, line: start });
      continue;
    }

    // Template literals
    if (ch === '`') {
      const start = line;
      i++;
      const part = readTemplate();
      if (!part) return fail('a template literal is never closed', start);
      tokens.push({ type: 'tpl', value: part.value, line: start, complete: part.closed });
      continue;
    }

    // Braces, including the end of a `${...}` inside a template
    if (ch === '{') {
      braces.push('brace');
      tokens.push({ type: 'punct', value: '{', line });
      i++;
      continue;
    }
    if (ch === '}') {
      if (braces.pop() === 'tpl') {
        const start = line;
        i++;
        const part = readTemplate();
        if (!part) return fail('a template literal is never closed', start);
        tokens.push({ type: 'tplpart', value: part.value, line: start });
        continue;
      }
      tokens.push({ type: 'punct', value: '}', line });
      i++;
      continue;
    }

    // Regular expressions. A regex can't span lines, so if no closing `/`
    // appears on the same line, the `/` was a division after all.
    if (ch === '/' && regexAllowed(tokens)) {
      const stop = regexEnd(text, i);
      if (stop !== -1) {
        tokens.push({ type: 'regex', value: text.slice(i, stop), line });
        i = stop;
        continue;
      }
    }

    // Names and keywords
    if (isNameStart(ch)) {
      let k = i + 1;
      while (k < text.length && isNamePart(text[k])) k++;
      tokens.push({ type: 'name', value: text.slice(i, k), line });
      i = k;
      continue;
    }

    // Numbers
    if (isDigit(ch) || (ch === '.' && isDigit(text[i + 1]))) {
      let k = i + 1;
      while (k < text.length && /[0-9a-zA-Z_.]/.test(text[k])) k++;
      tokens.push({ type: 'num', value: text.slice(i, k), line });
      i = k;
      continue;
    }

    tokens.push({ type: 'punct', value: ch, line });
    i++;
  }

  return { tokens, error: null };
}

const ESCAPES = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0', '\n': '' };

const isDigit = (ch) => ch !== undefined && ch >= '0' && ch <= '9';
const isNameStart = (ch) => /[A-Za-z_$]/.test(ch) || ch.charCodeAt(0) > 127;
const isNamePart = (ch) => /[\w$]/.test(ch) || ch.charCodeAt(0) > 127;

/** Decides whether a `/` here can start a regular expression. */
function regexAllowed(tokens) {
  const prev = tokens[tokens.length - 1];
  if (!prev) return true;
  if (prev.type === 'name') return BEFORE_EXPRESSION.has(prev.value);
  if (prev.type === 'punct') return prev.value !== ')' && prev.value !== ']';
  return false;
}

/** Returns the index just after a regex literal starting at `start`, or -1 if there isn't one. */
function regexEnd(text, start) {
  let k = start + 1;
  let inClass = false;
  while (k < text.length) {
    const ch = text[k];
    if (ch === '\n') return -1;
    if (ch === '\\') {
      k += 2;
      continue;
    }
    if (inClass) {
      if (ch === ']') inClass = false;
    } else if (ch === '[') {
      inClass = true;
    } else if (ch === '/') {
      k++;
      while (k < text.length && /[a-z]/i.test(text[k])) k++;
      return k;
    }
    k++;
  }
  return -1;
}

/**
 * Finds module specifiers: `import ... from 'x'`, `export ... from 'x'`,
 * `import 'x'` and `import('x')`. Dynamic imports with a computed path are
 * skipped, because the check can't know the path.
 * @param {Token[]} tokens
 * @returns {{ specifier: string, line: number, index: number, dynamic: boolean }[]}
 */
export function jsImports(tokens) {
  const found = [];
  for (let k = 0; k < tokens.length; k++) {
    const token = tokens[k];
    if (token.type !== 'name') continue;
    const prev = tokens[k - 1];
    if (prev && prev.type === 'punct' && prev.value === '.') continue;
    const next = tokens[k + 1];
    if (!next) continue;
    if (token.value === 'from' && next.type === 'str') {
      found.push({ specifier: next.value, line: next.line, index: k + 1, dynamic: false });
    } else if (token.value === 'import' && next.type === 'str') {
      found.push({ specifier: next.value, line: next.line, index: k + 1, dynamic: false });
    } else if (token.value === 'import' && next.type === 'punct' && next.value === '(') {
      const arg = tokens[k + 2];
      const after = tokens[k + 3];
      const literal = arg && (arg.type === 'str' || (arg.type === 'tpl' && arg.complete));
      const ends = after && after.type === 'punct' && (after.value === ')' || after.value === ',');
      if (literal && ends) found.push({ specifier: arg.value, line: arg.line, index: k + 2, dynamic: true });
    }
  }
  return found;
}

/**
 * True for a name token that refers to a global variable: not a property
 * (`x.window`), not an object key (`{ window: 1 }`) and not a declaration name.
 * @param {Token[]} tokens
 * @param {number} k  Index of a name token.
 */
export function isGlobalReference(tokens, k) {
  const prev = tokens[k - 1];
  const next = tokens[k + 1];
  if (prev && prev.type === 'punct' && prev.value === '.') return false;
  const isKey = next && next.type === 'punct' && next.value === ':'
    && prev && prev.type === 'punct' && (prev.value === '{' || prev.value === ',');
  if (isKey) return false;
  if (prev && prev.type === 'name' && ['const', 'let', 'var', 'function', 'class'].includes(prev.value)) return false;
  return true;
}
