#!/usr/bin/env bash
# Merge the app keys file (uploaded to /tmp/besta.env) into /etc/besta/env without printing values.
# Run as root:  sudo bash deploy/import-secrets.sh /tmp/besta.env
set -euo pipefail
SRC="$1"; ENVF=/etc/besta/env
missing=()
while IFS= read -r line; do
  case "$line" in ''|'#'*) continue ;; esac
  key="${line%%=*}"; val="${line#*=}"
  [ "$key" = "REPLIT_PROD_DATABASE_URL" ] && { printf '%s\n' "$val" > /etc/besta/replit-db-url; chmod 600 /etc/besta/replit-db-url; continue; }
  [ -z "$val" ] && { missing+=("$key"); continue; }
  grep -v "^${key}=" "$ENVF" > "$ENVF.tmp" || true
  printf '%s=%s\n' "$key" "$val" >> "$ENVF.tmp"
  mv "$ENVF.tmp" "$ENVF"
done < "$SRC"
chown root:besta "$ENVF"; chmod 640 "$ENVF"
rm -f "$SRC"
echo "Keys now set: $(cut -d= -f1 "$ENVF" | tr '\n' ' ')"
[ ${#missing[@]} -gt 0 ] && echo "Left empty: ${missing[*]}"
[ -s /etc/besta/replit-db-url ] && echo "Replit database address: saved" || echo "Replit database address: MISSING"
