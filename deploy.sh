#!/usr/bin/env bash
# =============================================================================
# deploy.sh — Buli-Tipp auf der gemeinsamen Hetzner-VM.
#
# TLS/nginx übernimmt der bestehende secret-squad-Stack (tipp.dirkteu.de);
# dieses Skript baut/startet nur den Buli-Tipp-web-Container im geteilten
# Docker-Netz "shared-web". Erst-Einrichtung: siehe deploy/DEPLOYMENT.md.
#
# Aufruf:
#   ./deploy.sh
# =============================================================================
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -f ".env" ]; then
  echo "❌ .env fehlt. Bitte aus .env.example anlegen und Production-Werte eintragen." >&2
  exit 1
fi

# Geteiltes Netz muss existieren (einmalig: docker network create shared-web)
if ! docker network inspect shared-web >/dev/null 2>&1; then
  echo "→ Lege externes Docker-Netz shared-web an …"
  docker network create shared-web
fi

docker compose build web
docker compose up -d web

echo ""
echo "✅ Fertig. Status:"
docker compose ps
