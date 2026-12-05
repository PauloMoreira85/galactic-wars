#!/usr/bin/env bash
# Força um soft-reset do RUR AGORA: zera o round e semeia os bots + tech pré-pronta.
# Uso no droplet:  cd /root/galactic-wars && ./reset-rur.sh
set -euo pipefail
cd /root/galactic-wars
echo "==> Soft-reset do RUR (semeia bots e tech penúltimo nível)…"
docker compose exec -T app-rur node server/dist/reset-soft.js
echo "✅ RUR resetado. Abra https://rur.galacticwar.com.br — cada galáxia deve ter 2 bots."
