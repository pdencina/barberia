#!/bin/bash
# Vercel: exit 1 = compilar, exit 0 = saltar (ahorra minutos de build).
# Solo se compila producción (main) y ramas que empiezan con preview/.
BR="$VERCEL_GIT_COMMIT_REF"
if [ "$VERCEL_ENV" = "production" ] || [ "$BR" = "main" ] || [[ "$BR" == preview/* ]]; then
  echo "Compilando $BR"; exit 1
fi
echo "Se salta el build de $BR (usar una rama preview/... para probar)"; exit 0
