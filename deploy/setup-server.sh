#!/usr/bin/env bash
# One-time server setup, run as root from /opt/besta/app:  sudo bash deploy/setup-server.sh
# Creates the database, the base env file, the systemd service, Caddy config, backups cron,
# and lets the besta user restart the app. Safe to run again: it skips what already exists.
set -euo pipefail
APP=/opt/besta/app
ENVF=/etc/besta/env

# 1. Database and base env (passwords are generated here and never printed)
mkdir -p /etc/besta
if [ ! -f "$ENVF" ]; then
  PW=$(openssl rand -hex 16)
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE USER besta WITH PASSWORD '$PW'" -c "CREATE DATABASE besta OWNER besta"
  {
    echo "DATABASE_URL=postgresql://besta:${PW}@127.0.0.1:5432/besta"
    echo "SESSION_SECRET=$(openssl rand -hex 32)"
    echo "SITE_URL=https://bestafashion.in"
  } > "$ENVF"
fi
chown root:besta "$ENVF"; chmod 640 "$ENVF"

# 2. Small-memory PostgreSQL settings for the 1 GB server
CONF=$(sudo -u postgres psql -tAc "SHOW config_file")
grep -q "besta-tuning" "$CONF" || cat >> "$CONF" <<'PG'
# besta-tuning
shared_buffers = 96MB
work_mem = 4MB
maintenance_work_mem = 32MB
effective_cache_size = 256MB
max_connections = 30
PG
systemctl restart postgresql

# 3. App service, Caddy, restart permission, backups
cp "$APP/deploy/besta.service" /etc/systemd/system/besta.service
systemctl daemon-reload
systemctl enable besta >/dev/null 2>&1 || true
cp "$APP/deploy/Caddyfile" /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy
echo "besta ALL=(root) NOPASSWD: /usr/bin/systemctl restart besta" > /etc/sudoers.d/besta
chmod 440 /etc/sudoers.d/besta
echo "15 3 * * * besta $APP/deploy/backup.sh" > /etc/cron.d/besta-backup
grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
echo "SETUP-DONE"
