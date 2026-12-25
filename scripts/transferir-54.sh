#!/usr/bin/env bash
# 5:4 → primeira vaga entre 6:3, 6:4 e 6:5.
exec bash "$(dirname "$0")/transferir-sistema.sh" 54 "$@"
