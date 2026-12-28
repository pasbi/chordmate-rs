const LOOPBACK_HOSTNAMES = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Spotify only accepts redirect addresses with HTTPS, or plain HTTP on loopback addresses. So the
 * login can start on any device where ChordMate is served over HTTPS (on a server), and
 * otherwise only in a browser on the machine running the backend. Other devices use the token
 * obtained there.
 */
export function canLogInHere() {
  return (
    window.location.protocol === "https:" || LOOPBACK_HOSTNAMES.includes(window.location.hostname)
  );
}

export default async function startSpotifyOauthFlow(currentPath: string) {
  if (!canLogInHere()) {
    console.warn("Spotify login required. Log in where ChordMate is served over HTTPS.");
    return;
  }

  const spotifyApi = await fetch("/spotify").then((res) => res.json());

  const scope = encodeURIComponent(
    // The playlist scopes let the song quiz list the user's private playlists too.
    "streaming user-read-private user-read-email user-modify-playback-state user-read-playback-state playlist-read-private playlist-read-collaborative"
  );

  const state = encodeURIComponent(currentPath);
  const authUrl = `https://accounts.spotify.com/authorize?client_id=${spotifyApi.clientId}&response_type=code&redirect_uri=${spotifyApi.redirectUri}&scope=${scope}&state=${state}`;
  window.location.href = authUrl;
}
