// Fire Drill's training UI in the browser: the checklist panel with the
// instructor tip, and the report card at the end. It only builds elements and
// calls the functions it is given. What the steps are, and what the card says,
// come from core.js. Text is always set with textContent, and every style is in
// style.css.

import { cardRows } from './core.js';

/** Makes an element, with a class and some text. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A real button. */
function button(text, onClick, { primary = false } = {}) {
  const node = el('button', primary ? 'fd-button fd-button-primary' : 'fd-button', text);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/**
 * Creates the training panel and the report card. Nothing shows until show() or showCard().
 * @returns {{
 *   show: (scenario: import('./core.js').Scenario) => void,
 *   update: (stepId: string, done: boolean) => void,
 *   hide: () => void,
 *   showCard: (summary: object, options: { sceneTitle: string, nextTitle: string | null, onRetry: () => void, onNext: () => void, onReport: () => void }) => void,
 *   closeCard: () => void,
 *   destroy: () => void,
 * }}
 */
export function createPanel() {
  const panel = el('aside', 'fd-panel');
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Training checklist');
  document.body.append(panel);

  // Said to screen readers when a step is ticked. It stays in the page so the change is announced.
  const announcer = el('p', 'fd-sr');
  announcer.setAttribute('role', 'status');
  document.body.append(announcer);

  /** @type {Map<string, { row: HTMLElement, mark: HTMLElement, label: string }>} */
  let rows = new Map();
  /** @type {HTMLDialogElement | null} */
  let card = null;

  function closeCard() {
    if (!card) return;
    const dialog = card;
    card = null;
    if (dialog.open) dialog.close();
    dialog.remove();
  }

  return {
    /** Shows a scenario's checklist and its tip, with nothing ticked. */
    show(scenario) {
      panel.replaceChildren();
      rows = new Map();
      const details = el('details');
      details.open = true;
      details.append(el('summary', 'fd-title', scenario.title));
      const list = el('ol', 'fd-steps');
      for (const step of scenario.steps) {
        const mark = el('span', 'fd-mark', '○');
        mark.setAttribute('aria-hidden', 'true');
        const row = el('li', 'fd-step');
        row.append(el('span', 'fd-key', step.key), el('span', 'fd-label', step.label), mark);
        list.append(row);
        rows.set(step.id, { row, mark, label: step.label });
      }
      const tip = el('p', 'fd-tip');
      tip.append(el('strong', undefined, 'Instructor tip: '), document.createTextNode(scenario.tip));
      details.append(list, tip);
      panel.append(details);
      panel.hidden = false;
    },

    /** Ticks a step, or unticks it. The state is in the row's text and its class, not only its color. */
    update(stepId, done) {
      const entry = rows.get(stepId);
      if (!entry) return;
      entry.row.classList.toggle('fd-done', done);
      entry.mark.textContent = done ? '✓' : '○';
      announcer.textContent = done ? `Step done: ${entry.label}` : `Step undone: ${entry.label}`;
    },

    hide() {
      panel.hidden = true;
    },

    /**
     * Shows the report card in a dialog, which is on top of anything opened before it.
     * @param {ReturnType<ReturnType<typeof import('./core.js').createTraining>['summarise']>} summary
     */
    showCard(summary, { sceneTitle, nextTitle, onRetry, onNext, onReport }) {
      closeCard();
      const dialog = /** @type {HTMLDialogElement} */ (el('dialog', 'fd-card'));
      dialog.dataset.result = summary.result;
      dialog.setAttribute('aria-labelledby', 'fd-card-title');

      const head = el('header', 'fd-card-head');
      const title = el('h2', undefined, summary.title);
      title.id = 'fd-card-title';
      head.append(title, el('p', 'fd-scenario', sceneTitle));

      const list = el('dl', 'fd-rows');
      for (const [label, value] of cardRows(summary)) {
        const row = el('div');
        row.append(el('dt', undefined, label), el('dd', undefined, value));
        list.append(row);
      }

      const mistakes = el('section', 'fd-mistakes');
      mistakes.append(el('h3', undefined, 'Mistakes'));
      if (summary.mistakes.length === 0) {
        mistakes.append(el('p', undefined, 'None. Well done.'));
      } else {
        const items = el('ul');
        for (const text of summary.mistakes) items.append(el('li', undefined, text));
        mistakes.append(items);
      }

      const lesson = el('section', 'fd-lesson');
      lesson.append(el('h3', undefined, 'The lesson'), el('p', undefined, summary.lesson));

      const actions = el('div', 'fd-actions');
      actions.append(button('Retry', onRetry, { primary: summary.next === null }));
      if (nextTitle) actions.append(button(`Next: ${nextTitle}`, onNext, { primary: true }));
      actions.append(button('Full report', onReport));

      dialog.append(head, list, mistakes, lesson, actions);
      document.body.append(dialog);
      card = dialog;
      dialog.showModal();
    },

    closeCard,

    destroy() {
      closeCard();
      panel.remove();
      announcer.remove();
    },
  };
}
