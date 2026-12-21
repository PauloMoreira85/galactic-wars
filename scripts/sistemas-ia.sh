#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $# == 0 ]]; then
  docker compose exec -T app node server/dist/create-bot-systems.js
  exit 0
fi
if [[ $# != 2 || "$1" != --aplicar || ! "${2:-}" =~ ^[a-f0-9]{16}$ ]]; then
  echo 'Gere a prévia com bash scripts/sistemas-ia.sh' >&2
  exit 1
fi
docker compose exec -T app node server/dist/create-bot-systems.js --conferir "$2"
# Interromper apenas os escritores do Clássico, após verificar a prévia.
trap 'docker compose up -d --no-deps --no-build app' EXIT
docker compose stop app
docker compose run --rm --no-deps -T app node server/dist/create-bot-systems.js --aplicar "$2"
