import { useLayoutEffect, useRef } from "react";

/** Smaller than this, type can't be read across a table. */
const MIN_SCALE = 0.45;
/** Halvings of the range of sizes in search of the largest that fits: to within 2 %. */
const SEARCH_STEPS = 5;
/** Sizes are rounded to whole pixels, each on its own. */
const ROUNDING_PX = 1;

function holdsItsContent(box: HTMLElement) {
  return (
    box.scrollHeight <= box.clientHeight + ROUNDING_PX &&
    box.scrollWidth <= box.clientWidth + ROUNDING_PX
  );
}

/** The largest type size, as a share of the usual one, at which `box` holds `text`. */
function fittingScale(box: HTMLElement, text: HTMLElement) {
  const fitsAt = (scale: number) => {
    text.style.fontSize = `${scale}em`;
    return holdsItsContent(box);
  };
  if (fitsAt(1)) {
    return 1;
  }
  let fitting = MIN_SCALE;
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
 * Sets a text in smaller type until the box around it (its parent) holds all of it: nothing
 * of it is cut off or runs out of the box. For the element the returned ref is given to;
 * `text` is what it shows, to fit anew when that changes.
 */
export function useShrinkToFit<Text extends HTMLElement>(text: string) {
  const shown = useRef<Text>(null);
  useLayoutEffect(() => {
    const element = shown.current;
    const box = element?.parentElement;
    if (element === null || box === null || box === undefined) {
      return;
    }
    const fit = () => {
      element.style.fontSize = `${fittingScale(box, element)}em`;
    };
    fit();
    // The box changes with the screen and with what stands beside it.
    const resized = new ResizeObserver(fit);
    resized.observe(box);
    return () => resized.disconnect();
  }, [text]);
  return shown;
}
