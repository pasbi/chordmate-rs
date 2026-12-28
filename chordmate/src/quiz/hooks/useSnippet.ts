import { useCallback, useEffect, useRef, useState } from "react";
import type { Playback } from "../../hooks/usePlayback";
import { describeSpotifyFailure, playsTrack } from "../../lib/spotifyApi";

/** A snippet that hasn't started playing by then has failed, e.g. on a device that went away. */
const START_TIMEOUT_MS = 15000;

export type SnippetStatus = "idle" | "starting" | "playing" | "ended" | "failed";
/** How a snippet's playing ended: played to its end, replaced or canceled, or failed. */
export type SnippetResult = "ended" | "superseded" | "failed";

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Plays a passage of a track and pauses at its end. Spotify's own 30-second previews aren't
 * available to apps like this one, so the passage is played from the full track.
 */
export function useSnippet(playback: Playback | null) {
  const [status, setStatus] = useState<SnippetStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  // Counts the snippets started: a newer one, or cancel(), ends the wait of an older one.
  const latestRun = useRef(0);

  const cancel = useCallback(() => {
    latestRun.current += 1;
    setStatus("idle");
    setError(null);
  }, []);

  const play = useCallback(
    async (trackUri: string, startMs: number, lengthMs: number): Promise<SnippetResult> => {
      if (playback === null) {
        return "failed";
      }
      latestRun.current += 1;
      const run = latestRun.current;
      const superseded = () => latestRun.current !== run;
      setStatus("starting");
      setError(null);
      try {
        await playback.play(trackUri, startMs);
        // The device reports the previous track for a moment; wait until it plays this one.
        const startedAt = performance.now();
        let position: number | null = null;
        while (position === null) {
          await delay(playback.pollIntervalMs / 2);
          if (superseded()) {
            return "superseded";
          }
          const state = await playback.currentState();
          if (playsTrack(state, trackUri, null) && state !== null && !state.paused) {
            position = state.position;
          } else if (performance.now() - startedAt > START_TIMEOUT_MS) {
            throw new Error("Der Song hat nicht angefangen zu spielen.");
          }
        }
        if (superseded()) {
          return "superseded";
        }
        setStatus("playing");
        await delay(Math.max(startMs + lengthMs - position, 0));
        if (superseded()) {
          return "superseded";
        }
        await playback.pause();
        setStatus("ended");
        return "ended";
      } catch (err) {
        console.error(err);
        if (superseded()) {
          return "superseded";
        }
        setStatus("failed");
        setError(describeSpotifyFailure(err));
        return "failed";
      }
    },
    [playback]
  );

  // Leaving the page's game (unmount) must not pause something started later.
  useEffect(() => () => void (latestRun.current += 1), []);

  return { status, error, play, cancel };
}

export type Snippet = ReturnType<typeof useSnippet>;
