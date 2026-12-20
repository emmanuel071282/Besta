#!/usr/bin/env bash
# Copy the Replit production database into the local one. Run as root.
set -euo pipefail
SRC_URL=$(cat /etc/besta/replit-db-url)
DST_URL=$(grep '^DATABASE_URL=' /etc/besta/env | cut -d= -f2-)
pg_dump --no-owner --no-acl -Fc "$SRC_URL" > /tmp/replit.dump
pg_restore --no-owner --no-acl --clean --if-exists -d "$DST_URL" /tmp/replit.dump || true
rm -f /tmp/replit.dump
for t in products users orders order_items inventory stores session; do
  printf '%-12s replit=%s  new=%s\n' "$t" \
    "$(psql "$SRC_URL" -tAc "select count(*) from $t" 2>/dev/null)" \
    "$(psql "$DST_URL" -tAc "select count(*) from $t" 2>/dev/null)"
done
