// The gesture coach on the screen: a small card with the practice's steps,
// each ticking when done, and a Skip button. Browser code, kept thin:
// core/coach.js decides what ticks. The card never blocks touches on the
// space, except on its own button. It shows once per app: that it was shown
// is saved on this device, under the app's own key, and nothing is sent.

import {
  COACH_DONE_TEXT, COACH_EVENTS, COACH_TITLES, coachKey, createCoach, parseSeen, serializeSeen,
} from './core/coach.js';

/** How long the finished card stays, in ms. */
const DONE_SHOWN_MS = 1800;
/** How often the camera hand is looked at for "show your hand", in ms. */
const HAND_POLL_MS = 200;

/** Loads coach.css once, and resolves when it's ready. */
function loadStylesheet() {
  const href = new URL('./coach.css', import.meta.url).href;
  const links = [...document.querySelectorAll('link[rel="stylesheet"]')];
  if (links.some((link) => /** @type {HTMLLinkElement} */ (link).href === href)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    // If it fails to load, the card still shows, unstyled, rather than not at all.
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => resolve(), { once: true });
    document.head.append(link);
  });
}

function read(key) {
  try {
    return parseSeen(localStorage.getItem(key));
  } catch {
    return parseSeen(null);
  }
}

function write(key, seen) {
  try {
    localStorage.setItem(key, serializeSeen(seen));
  } catch {
    // Storage is blocked, as in some private modes. The practice may show again next visit.
  }
}

/**
 * @typedef {object} CoachOptions
 * @property {{ on: (name: string, fn: (detail: any) => void) => (() => void) }} events  The events bus.
 * @property {string} storageKey  The app's settings key, from settingsKey(location.pathname). The coach saves under it.
 * @property {() => boolean} [isHandVisible]  Whether the camera sees a hand now, for the "show your hand" step.
 */

/**
 * Creates the gesture coach. Nothing shows until show().
 * @param {CoachOptions} options
 * @returns {{ show: (mode: 'hand' | 'touch') => Promise<boolean>, hide: () => void, isShowing: () => boolean, stop: () => void }}
 */
export function createCoachOverlay({ events, storageKey, isHandVisible = () => false }) {
  const key = coachKey(storageKey);
  let card = null;
  let coach = null;
  let mode = null;
  let status = null;
  let rows = new Map();
  let nextLine = null;
  let button = null;
  let closeTimer = 0;
  let pollTimer = 0;
  let opening = false;
  const subscriptions = [];

  function render() {
    for (const { id, done } of coach.steps()) {
      const row = rows.get(id);
      row.classList.toggle('tv-coach-done', done);
      row.querySelector('.tv-coach-mark').textContent = done ? '✓' : '○';
      row.querySelector('.tv-coach-state').textContent = done ? ' (done)' : '';
    }
    const next = coach.next();
    nextLine.textContent = next ? `Next: ${next.label}` : COACH_DONE_TEXT;
  }

  function tick(ids) {
    if (ids.length === 0 || !coach) return;
    render();
    const labels = coach.steps().filter((step) => ids.includes(step.id)).map((step) => step.label);
    status.textContent = coach.isDone() ? COACH_DONE_TEXT : `${labels.join(', ')}: done.`;
    if (coach.isDone()) {
      button.textContent = 'Close';
      closeTimer = setTimeout(hide, DONE_SHOWN_MS);
    }
  }

  function hide() {
    clearTimeout(closeTimer);
    clearInterval(pollTimer);
    for (const remove of subscriptions.splice(0)) remove();
    card?.remove();
    card = null;
    coach = null;
    mode = null;
    rows = new Map();
  }

  function build() {
    card = document.createElement('section');
    card.className = 'tv-coach';
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', 'Gesture practice');
    const title = document.createElement('h2');
    title.className = 'tv-coach-title';
    title.textContent = COACH_TITLES[mode];
    const list = document.createElement('ul');
    list.className = 'tv-coach-steps';
    for (const { id, label } of coach.steps()) {
      const row = document.createElement('li');
      row.className = 'tv-coach-step';
      const mark = document.createElement('span');
      mark.className = 'tv-coach-mark';
      mark.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.textContent = label;
      const state = document.createElement('span');
      state.className = 'tv-coach-state tv-coach-sr';
      row.append(mark, text, state);
      list.append(row);
      rows.set(id, row);
    }
    nextLine = document.createElement('p');
    nextLine.className = 'tv-coach-next';
    status = document.createElement('p');
    status.className = 'tv-coach-sr';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'tv-coach-skip';
    button.textContent = 'Skip practice';
    button.addEventListener('click', hide);
    card.append(title, list, nextLine, status, button);
    document.body.append(card);
    render();
  }

  return {
    /**
     * Shows the practice, unless this app has shown it before, or one is showing. It is saved as seen at once, so skipping and leaving both count.
     * @param {'hand' | 'touch'} which  'hand' for the camera hand, 'touch' for touch and mouse.
     * @returns {Promise<boolean>}  True when it showed.
     */
    async show(which) {
      if (which !== 'hand' && which !== 'touch') throw new TypeError(`coach.show(mode): mode must be 'hand' or 'touch'. Got ${JSON.stringify(which)}.`);
      if (card || opening) return false;
      const seen = read(key);
      if (seen[which]) return false;
      opening = true;
      await loadStylesheet();
      opening = false;
      if (card) return false;
      write(key, { ...read(key), [which]: true });
      mode = which;
      coach = createCoach(which);
      build();
      for (const name of COACH_EVENTS) subscriptions.push(events.on(name, () => tick(coach?.handleEvent(name) ?? [])));
      if (which === 'hand') {
        const look = () => tick(coach?.setHandVisible(isHandVisible()) ?? []);
        pollTimer = setInterval(look, HAND_POLL_MS);
        look();
      }
      return true;
    },
    hide,
    isShowing: () => card !== null,
    stop: hide,
  };
}
