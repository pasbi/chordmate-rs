# Chordmate

A web app for keeping chord sheets for your songs and playing along with them.
Each song has a chord/lyrics sheet, an attached Spotify track that plays in the
browser, and a BPM with a metronome.

## Features

- Song library: create, edit and delete songs (title, artist, album art, BPM).
- Chord sheets in [ChordPro](https://www.chordpro.org) (`[Am]Lyrics go [F]here`,
  `{c: Chorus}`), shown with each chord above its syllable. Chords above lyrics,
  as pasted from Ultimate Guitar, are converted on paste (undo once to keep the
  pasted text). Songs saved in the old format are converted with
  `npm run convert-songs` (in `chordmate/`; dry run unless `--apply` is given).
- Import from Ultimate Guitar with a bookmarklet (set up on the Import page): on a
  chords page, it opens ChordMate with the song converted, for a check before
  it is created. Chords written for a capo are transposed to match the
  recording, and the Spotify search opens with title and artist.
- Transposing a song's chords by semitones (in the song's ☰ menu, saved with the
  song), e.g. to match the recording. The sheet's source stays as written.
  Per song, black-key notes are named the common way (C♯, E♭, F♯, A♭, B♭; the
  default), with sharps only, or with flats only, also untransposed, so
  Ultimate Guitar's A# shows as B♭. Chords show ♯ and ♭ signs.
- Spotify search to link a song to a track; in-browser playback through the
  Spotify Web Playback SDK (requires Spotify Premium).
- Playback on another Spotify device instead: a tablet can show the sheet and
  remote-control the Spotify desktop app on the PC (see below).
- Seeking with the arrow keys (±1 s, with Ctrl ±10 s), metronome with tap tempo, and per-device font
  size and volume; the screen stays on while a song is open.
- Bookmarks to practice a passage: 🔖+ (or `B`) marks the current position, ↺ (or
  `R`) jumps back to the active bookmark and plays. Markers above the slider
  show the bookmarks, the active one in amber with its name. Clicking a marker
  (or choosing it in the ▾ menu) makes it active and moves there;
  right-clicking or long-pressing it (or ✎ in the ▾ menu) renames, shifts,
  plays or deletes it. A bookmark without a name shows its current time.
  A–B loop: with a bookmark active, ⇥ (or `E`) sets its loop end B at the
  current position (again to move it). Played from within the passage, playback
  returns to the bookmark at B, again and again; the slider's bar shows the
  passage in amber. The bookmark's editor shifts or removes B. The loop button
  (or `L`) switches the loop off to play on past B into the next section, and
  on again; choosing a bookmark or setting B starts with the loop on.
  Bookmarks belong to the song's current Spotify track: linking another track
  hides them, linking the old one again brings them back. With no bookmark
  active, ↺ returns to where Play was last pressed.
- Auto-scroll: the sheet follows the music. When playback starts with it off, an
  "Auto-scroll" button appears below the sheet for a few seconds; a ▶ at a
  heading also switches it on. Scrolling by hand switches it off and shows the
  button again; it is remembered per device. Tap "Anchor to 1:23" (the current
  time) beside a section heading as the section starts, or with the song paused
  there, to tie it to that moment; the sheet then glides from heading to
  heading. An anchored heading shows its time, which opens fine-tuning,
  anchoring anew and removing, and a ▶ on its left that plays from there. "Clear
  all anchors" in the ☰ menu (while editing) starts over. Without anchors, it
  scrolls in proportion to the song's progress. The section playing is
  highlighted, to show how well the sheet keeps up.
- Song list with search, sorting by date added, title, artist or last viewed
  (remembered per device; views count on every device) and grouping by artist.
  Each song shows when it was last viewed: today, yesterday, this week, last
  week, then 2 weeks ago, 3 months ago, 1 year ago.
- Light/dark theme following the system setting.

Planned features are described in [BACKLOG.md](BACKLOG.md).

## Song Quiz

A guessing game for one tablet in the middle of the table, at `/quiz` (e.g.
`https://<domain>/quiz`). Its pages are in German; the names used below are
English for what they show ("Runden" for rounds, …). It is a second page of
the same build and shares the
Spotify login, but shows nothing of ChordMate and has its own name and icon.

- Choose a playlist: search Spotify, pick one from your library ("Your
  playlists"), or paste a playlist's link into the search. Other users' public
  playlists work; playlists made by Spotify itself can't be read by apps and
  don't appear. Your private playlists are listed once the Spotify login has
  been done with this version or a later one. Several playlists can be
  chosen: a game then draws from the songs of all of them together, a song on
  more than one counting once.
- Songs play from a random position between 20 % and 60 % of their length, for
  5 to 30 seconds, as chosen. Asked are the title and the artist (four choices
  each, the wrong ones taken from the same songs) and the year. With the
  solution, the song plays from its beginning.
- Everyone has a buzzer at the tablet's edge. The choices lie between the
  buzzers from the start, readable from both sides, so that everyone can judge
  the question before buzzing. The first to buzz stops the song and has 7
  seconds to pick the title: 10 points right at the start of the song, falling
  to 5 at its end. A wrong answer costs 5 points and the player is out for this
  song, the wrong title is struck, and the song goes on for the others. Then
  every player guesses the artist (5 points) and the year (5 if exact, 4 if
  one year off, 2 if two, 1 if three to five), whether or not the title was
  named.
- The choices can be read before a question starts: the song (or the cover's
  sharpening) waits 0 to 10 seconds, as chosen, so that reading fastest
  doesn't decide who buzzes first.
- What cannot be buzzed for, a guess of the year, is given by everyone, one
  after the other. Guessing later is an advantage, as the earlier guesses can
  be watched (one year beside another's guess wins half of the time), so the
  order is drawn by chance each time.
- With "Questions" set to "Categories", each question asks one thing only,
  decided by a wheel a player spins, for at most 10 points: the song, the
  artist or the year from a snippet; the song from a moment of it (1 to 5
  seconds, as chosen, for 10 points; hearing three times as much leaves 7,
  ten times as much 4); a timeline of songs (below); or the album from its
  cover, which starts blurred and sharpens over 20 seconds (10 points at
  once, falling to 4). Covers are only taken from tracks on an artist's own
  album, not from singles or compilations, and a category the playlist can't
  fill (e.g. a timeline of songs that are all of the same year) is left off the
  wheel. Which categories are on the wheel can be chosen, down to a single
  one, which is asked every time. No song is asked twice while another
  would do. A round is a spin for each player.
  Everyone races: the first to buzz answers, a wrong answer costs 5 points and
  puts the player out for the question, and "Nobody knows" skips it. The year
  has no buzz: everyone guesses, and the nearest guess wins.
  - The timeline starts with one song and its year. Four more play one after
    the other; the first to buzz has 10 seconds to tap where on the timeline (a list,
    the oldest song on top)
    the song belongs (beside a song of the same year, either side is right).
    The first placement, a choice of two, is worth 1 point, then 2, 3 and 4.
    A wrong place costs as much as the right one would have earned, so a blind
    guess gains nothing; the song then goes where it belongs.
- Every game follows from a seed, shown on the start page and with the
  result: the same seed with the same playlists and settings gives
  the same game again. It is new for every game; type one, or open
  `/quiz?seed=<seed>`, to choose it. While a game runs, its seed is in the
  page's address. The order of guessing the year is not part of it. One
  more thing can differ: a round that is scored by release
  years (year, order) waits until its songs' years are looked up, and
  changes places with a later round if they aren't in yet. The years of
  those rounds are looked up first.
- Each player has a color: for their buzzer, for their name when it is their
  turn alone, and for the polka dots on the page's background meanwhile. Whoever scores with
  a question gets a show in their color with its solution (confetti,
  fireworks or soap bubbles, plain or made of emojis), and so does the winner with the result. A question that earns
  nobody anything gets rain instead.
- Never a scrolling page in a game: a page too tall for the screen is drawn
  smaller until it fits. A button in the page's head fills the whole screen.
- Players sit on both sides of the tablet, so only shows that look alike from
  every side are played (from the middle outward, from the rim inward, or in
  place); a game of one player also has those with an up and a down.
  `/quiz?effekte` plays every show at a tap.
- The year is when the song first came out, looked up at
  [MusicBrainz](https://musicbrainz.org) and kept in the database; Spotify only
  knows the date of the release a track is on, which for a remaster or a
  best-of album is years later. It is looked up by the track's ISRC code and
  by title and artist, and the earliest year found counts. The lookups run
  during the game, a few songs ahead; MusicBrainz is often busy and a song can
  take several seconds. Where it knows nothing, or doesn't answer in time, the
  album's year is used.
- Music plays in the browser or on another Spotify device, chosen on the start
  page. The Spotify app on that device shows the song's title, so keep it out
  of sight.

## Architecture

| Directory    | What                                                                         |
|--------------|------------------------------------------------------------------------------|
| `backend/`   | Rust service (axum + juniper) exposing a GraphQL API on port 3000            |
| `chordmate/` | React + TypeScript frontend (Vite, Apollo Client, Tailwind, TipTap)          |
| `backend/migrations/` | PostgreSQL schema migrations, applied with refinery                 |

The backend serves:

- `/graphql` – GraphQL endpoint (queries: `songs`, `song`, `bookmarks`,
  `searchSpotifyTracks`, `releaseYears`; mutations: `addSong`, `deleteSong`, `updateSongContent`,
  `updateSongTrack`, `updateSongMeta`, `addBookmark`, `updateBookmark`,
  `deleteBookmark`)
- `/graphiql`, `/playground` – interactive GraphQL explorers
- `/spotify`, `/callback` – Spotify OAuth configuration and redirect target

The frontend reaches the backend under its own address (`/graphql`, `/spotify`,
`/callback`): in production the frontend's nginx forwards these paths to the
backend, in development Vite does.

## Configuration

### Root `.env` (used by `docker compose`)

```
POSTGRES_PASSWORD=...
PGADMIN_DEFAULT_EMAIL=...
PGADMIN_DEFAULT_PASSWORD=...
```

### `backend/.env`

The backend needs Spotify app credentials. Create an app in the
[Spotify developer dashboard](https://developer.spotify.com/dashboard) and add
the backend's `/callback` URL as a redirect URI. Spotify accepts plain HTTP only
for loopback IP addresses, and rejects `localhost`, so use `127.0.0.1`:

```
SPOTIFY_CLIENT_ID=...
SPOTIFY_CLIENT_SECRET=...
SPOTIFY_REDIRECT_URI=http://127.0.0.1:3000/callback
```

Optionally, `MUSICBRAINZ_USER_AGENT` names the program and a way to reach you
in the song quiz's requests to MusicBrainz, as its rules ask for, e.g.
`MyQuiz/1.0 ( me@example.org )`. Without it, a generic name is sent.

### Spotify login

The backend holds a single Spotify login that all devices share. Log in once
from a browser on the machine running the backend, or from any device when
ChordMate is served over HTTPS (on a server, below); other devices then pick up
the token automatically. The refresh token is stored in
the database, so the login survives backend restarts.

### Playing on another device

In the ☰ menu on a song page, *Play on* lists your Spotify devices. Choose e.g. the
Spotify desktop app on the PC to use a tablet without audio output as display
and remote control; the choice is remembered per device. Switching devices
moves the current playback along. The desktop app has to be running and logged
in with the same Spotify account.

*This device* plays in the browser itself. That needs DRM, which browsers only
offer on HTTPS pages (or `localhost`). On plain-http pages, and on a phone or
tablet whose browser fails to start Spotify's player, *This device* is the
Spotify app on that device instead, found by its device type. It has to be open
to be listed; until then, the player asks to open it. Phones and tablets start
sound only after a tap, so a song may need a tap on Play there.

## Running on a server

ChordMate can run permanently on a server at home (e.g. a Raspberry Pi with a
64-bit OS), so that no PC has to run it, with HTTPS at a name of your own
domain such as `https://chordmate.pakab.de`: reachable at home and, through the
router's VPN (e.g. the FRITZ!Box's WireGuard), away from home, but not from the
internet. `docker-compose.server.yml` adds Caddy for HTTPS; the Let's Encrypt
certificate comes through a DNS challenge at deSEC (see `caddy/Caddyfile`).

Once:

1. **Fixed address** for the server in the home network (e.g. in the
   FRITZ!Box: the server's entry under Heimnetz → Netzwerk, *always assign the
   same IPv4 address*).
2. **deSEC:** an account at desec.io, the name (e.g. `chordmate.pakab.de`) as
   a domain there with an A record → the server's home address (subname
   empty), and an API token.
3. **The domain's DNS host** hands the name over to deSEC: two NS entries for
   `chordmate` in the zone of `pakab.de`, to `ns1.desec.io.` and
   `ns2.desec.org.`. Only additions; existing entries stay as they are.
4. **Router:** the name as exception of its DNS rebind protection (FRITZ!Box:
   Heimnetz → Netzwerk → Netzwerkeinstellungen), since it points to a home
   address.
5. **Spotify dashboard:** `https://<the name>/callback` as additional redirect
   URI.
6. **On the server:** Docker with the compose plugin, this repository, and:
   - root `.env`: `POSTGRES_PASSWORD`, plus `CHORDMATE_DOMAIN=<the name>` and
     `DESEC_TOKEN=...`
   - `backend/.env`: `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` (the
     redirect URI is set by `docker-compose.server.yml`).
7. **Data:** `scripts/backup.sh` on the PC, then restore on the server
   (command in `backup.sh`).

Then, and after every update: `scripts/deploy.sh`. It pulls the latest
commit and starts everything in the background; the containers restart by
themselves, also after a reboot. Log in to Spotify once at the HTTPS address.

Database settings are passed as command-line flags or environment variables:

| Flag            | Env var          |
|-----------------|------------------|
| `--db-host`     | `DB_HOST`        |
| `--db-port`     | `DB_PORT`        |
| `--db-name`     | `DB_NAME`        |
| `--db-user`     | `DB_USER`        |
| `--db-password` | `DB_PASSWORD`    |
| `--port`        | `CHORDMATE_PORT` |
| `--log-level`   | –                |

## Development

Requirements: Docker (with compose), Rust, and Node.js 20 (see `chordmate/.nvmrc`).

```bash
scripts/dev.sh
```

starts PostgreSQL (port 5432, this PC only) and pgAdmin (http://localhost:15080) in Docker,
applies the migrations, and runs the backend (port 3000) and the Vite dev server
(port 5173, also reachable from other devices on the network). Press `r` to
rebuild and restart the backend, `q` or Ctrl+C to stop everything. While it
runs, the PC doesn't go to sleep (`systemd-inhibit`).

To run the parts by hand instead: `docker compose --profile dev up`, then in
`backend/` `cargo run --bin migrate -- <db flags>` and
`cargo run --bin chordmate -- <db flags> --port 3000`, and in `chordmate/`
`npm run dev -- --host`.

### Backups

```bash
scripts/backup.sh
```

dumps the running database to `chordmate-<date>-<time>.dump`,
without the Spotify login. The restore command is in the script's header.

### Frontend scripts

| Command          | Purpose                    |
|------------------|----------------------------|
| `npm run dev`    | Dev server with hot reload |
| `npm run build`  | Type-check and build       |
| `npm run lint`   | ESLint                     |
| `npm test`       | Vitest unit tests          |

## Production

Builds and starts the database, backend and an nginx-served frontend, shows
their logs, and keeps the PC from sleeping. New migrations are applied before
the backend starts. Ctrl+C removes the containers; the database volume stays:

```bash
scripts/prod.sh
```

The app is then available at http://localhost:8080 (backend on port 3000).

### One database for dev and prod

Dev and prod share their data, and therefore one PostgreSQL container,
`chordmate-database`: two servers on one data directory would corrupt it. Its
fixed name makes Docker refuse a second one, also when started by hand. Each
script removes the database when it stops only if the other setup doesn't use
it. The two setups still can't run at the same time, since both backends use
port 3000.

## Keyboard shortcuts

Outside of edit mode, on a song page:

| Key                 | Action                                  |
|---------------------|-----------------------------------------|
| Space               | Play / pause                            |
| ← / →               | Seek 1 s back / forward                 |
| Ctrl + ← / Ctrl + → | Seek 10 s back / forward                |
| B                   | Add a bookmark here                     |
| E                   | Set the active bookmark's loop end here |
| R                   | Back to the active bookmark             |
| L                   | Loop on / off                           |
| ↑ / ↓               | Scroll the chord sheet                  |
| Esc                 | Close a dialog or popover               |

Adding songs and editing:

| Key              | Action                                       |
|------------------|----------------------------------------------|
| Enter / Ctrl + S | Import page: create the song                 |
| Enter            | Spotify search: pick the highlighted track   |
| ↑ / ↓            | Spotify search: move the highlight           |
| Ctrl + S         | Edit mode: save and finish editing           |
