#!/usr/bin/env bash
# On the server running ChordMate permanently: updates it to the latest commit and (re)starts it in
# the background, with HTTPS through Caddy (docker-compose.server.yml). The containers restart by themselves, also
# after a reboot, so this is only needed after an update. Shows the last log lines at the end.
#
# The root .env needs POSTGRES_PASSWORD, CHORDMATE_DOMAIN and DESEC_TOKEN;
# backend/.env the Spotify app's SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET (see README).
set -euo pipefail
cd "$(dirname "$0")/.."

for variable in POSTGRES_PASSWORD CHORDMATE_DOMAIN DESEC_TOKEN; do
  if ! grep -q "^${variable}=." .env 2> /dev/null; then
    echo "$variable is missing in .env (see docker-compose.server.yml)." >&2
    exit 1
  fi
done

git pull --ff-only

compose=(docker compose -f docker-compose.yml -f docker-compose.server.yml --profile prod)
# --remove-orphans: containers of services no longer in the compose files go first.
"${compose[@]}" up --build --detach --wait --remove-orphans
"${compose[@]}" logs --tail 20 caddy backend
echo "ChordMate runs at https://$(grep '^CHORDMATE_DOMAIN=' .env | cut -d= -f2-)"
