import { useEffect, useState } from "react";

/**
 * The page filling the whole screen, without the browser's bars: whether the browser can do
 * that at all (an iPhone's can't), whether it is so now, and a way to switch.
 */
export function useFullScreen() {
  const [active, setActive] = useState(() => document.fullscreenElement !== null);
  useEffect(() => {
    // Also left with Escape or the browser's own gesture, which only this event tells.
    const update = () => setActive(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  const toggle = () => {
    const switched = active
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    // A browser may refuse; the page then stays as it is.
    switched.catch(console.warn);
  };
  return { supported: document.fullscreenEnabled, active, toggle };
}
