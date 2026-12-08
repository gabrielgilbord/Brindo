#!/usr/bin/env bash
# Restaura una copia sobre una base de datos VACÍA. Uso: DATABASE_URL=... ./scripts/restore.sh backups/brindo-AAAAMMDD-HHMMSS.dump
set -euo pipefail
FILE="$1"
read -r -p "Se restaurará $FILE sobre $DATABASE_URL. ¿Seguro? (escribe SI) " ok
[ "$ok" = "SI" ] || { echo "Cancelado"; exit 1; }
pg_restore --no-owner --no-privileges --clean --if-exists --dbname="$DATABASE_URL" "$FILE"
echo "Restauración completada. Arranca la app: aplicará migraciones pendientes si las hay."
