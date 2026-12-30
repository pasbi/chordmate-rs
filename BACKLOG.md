# Backlog

Planned features and ideas, roughly in the order they are meant to be done.

## Next: ChordMate on the Raspberry Pi

Goal: ChordMate runs all the time on the Raspberry Pi, so that no PC has to run it. It is
reached at `https://chordmate.<own domain>` at home and, through the FRITZ!Box's WireGuard,
away from home. It stays off the public internet, so it needs no user accounts. Every device
sees the same songs (one database on the Pi). Offline reading comes later (step 6).

Considered and set aside: a native Android app (Tauri with Spotify's App Remote SDK) would
work without internet, but is weeks of work; manitu's shared hosting runs PHP per request and
may not allow a permanently running server, would need Postgres or a port to MySQL, and would
be public, so ChordMate would need a login.

### Facts (checked 2026-12)

- Raspberry Pi 4 Model B (Rev 1.5) with 8 GB, Raspberry Pi OS 64-bit (arm64): fine for
  Postgres, backend and Caddy.
- The domain `pakab.de` has its DNS at manitu (`dns01/dns02.manitu.net`), which has no Caddy
  module for the DNS challenge; `chordmate.pakab.de` is handed over to deSEC instead (step 3).
- FRITZ!OS 8.25 (WireGuard included), public IPv4 and IPv6. The FRITZ!Box's WireGuard uses
  its MyFRITZ! address, so a changing IPv4 address needs no separate dyndns service.

### 1. One address for everything — done

The frontend reaches the backend under its own address (nginx in production, Vite in
development); Caddy adds HTTPS on the Pi (`docker-compose.server.yml`, `caddy/`); the Spotify login
works from any HTTPS device; `scripts/deploy.sh` updates and starts it on the Pi. The
one-time setup steps are in the README ("Running on a server").

### 2. The Raspberry Pi — running

ChordMate runs on the Pi and is reached at home under `chordmate.pakab.de`. Backups stay
manual for now (`scripts/backup.sh`): the Pi runs from a WD Red SSD, not an SD card, so a
failure is unlikely. The nightly job below is set aside until that changes.

- Raspberry Pi OS Lite (64-bit), SSH, Docker with the compose plugin; a fixed address in the
  home network (address reservation in the FRITZ!Box).
- Clone the repository, `backend/.env` and `POSTGRES_PASSWORD` as on the PC, build the images
  on the Pi itself (no cross-building needed; the first Rust build takes a while).
- Move the data: `scripts/backup.sh` on the PC, restore on the Pi (command in backup.sh). From
  then on the Pi has the real data; the PC's database is only for development.
- Run detached instead of prod.sh's foreground mode: `docker compose --profile prod up -d`,
  started again after a reboot by the restart policy. A small `scripts/deploy.sh` for updates:
  `git pull`, then rebuild and restart.
- **Backups (set aside):** a nightly cron job runs backup.sh and keeps the last few dumps,
  also copied off the Pi (e.g. fetched by the PC, or to the manitu webspace).
- About half a day.

### 3. Name and HTTPS — done

`chordmate.pakab.de`, handed over from manitu to deSEC with two NS entries (deSEC's free
`dedyn.io` names were suspended); at deSEC an A record to herbert's address (192.168.0.13) and
the token for Caddy. The FRITZ!Box has the DNS rebind exception, Spotify the redirect address.

### 4. Away from home — installed, untested

WireGuard is set up; reaching ChordMate from outside the home network hasn't been tried yet.

- WireGuard in the FRITZ!Box (Internet → Permit Access → VPN (WireGuard)), one connection per
  device; the WireGuard app on tablet and phone, set up by scanning the FRITZ!Box's QR code.
- Split tunneling: only the home network goes through the tunnel, Spotify's traffic stays
  direct. Every device needs its own WireGuard app: a phone's VPN doesn't cover what it shares
  by tethering.
- Playback on the tablet is the same as at home: in its browser, or through its Spotify app.
- About an hour.

### 5. Friends (optional, only on request)

- Their own WireGuard connection each, restricted to the Pi.
- ChordMate has one Spotify login and no users: friends would play through the owner's
  account and share the songs. Spotify's development mode allows at most 5 users per app.
  Separate songs or Spotify accounts per person would need user accounts: a project of its
  own.

### 6. Offline reading (second priority)

- ChordMate becomes an installable web app (PWA, `vite-plugin-pwa`): a service worker keeps
  the app's own files, so it opens without a connection. Needs HTTPS (step 3).
- While online, all songs with their content are stored on the device (IndexedDB) and updated
  on every visit; the server stays the master copy.
- Offline, the song list and sheets come from the stored copy, with a note saying so;
  playback and editing are unavailable. Ask for persistent storage
  (`navigator.storage.persist()`), so that the browser doesn't clear it.
- Editing offline is left out: it would need rules for songs also changed elsewhere meanwhile.
- About half a day.

## Bookmark follow-ups

Bookmarks are implemented (see the README). Possible next step:

- Foot pedal support (page-turner pedals often send arrow keys or PageUp/PageDown, which
  collide with the seek shortcuts).

Decided against: a count-in before a jump, a repeat count or pause for A–B loops, and other
shift steps than 0.25 s. Placing A a little before a passage and B a little after it gives the
lead-in and the pause; the loop switch ends a loop; a bookmark further away is set anew.

## Section timestamps from LRCLIB

Spotify provides no labeled sections: Audio Analysis only had unlabeled sections and is
deprecated since November 2024, and synced lyrics are not in the public Web API.

[LRCLIB](https://lrclib.net) is a free, open database of synced lyrics (LRC) with a simple
API that looks up a track by artist, title and duration, all of which are known from
Spotify. Fuzzy-matching the sheet's lyric lines to the timed LRC lines would give each
`[Verse]` / `[Chorus]` header the time of its first lyric line.

Auto-scroll is implemented with such times, set by hand (long-press a heading while the song
plays); LRCLIB would pre-fill them.

- Only a suggestion the user confirms or adjusts; setting them by hand stays the fallback.
- Instrumental parts (intro, solo, outro) have no lyrics and need manual input.
- Repeated choruses must be matched in order; abbreviated sheets (“Chorus 2×”) match poorly.
- Opt-in, since it sends artist and title to a third party.
- Section times could also become bookmarks.

## Song quiz

- Songs from several playlists: choose more than one playlist, and a game draws its songs
  from all of them.
