#!/usr/bin/env bash
# Publica en el contenedor de producción local la versión de main (o la referencia que se indique), sin tocar la copia
# de trabajo: la imagen se arma con `git archive`, así que lo que no esté en main no entra.
# Si existe proveedores-locales/Dockerfile, se agrega encima de la imagen (conectores propios de esta instalación).
# Uso: npm run publicar            (origin/main)
#      npm run publicar -- v0.2.0  (otra referencia)
set -euo pipefail
cd "$(dirname "$0")/.."

ref="${1:-origin/main}"
[ -f .env.produccion ] || { echo "Falta .env.produccion. Cópialo de .env.example y complétalo (ver README, «Producción local»)." >&2; exit 1; }
[ "$ref" = origin/main ] && git fetch -q origin main
commit="$(git rev-parse --short "$ref^{commit}")"

echo "Construyendo $ref ($commit)…"
git archive --format=tar "$ref" | docker build -q -t recetas:produccion-base --label "org.opencontainers.image.revision=$commit" - >/dev/null
if [ -f proveedores-locales/Dockerfile ]; then
  docker build -q -t recetas:produccion --build-arg BASE=recetas:produccion-base proveedores-locales >/dev/null
else
  docker tag recetas:produccion-base recetas:produccion
fi

docker compose -f docker-compose.produccion.yml up -d --remove-orphans
echo "Producción en $commit: http://localhost:${RECETAS_PRODUCCION_PUERTO:-3200}"
