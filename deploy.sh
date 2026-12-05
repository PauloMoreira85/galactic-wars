#!/usr/bin/env bash
# Deploy do Galactic Wars no droplet — 1 comando só.
# Uso no droplet:  cd /root/galactic-wars && ./deploy.sh
# (1ª vez:  chmod +x deploy.sh)
#
# Puxa a branch de deploy, rebuilda e sobe. As migrations rodam sozinhas no
# start do container (CMD faz prisma migrate deploy). Mostra o status no fim.
set -euo pipefail

BRANCH="${1:-fix-regras-jogo}"   # troque o default quando mesclar pra main
DIR="/root/galactic-wars"

cd "$DIR"
echo "==> Atualizando código (branch $BRANCH)…"
git fetch origin
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "==> Último commit:"
git log --oneline -1

echo "==> Rebuild + up (sem cache pra garantir que pega o código novo)…"
docker compose build --no-cache app app-rur
docker compose up -d

echo "==> Status:"
docker compose ps

echo "==> Migrations aplicadas no RUR (últimas linhas):"
docker compose logs --tail=40 app-rur | grep -iE "migration|applied|error" || true

echo "✅ Deploy concluído. Rode ./reset-rur.sh se quiser semear os bots agora."
