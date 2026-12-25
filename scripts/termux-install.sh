#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
PREFIX="$(printenv PREFIX 2>/dev/null || true)"
if [[ -z "$PREFIX" || ! -d "$PREFIX" || ! -x "$PREFIX/bin/pkg" ]]; then echo "This installer must run inside the official Termux app." >&2; exit 1; fi
ARCH="$(uname -m)"
case "$ARCH" in aarch64|arm64|x86_64|i686|armv7l) ;; *) echo "Unsupported Termux architecture: $ARCH" >&2; exit 1;; esac
echo "THIEN-MENH Termux setup · architecture $ARCH"
pkg update -y
pkg upgrade -y
pkg install -y git python clang make pkg-config libsqlite openssl nodejs-lts npm
command -v node >/dev/null
command -v npm >/dev/null
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 24 )); then echo "Node.js >=24 is required. Found $(node --version)." >&2; exit 1; fi
export GYP_DEFINES="android_ndk_path=''"
export npm_config_python="$(command -v python3)"
export npm_config_nodedir="$PREFIX"
export npm_config_build_from_source=true
mkdir -p "$HOME/.gyp" "$ROOT/data" "$ROOT/backups"
cat > "$HOME/.gyp/include.gypi" <<'GYP'
{"variables":{"android_ndk_path":""}}
GYP
if [[ ! -f .env ]]; then
  cp .env.example .env
  sed -i 's/^NODE_ENV=.*/NODE_ENV=development/' .env
  sed -i 's|^CORS_ORIGINS=.*|CORS_ORIGINS=http://localhost:8787,http://127.0.0.1:8787|' .env
  sed -i 's/^TRUST_PROXY_HOPS=.*/TRUST_PROXY_HOPS=0/' .env
  sed -i 's/^HOST=.*/HOST=127.0.0.1/' .env
  sed -i "s|^DB_FILE=.*|DB_FILE=$ROOT/data/thien-menh.sqlite|" .env
  BACKUP_KEY="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
  sed -i "s/^BACKUP_ENCRYPTION_KEY=.*/BACKUP_ENCRYPTION_KEY=$BACKUP_KEY/" .env
  chmod 600 .env
  echo "Created private local .env and a unique encrypted-backup key."
else
  chmod 600 .env
  echo "Existing .env preserved. Review NODE_ENV, CORS_ORIGINS and TRUST_PROXY_HOPS."
fi
echo "Compiling native dependencies for this Android device..."
npm install --build-from-source --no-audit --no-fund
node --input-type=module -e "import Database from 'better-sqlite3'; import argon2 from 'argon2'; const db=new Database(':memory:'); db.prepare('select 1').get(); db.close(); if(typeof argon2.hash!=='function') process.exit(1); console.log('Native SQLite + Argon2 modules load successfully.');"
npm run security:scan
npm run verify:game
npm test
echo "Termux setup complete. Run bash scripts/termux-doctor.sh, then bash scripts/termux-start.sh."
