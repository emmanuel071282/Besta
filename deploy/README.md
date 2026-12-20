# Production server (Google Cloud)

- Project `besta-prod-2026`, VM `besta-vm` (e2-micro, asia-south1-a), static IP 34.180.59.192.
- App runs as systemd service `besta` (see `besta.service`), behind Caddy (`Caddyfile`) for HTTPS.
- PostgreSQL 16 runs on the same VM; database `besta`, user `besta`.
- Secrets live in `/etc/besta/env` on the VM (readable by root and the besta user only). Never commit them.
- Deploy: `sudo -u besta /opt/besta/app/deploy/deploy.sh production`.
- Backups: `deploy/backup.sh` runs nightly from cron and keeps 14 days.
