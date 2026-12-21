#!/usr/bin/env bash
# Pull the latest code, build it and restart the app. Run as the besta user.
#
# The new version is built in a separate folder (/opt/besta/build) while the
# live app keeps running untouched. Only when the build has succeeded are the
# new node_modules and dist folders swapped into /opt/besta/app (a rename,
# which takes milliseconds) and the app restarted. This avoids the old gap of
# several minutes in which node_modules or dist were missing under the
# running site (login codes failed, pages 404'd).
set -euo pipefail
BRANCH="${1:-production}"
APP=/opt/besta/app
BUILD=/opt/besta/build

# 1. Build the new version next to the live one.
if [ ! -d "$BUILD/.git" ]; then
  git clone --depth 1 --branch "$BRANCH" "$(git -C "$APP" remote get-url origin)" "$BUILD"
fi
cd "$BUILD"
git fetch --depth 1 origin "$BRANCH"
git reset --hard FETCH_HEAD
SHA=$(git rev-parse HEAD)
echo "Building $SHA ($(git log --oneline -1 | cut -c1-70))"
npm ci --no-audit --no-fund --loglevel=error
NODE_OPTIONS=--max-old-space-size=1024 npm run build

# 2. Move the live checkout to the same commit (source files, uploads/ etc.).
cd "$APP"
git fetch --depth 1 origin "$SHA" 2>/dev/null || git fetch --depth 1 origin "$BRANCH"
git reset --hard "$SHA"

# 3. Swap in the freshly built folders and restart.
rm -rf "$APP/node_modules.old" "$APP/dist.old"
[ -d "$APP/node_modules" ] && mv "$APP/node_modules" "$APP/node_modules.old"
mv "$BUILD/node_modules" "$APP/node_modules"
[ -d "$APP/dist" ] && mv "$APP/dist" "$APP/dist.old"
mv "$BUILD/dist" "$APP/dist"
sudo systemctl restart besta
sleep 5
systemctl is-active besta
rm -rf "$APP/node_modules.old" "$APP/dist.old"
echo "Deployed $SHA"
