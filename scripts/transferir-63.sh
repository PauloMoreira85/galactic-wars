#!/usr/bin/env bash
# 6:3 → 7:3, exclusivamente. Sem argumentos, apenas consulta.
exec bash "$(dirname "$0")/transferir-sistema.sh" 63 "$@"
