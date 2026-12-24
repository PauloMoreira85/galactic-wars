#!/usr/bin/env bash
# O arquivo local roda na imagem já instalada. Não reconstrói nem atualiza o jogo.
set -euo pipefail
cd "$(dirname "$0")/.."
preview() {
  docker compose exec -T -w /app/scripts app node --input-type=module - "$@" < scripts/transferir-54.mjs
}
if [[ $# == 0 ]]; then
  preview
  exit 0
fi
if [[ $# != 2 || "$1" != --aplicar || ! "${2:-}" =~ ^[0-9a-f]{16}$ ]]; then
  echo "Primeiro rode bash scripts/transferir-54.sh" >&2
  exit 1
fi
preview --conferir "$2"
# Só o Clássico precisa parar para que o motor não grave coordenadas antigas.
trap 'docker compose start app' EXIT
docker compose stop app
docker compose run --rm --no-deps -T -w /app/scripts app node --input-type=module - --aplicar "$2" < scripts/transferir-54.mjs
