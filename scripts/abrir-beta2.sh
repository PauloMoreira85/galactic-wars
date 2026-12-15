#!/usr/bin/env bash
# Rodar no Droplet, após instalar a versão nova. Sem argumentos: só confere.
set -euo pipefail
cd "$(dirname "$0")/.."
case "$#:${1:-}" in
  0:|1:--abrir-beta2) ;;
  *) echo 'Uso: bash scripts/abrir-beta2.sh [--abrir-beta2]' >&2; exit 2 ;;
esac

# Reconhecer apenas o arquivo temporário criado para o fim do Beta 1.
override=docker-compose.override.yml
archive=docker-compose.override.beta1-1525.bak
expected=$(printf '# GW fim do Beta 15-12-2026\nservices:\n  app:\n    environment:\n      ROUND_TICKS: "1525"')
if [[ -L "$override" || ! -f "$override" || "$(cat "$override")" != "$expected" || -e "$archive" || -L "$archive" ]]; then
  echo 'O ajuste de encerramento do Beta 1 não confere ou já foi arquivado. Nada alterado.' >&2
  exit 1
fi
docker compose -f docker-compose.yml config --quiet
docker compose exec -T app node server/dist/open-beta2.js
if [[ $# == 0 ]]; then exit 0; fi

# Não interromper o serviço antes da abertura ou depois do fim das inscrições.
now=$(date -u +%s)
if (( now < $(date -u -d '2026-12-15 17:00 UTC' +%s) || now >= $(date -u -d '2026-12-22 17:00 UTC' +%s) )); then
  echo 'Fora da semana de inscrições do Beta 2. Nada alterado.' >&2
  exit 1
fi
# Congelar os escritores antes do backup. Só o app principal é interrompido.
trap 'docker compose up -d --no-deps --no-build app' EXIT
docker compose stop app
docker compose run --rm --no-deps -T app node server/dist/open-beta2.js --abrir-beta2
mv -n -- "$override" "$archive"
test ! -e "$override"
docker compose up -d --no-deps --no-build app
trap - EXIT
docker compose exec -T app node --input-type=module -e '
  import assert from "node:assert/strict";
  import {PrismaClient} from "@prisma/client";
  import {BETA2_START} from "./server/dist/game/beta2.js";
  let meta;
  for(let i=0;i<45;i++) {
    try {meta=await (await fetch("http://127.0.0.1:3001/api/meta",{signal:AbortSignal.timeout(2000)})).json(); break;}
    catch {await new Promise(resolve=>setTimeout(resolve,1000));}
  }
  assert(meta?.roundTicks===2400 && !meta.dailySchedule && meta.tickIntervalSeconds===3600);
  const db=new PrismaClient();
  const state=await db.gameState.findUniqueOrThrow({where:{id:1}});
  await db.$disconnect();
  assert.equal(state.tickNumber,0);
  assert.equal(state.roundStartAt?.getTime(),BETA2_START);
  console.log("Conferido. Inscrições abertas, tick zero e limite de 2400 ticks.");
'
