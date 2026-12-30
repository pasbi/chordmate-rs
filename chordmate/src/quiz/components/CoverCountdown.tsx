import { useEffect, useState } from "react";
import { COVER_REVEAL_MS, coverPoints } from "../lib/categories";

/**
 * How a cover sharpens over its time: quickly at first and ever more slowly, the blur falling
 * with the square of the time left ("ease-out quad"). Evenly, it looked the same blur for most
 * of the time and came clear all at once, since the eye makes out a picture only once the blur
 * is small.
 */
const COVER_SHARPENING = "cubic-bezier(0.5, 1, 0.89, 1)";

/** How often the points a cover is still worth are shown anew. */
const COVER_TICK_MS = 200;

/**
 * An album cover that sharpens from a blur, with a bar under it that runs down with the points
 * the album is still worth. Starts `elapsedBeforeMs` into the sharpening.
 */
export function CoverCountdown({
  coverUrl,
  elapsedBeforeMs,
}: {
  coverUrl: string;
  elapsedBeforeMs: number;
}) {
  const [elapsedMs, setElapsedMs] = useState(elapsedBeforeMs);
  useEffect(() => {
    const shownAt = performance.now();
    const timer = setInterval(() => {
      const elapsed = elapsedBeforeMs + performance.now() - shownAt;
      setElapsedMs(elapsed);
      if (elapsed >= COVER_REVEAL_MS) {
        clearInterval(timer);
      }
    }, COVER_TICK_MS);
    return () => clearInterval(timer);
  }, [elapsedBeforeMs]);
  const animation = (name: string, easing: string) => ({
    animation: `${name} ${COVER_REVEAL_MS}ms ${easing} forwards`,
    animationDelay: `${-elapsedBeforeMs}ms`,
  });
  return (
    <div className="flex flex-col gap-3">
      {/* A container, so that the blur can be measured by the cover's width (see quiz.css). */}
      <div className="@container aspect-square rounded-2xl overflow-hidden bg-indigo-900">
        <img
          src={coverUrl}
          alt=""
          className="w-full h-full object-contain"
          style={animation("cover-reveal", COVER_SHARPENING)}
        />
      </div>
      <div className="flex items-center gap-3">
        <div className="flex-1 h-3 rounded-full overflow-hidden bg-indigo-900">
          <div
            className="h-full rounded-full bg-fuchsia-400"
            style={animation("cover-countdown", "linear")}
          />
        </div>
        <span className="w-24 text-right font-bold tabular-nums">
          {coverPoints(elapsedMs)} Punkte
        </span>
      </div>
      <p className="text-sm text-center text-indigo-300">
        {elapsedMs >= COVER_REVEAL_MS ? "Schärfer wird es nicht." : "Wird schärfer…"}
      </p>
    </div>
  );
}
