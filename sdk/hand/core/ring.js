// The hold ring: a ring around the hand marker that fills while a pinch is
// kept, so the player sees how long to keep it before it counts as a hold.
// Pure: it makes the ring's inline styles from the hand's values.

/** The ring's color: the same amber as the held marker. */
export const RING_COLOR = '#ffd166';
/** How much bigger than the marker the ring is, in px, on each side. */
export const RING_MARGIN = 9;
/** The ring's thickness in px. */
export const RING_THICKNESS = 4;

/** The marker's size in px for each grip, as in markerStyle(). */
const MARKER_SIZE = { open: 28, pinched: 22, held: 34 };

/**
 * The ring's inline styles. It shows while the fingers are pinched and not yet held, and fills clockwise from the top.
 * @param {{ visible: boolean, point: { x: number, y: number } | null, grip: 'open' | 'pinched' | 'held', hold: number, width: number, height: number }} input
 *   hold: 0..1, from the hand's state. width and height: the screen size in px.
 * @returns {Record<string, string>} CSS properties for element.style
 */
export function ringStyle({ visible, point, grip, hold, width, height }) {
  const size = (MARKER_SIZE[grip] ?? MARKER_SIZE.open) + 2 * RING_MARGIN;
  const shown = visible && point !== null && grip === 'pinched';
  const degrees = Math.round(Math.min(1, Math.max(0, hold)) * 360);
  const mask = `radial-gradient(farthest-side, transparent calc(100% - ${RING_THICKNESS}px), #000 calc(100% - ${RING_THICKNESS - 0.5}px))`;
  const style = {
    width: `${size}px`,
    height: `${size}px`,
    // A faint full ring, with the filled part in amber, so the end of the hold can be seen coming.
    background: `conic-gradient(${RING_COLOR} ${degrees}deg, rgba(255, 255, 255, 0.35) ${degrees}deg)`,
    mask,
    webkitMask: mask,
    opacity: shown ? '1' : '0',
  };
  if (shown) {
    style.transform = `translate(${(point.x * width - size / 2).toFixed(1)}px, ${(point.y * height - size / 2).toFixed(1)}px)`;
  }
  return style;
}
