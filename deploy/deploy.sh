#!/usr/bin/env bash
# Pull the latest code, build it and restart the app. Run as the besta user.
set -euo pipefail
BRANCH="${1:-production}"
cd /opt/besta/app
git fetch --depth 1 origin "$BRANCH"
git reset --hard FETCH_HEAD
npm ci --no-audit --no-fund
NODE_OPTIONS=--max-old-space-size=1024 npm run build
sudo systemctl restart besta
sleep 5
systemctl is-active besta
