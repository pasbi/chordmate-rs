import { useEffect, useRef, useState } from "react";

/**
 * Time to read a question's choices before it starts: whoever reads fastest shouldn't win by
 * that alone. `readThen` starts the question after `readingMs` (at once if that is 0);
 * `reading` says whether it is still held back.
 */
export function useReadingTime(readingMs: number) {
  const [reading, setReading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
      }
    },
    []
  );
  const readThen = (start: () => void) => {
    if (readingMs <= 0) {
      start();
      return;
    }
    setReading(true);
    timer.current = setTimeout(() => {
      setReading(false);
      start();
    }, readingMs);
  };
  return { reading, readThen };
}
