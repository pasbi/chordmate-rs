import { useState, useEffect } from "react";
import startSpotifyOauthFlow, { canLogInHere } from "../spotifyoauth";

interface TokenResponse {
  accessToken: string | null;
  expiresInSeconds: number;
}

const WAIT_FOR_LOGIN_MS = 10000;
const RETRY_AFTER_ERROR_MS = 5000;
const REFRESH_MARGIN_MS = 5000;

/**
 * - `loading`: the first request has not completed yet.
 * - `ready`: `accessToken` is valid.
 * - `waitingForLogin`: nobody has logged in to Spotify yet, and this device can't (see
 *   canLogInHere).
 * - `serverUnreachable`: the last request to the backend failed; it is retried.
 */
export type AccessTokenStatus = "loading" | "ready" | "waitingForLogin" | "serverUnreachable";

export function useAccessToken() {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [status, setStatus] = useState<AccessTokenStatus>("loading");

  useEffect(() => {
    let timeout: number | undefined;
    let cancelled = false;

    const scheduleFetch = (delayMs: number) => {
      timeout = setTimeout(fetchToken, delayMs);
    };

    async function fetchToken() {
      try {
        const res = await fetch("/spotify");
        const data: TokenResponse = await res.json();
        if (cancelled) {
          return;
        }
        if (data.accessToken === null) {
          if (canLogInHere()) {
            await startSpotifyOauthFlow(window.location.href);
            return;
          }
          // Other devices wait until someone logs in where it's possible.
          setStatus("waitingForLogin");
          scheduleFetch(WAIT_FOR_LOGIN_MS);
          return;
        }
        setAccessToken(data.accessToken);
        setStatus("ready");
        scheduleFetch(Math.max(data.expiresInSeconds * 1000 - REFRESH_MARGIN_MS, 0));
      } catch (err) {
        console.error("Failed to fetch Spotify token", err);
        if (cancelled) {
          return;
        }
        setAccessToken(null);
        setStatus("serverUnreachable");
        scheduleFetch(RETRY_AFTER_ERROR_MS);
      }
    }

    fetchToken();
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, []);

  return { accessToken, status };
}
