import { useEffect, useState } from "react";

/**
 * Whether what just appeared takes a touch yet: not for its first `delayMs`. Answers appear
 * under the finger that just buzzed; one that bounces, or comes down a second time in the heat
 * of it, would choose one unread.
 */
export function useArmedAfter(delayMs: number) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);
  return armed;
}
