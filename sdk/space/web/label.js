// The aiming label on the screen: a small plate of text under the aiming ring
// or the hand marker. Browser code. It is a text hint on top of the canvas,
// so it ignores touches, and the screen reader gets the same information
// from the hints the space already announces.

const GAP_PX = 30;
const EDGE_PX = 8;

/**
 * @param {HTMLElement} container  The space's container. It must be positioned, or be document.body.
 * @returns {{ set: (text: string, x: number, y: number) => void, dispose: () => void }}
 */
export function createLabel(container) {
  const element = document.createElement('div');
  element.className = 'tv-space-label';
  element.setAttribute('aria-hidden', 'true');
  Object.assign(element.style, {
    position: container === document.body ? 'fixed' : 'absolute',
    left: '0',
    top: '0',
    zIndex: '15',
    maxWidth: 'calc(100% - 16px)',
    boxSizing: 'border-box',
    padding: '6px 12px',
    borderRadius: '8px',
    background: 'rgba(0, 0, 0, 0.78)',
    color: '#ffffff',
    font: '16px/1.3 system-ui, sans-serif',
    textAlign: 'center',
    pointerEvents: 'none',
    userSelect: 'none',
    visibility: 'hidden',
  });
  container.append(element);
  let shown = '';

  return {
    /**
     * @param {string} text  The label, or '' to hide it.
     * @param {number} x  The aiming point's x in px from the container's left.
     * @param {number} y  The aiming point's y in px from the container's top.
     */
    set(text, x, y) {
      if (text !== shown) {
        element.textContent = text;
        element.style.visibility = text === '' ? 'hidden' : 'visible';
        shown = text;
      }
      if (text === '') return;
      const width = element.offsetWidth;
      const room = container === document.body ? window.innerWidth : container.clientWidth;
      const left = Math.min(Math.max(x - width / 2, EDGE_PX), Math.max(EDGE_PX, room - width - EDGE_PX));
      element.style.transform = `translate(${left.toFixed(0)}px, ${(y + GAP_PX).toFixed(0)}px)`;
    },
    dispose() {
      element.remove();
    },
  };
}
