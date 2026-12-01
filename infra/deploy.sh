#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 || "$1" != ghcr.io/*:* || "$2" != ghcr.io/*:* ]]; then
  printf 'Expected the release image references for API and web.\n' >&2
  exit 2
fi
project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_dir"
umask 077
printf 'API_IMAGE=%s\nWEB_IMAGE=%s\n' "$1" "$2" > .deploy.env.next
compose=(docker compose --env-file .env --env-file .deploy.env.next)
"${compose[@]}" pull api migrate worker web
"${compose[@]}" up -d --wait postgres redis
"${compose[@]}" run --rm backup sh /scripts/backup.sh once
"${compose[@]}" run --rm migrate
"${compose[@]}" up -d --no-build --wait --wait-timeout 180 api web worker proxy backup
mv .deploy.env.next .deploy.env
