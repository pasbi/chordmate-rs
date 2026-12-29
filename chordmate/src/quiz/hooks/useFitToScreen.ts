import { useLayoutEffect, useRef } from "react";

/** Below this a page is too small to read and tap, and scrolls instead. */
const MIN_ZOOM = 0.5;
/** Halvings of the range of zooms in search of the largest that fits: to within a percent. */
const SEARCH_STEPS = 6;
/** Sizes are rounded to whole pixels, each on its own. */
const ROUNDING_PX = 1;

function holdsItsContent(box: HTMLElement) {
  return (
    box.scrollHeight <= box.clientHeight + ROUNDING_PX &&
    box.scrollWidth <= box.clientWidth + ROUNDING_PX
  );
}

/** The largest zoom, at most 1, at which `box` holds `content`; MIN_ZOOM if none does. */
function fittingZoom(box: HTMLElement, content: HTMLElement) {
  const fitsAt = (zoom: number) => {
    content.style.zoom = String(zoom);
    return holdsItsContent(box);
  };
  if (fitsAt(1)) {
    return 1;
  }
  if (!fitsAt(MIN_ZOOM)) {
    return MIN_ZOOM;
  }
  let fitting = MIN_ZOOM;
  let tooLarge = 1;
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const between = (fitting + tooLarge) / 2;
    if (fitsAt(between)) {
      fitting = between;
    } else {
      tooLarge = between;
    }
  }
  return fitting;
}

/**
 * Keeps a page within the screen: whenever `content` is larger than `box`, which would make
 * the box scroll, all of the content is drawn smaller until it fits. A page that the browser's
 * own zoom has made too large comes back to the screen's size the same way. Only below
 * MIN_ZOOM does the box scroll after all.
 */
export function useFitToScreen<Box extends HTMLElement, Content extends HTMLElement>(
  enabled: boolean
) {
  const box = useRef<Box>(null);
  const content = useRef<Content>(null);
  useLayoutEffect(() => {
    const outer = box.current;
    const inner = content.current;
    if (!enabled || outer === null || inner === null) {
      return;
    }
    const fit = () => {
      inner.style.zoom = String(fittingZoom(outer, inner));
    };
    fit();
    // The screen, the browser's zoom or a loaded picture change the sizes; a new question
    // changes the page, which a mutation observer reports before the page is drawn.
    const resized = new ResizeObserver(fit);
    resized.observe(outer);
    resized.observe(inner);
    const changed = new MutationObserver(fit);
    changed.observe(inner, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => {
      resized.disconnect();
      changed.disconnect();
      inner.style.zoom = "";
    };
  }, [enabled]);
  return { box, content };
}
