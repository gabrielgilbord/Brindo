#!/usr/bin/env bash
# Copia de seguridad de la base de datos (formato custom de pg_dump, comprimido) y de los archivos subidos.
# Uso: DATABASE_URL=... ./scripts/backup.sh [carpeta_destino]
set -euo pipefail
DEST="${1:-backups}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
mkdir -p "$DEST"
pg_dump --format=custom --no-owner --no-privileges --file="$DEST/brindo-$STAMP.dump" "$DATABASE_URL"
if [ -d "${UPLOAD_DIR:-uploads}" ]; then tar -czf "$DEST/uploads-$STAMP.tar.gz" -C "$(dirname "${UPLOAD_DIR:-uploads}")" "$(basename "${UPLOAD_DIR:-uploads}")"; fi
# Conserva los últimos 14 días
find "$DEST" -name 'brindo-*.dump' -mtime +14 -delete || true
find "$DEST" -name 'uploads-*.tar.gz' -mtime +14 -delete || true
echo "Copia creada en $DEST (brindo-$STAMP.dump)"
