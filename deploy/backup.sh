#!/usr/bin/env bash
# Nightly database backup, kept for 14 days. Run by cron as the besta user.
set -euo pipefail
mkdir -p /opt/besta/backups
pg_dump -Fc besta > "/opt/besta/backups/besta-$(date +%F).dump"
find /opt/besta/backups -name 'besta-*.dump' -mtime +14 -delete
