// Small DOM helpers for the ui component. Text is always set with
// textContent, never as HTML, so no app or scene text can inject markup.

let lastId = 0;

/**
 * A unique id, for aria-labelledby and aria-describedby.
 * @param {string} prefix
 * @returns {string}
 */
export function uniqueId(prefix) {
  lastId += 1;
  return `${prefix}-${lastId}`;
}

/**
 * Creates an element.
 * @param {string} tag
 * @param {{ className?: string, text?: string, attrs?: Record<string, string> }} [options]
 * @param {Node[]} [children]
 * @returns {HTMLElement}
 */
export function el(tag, { className, text, attrs = {} } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

/**
 * A real button. onClick runs synchronously in the click, so a permission
 * request made there counts as part of the tap.
 * @param {string} text
 * @param {() => void} onClick
 * @param {{ primary?: boolean }} [options]
 * @returns {HTMLButtonElement}
 */
export function button(text, onClick, { primary = false } = {}) {
  const className = primary ? 'tv-ui-button tv-ui-button-primary' : 'tv-ui-button';
  const node = /** @type {HTMLButtonElement} */ (el('button', { className, text, attrs: { type: 'button' } }));
  node.addEventListener('click', onClick);
  return node;
}

/**
 * A row of buttons or links.
 * @param {HTMLElement[]} items
 * @returns {HTMLElement}
 */
export function actions(items) {
  return el('div', { className: 'tv-ui-actions' }, items);
}

/**
 * A screen: a dialog with a heading that names it, and paragraphs that
 * describe it. Esc doesn't close it; only its own buttons do.
 * @param {string} className
 * @param {string} title
 * @param {Array<{ text: string, className?: string }>} paragraphs
 * @param {HTMLElement[]} [children]
 * @returns {HTMLDialogElement}
 */
export function screen(className, title, paragraphs, children = []) {
  const titleId = uniqueId('tv-ui-title');
  const dialog = /** @type {HTMLDialogElement} */ (el('dialog', {
    className: `tv-ui-screen ${className}`,
    attrs: { 'aria-labelledby': titleId },
  }, [el('h2', { text: title, attrs: { id: titleId } })]));
  const descriptionIds = [];
  for (const { text, className: paragraphClass } of paragraphs.filter((paragraph) => paragraph.text)) {
    const id = uniqueId('tv-ui-text');
    descriptionIds.push(id);
    dialog.append(el('p', { className: paragraphClass, text, attrs: { id } }));
  }
  if (descriptionIds.length > 0) dialog.setAttribute('aria-describedby', descriptionIds.join(' '));
  dialog.append(...children);
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  return dialog;
}
