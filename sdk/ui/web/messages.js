// The caption area, the hint toast and the loading indicator. Each one is a
// live region that stays in the page, so screen readers announce new text,
// and none of them blocks taps.

import { displayTime } from '../core.js';
import { el, uniqueId } from './dom.js';

/** How long the fade-out takes, before the text is cleared. Matches ui.css. */
const FADE_MS = 300;

/** A message area that shows text for a while, then fades out. */
function createMessage(className) {
  const node = el('div', { className: `tv-ui-message ${className}`, attrs: { role: 'status' } });
  let hideTimer = null;
  let clearTimer = null;
  const hide = () => {
    clearTimeout(hideTimer);
    node.classList.remove('tv-ui-message-shown');
    clearTimer = setTimeout(() => {
      node.textContent = '';
    }, FADE_MS);
  };
  return {
    node,
    hide,
    show(text, duration) {
      clearTimeout(hideTimer);
      clearTimeout(clearTimer);
      node.textContent = text;
      node.classList.add('tv-ui-message-shown');
      hideTimer = setTimeout(hide, duration);
    },
    stop() {
      clearTimeout(hideTimer);
      clearTimeout(clearTimer);
    },
  };
}

/** The loading indicator: a label, and a progress bar when the progress is known. */
function createLoading() {
  const labelId = uniqueId('tv-ui-loading');
  const label = el('span', { attrs: { id: labelId } });
  const bar = /** @type {HTMLProgressElement} */ (el('progress', { attrs: { max: '1', 'aria-labelledby': labelId } }));
  const node = el('div', { className: 'tv-ui-message tv-ui-loading', attrs: { role: 'status' } }, [label, bar]);
  return {
    node,
    show(text, fraction) {
      label.textContent = text;
      const known = typeof fraction === 'number' && fraction >= 0 && fraction <= 1;
      // No indeterminate bar: it would animate, and the label already says it's loading.
      bar.hidden = !known;
      if (known) bar.value = fraction;
      node.classList.add('tv-ui-message-shown');
    },
    hide() {
      node.classList.remove('tv-ui-message-shown');
      label.textContent = '';
      bar.hidden = true;
    },
  };
}

/**
 * Creates the caption area, the hint toast and the loading indicator inside `root`.
 * @param {HTMLElement} root
 * @param {import('../core.js').Settings} settings  Read when a caption is shown.
 */
export function createMessages(root, settings) {
  const caption = createMessage('tv-ui-caption');
  const hint = createMessage('tv-ui-hint');
  const loading = createLoading();
  loading.hide();
  root.append(caption.node, hint.node, loading.node);
  return {
    /** Shows a caption, when captions are on. */
    showCaption(text) {
      if (!settings.captions || typeof text !== 'string' || text === '') return;
      caption.show(text, displayTime(text));
    },
    hideCaption: () => caption.hide(),
    /** Shows a hint in the toast. */
    showHint(text) {
      hint.show(text, displayTime(text));
    },
    showLoading: (text, fraction) => loading.show(text, fraction),
    hideLoading: () => loading.hide(),
    stop() {
      caption.stop();
      hint.stop();
    },
  };
}
