# Buli-Tipp — Deployment auf der gemeinsamen Hetzner-VM

Buli-Tipp läuft auf **derselben VM** wie das WM-Spiel (secret-squad,
tipp.dirkteu.de). Es gibt **keinen eigenen nginx/certbot** — der bestehende
nginx des secret-squad-Stacks terminiert TLS auch für `buli.dirkteu.de` und
proxied über das geteilte Docker-Netz `shared-web` auf den Buli-Container.

## 0. Voraussetzungen

- DNS-A-Record: `buli.dirkteu.de` → VM-IP (wie `tipp.dirkteu.de`)
- Neues Supabase-Projekt angelegt; `supabase/migrations/0001_buli_schema.sql`
  komplett im SQL-Editor ausgeführt
- `.env` aus `.env.example` mit den NEUEN Supabase-Keys erstellt

## 1. Einmalige Einrichtung auf der VM

```bash
# Repo klonen
cd /opt && git clone https://github.com/dirkteu/tippspiel-bundesliga.git buli-tipp && cd buli-tipp
cp .env.example .env && nano .env   # neue Supabase-Keys + ADMIN_PASSWORD

# Geteiltes Docker-Netz anlegen
docker network create shared-web || true

# secret-squad-nginx dem Netz hinzufügen:
# in /opt/secret-squad/docker-compose.yml beim nginx-Service ergänzen:
#     networks:
#       default: {}
#       shared-web: {}
# und ganz unten:
#     networks:
#       shared-web:
#         external: true

# Zertifikat für buli.dirkteu.de über den BESTEHENDEN certbot-Webroot holen
# (nginx-Server-Block aus Schritt 2 muss vorher aktiv sein, HTTP reicht):
cd /opt/secret-squad
docker compose run --rm certbot certonly --webroot -w /var/www/certbot \
  -d buli.dirkteu.de --email dirkteu@gmail.com --agree-tos --no-eff-email
```

## 2. nginx-Server-Block (in /opt/secret-squad/nginx/nginx.conf ergänzen)

Inhalt aus `deploy/nginx-buli-server-block.conf` in die bestehende
`nginx.conf` einfügen (innerhalb des `http {}`-Blocks; der HTTP-Teil vor der
Zertifikats-Ausstellung, der HTTPS-Teil danach). Danach:

```bash
cd /opt/secret-squad && docker compose restart nginx
```

## 3. Buli-Tipp starten / aktualisieren

```bash
cd /opt/buli-tipp
./deploy.sh          # baut + startet den web-Container im shared-web-Netz
```

## 4. Spielplan importieren (lokal oder auf der VM)

```bash
node scripts/import-buli-spielplan.mjs                 # 306 Spiele anlegen
node scripts/import-buli-spielplan.mjs --update-dates  # DFL-Terminierungen nachziehen
```

## Update-Deploy (Normalfall)

```bash
cd /opt/buli-tipp && git pull --ff-only && ./deploy.sh
```
