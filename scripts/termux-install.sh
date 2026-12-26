#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
PREFIX="$(printenv PREFIX 2>/dev/null || true)"
if [[ -z "$PREFIX" || ! -d "$PREFIX" || ! -x "$PREFIX/bin/pkg" ]]; then echo "Run this installer inside the official Termux app." >&2; exit 1; fi
ARCH="$(uname -m)"
case "$ARCH" in aarch64|arm64|x86_64|i686|armv7l) ;; *) echo "Unsupported Termux architecture: $ARCH" >&2; exit 1;; esac
echo "THIÊN MỆNH setup · Android $(getprop ro.build.version.release 2>/dev/null || echo unknown) · $ARCH"
AVAILABLE_KB="$(df -Pk "$HOME" | awk 'NR==2 {print $4}')"
if [[ "${AVAILABLE_KB:-0}" =~ ^[0-9]+$ ]] && (( AVAILABLE_KB < 800000 )); then echo "Warning: less than 800 MB free. Native compilation may fail." >&2; fi
pkg update -y
pkg upgrade -y
pkg install -y git python clang llvm lld make pkg-config libsqlite openssl nodejs-lts npm curl
if ! command -v llvm-ar >/dev/null 2>&1 && ! command -v ar >/dev/null 2>&1; then
  echo "LLVM archiver is unavailable after installing llvm. Check the active Termux mirror and run pkg reinstall llvm." >&2
  exit 1
fi
command -v node >/dev/null
command -v npm >/dev/null
command -v python3 >/dev/null
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
NODE_MINOR="$(node -p 'Number(process.versions.node.split(".")[1])')"
if (( NODE_MAJOR < 24 || (NODE_MAJOR == 24 && NODE_MINOR < 15) )); then
  echo "Node.js >=24.15.0 is required by the pinned native build toolchain. Found $(node --version)." >&2
  exit 1
fi
NPM_MAJOR="$(npm --version | cut -d. -f1)"
if (( NPM_MAJOR < 12 )); then
  echo "npm >=12 is required for the project's reviewed per-package install-script policy. Found $(npm --version)." >&2
  exit 1
fi
unset npm_config_build_from_source npm_config_nodedir npm_config_python
export GYP_DEFINES="android_ndk_path=''"
mkdir -p "$HOME/.gyp" "$ROOT/data" "$ROOT/backups" "$ROOT/logs"
if [[ ! -f "$HOME/.gyp/include.gypi" ]]; then
  printf '%s\n' '{"variables":{"android_ndk_path":""}}' > "$HOME/.gyp/include.gypi"
fi
if [[ ! -f .env ]]; then
  cp .env.example .env
  sed -i 's/^NODE_ENV=.*/NODE_ENV=development/' .env
  sed -i 's|^CORS_ORIGINS=.*|CORS_ORIGINS=http://localhost:8787,http://127.0.0.1:8787|' .env
  sed -i 's/^TRUST_PROXY_HOPS=.*/TRUST_PROXY_HOPS=0/' .env
  sed -i 's/^HOST=.*/HOST=127.0.0.1/' .env
  sed -i 's/^SIM_HOST=.*/SIM_HOST=127.0.0.1/' .env
  sed -i "s|^DB_FILE=.*|DB_FILE=$ROOT/data/thien-menh.sqlite|" .env
  BACKUP_KEY="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
  sed -i "s/^BACKUP_ENCRYPTION_KEY=.*/BACKUP_ENCRYPTION_KEY=$BACKUP_KEY/" .env
  chmod 600 .env
  echo "Created private local .env and a unique encrypted-backup key."
else
  chmod 600 .env
  echo "Existing .env preserved. Doctor will verify local-only host and backup key settings."
fi
echo "Installing dependencies and compiling Android native addons..."
npm install --include=dev --no-audit --no-fund
node scripts/termux-ensure-backup-key.mjs
node scripts/termux-build-native.mjs
node --input-type=module -e "import Database from 'better-sqlite3'; import argon2 from 'argon2'; import {WebSocketServer} from 'ws'; const db=new Database(':memory:'); db.prepare('select 1').get(); db.close(); if(typeof argon2.hash!=='function'||typeof WebSocketServer!=='function') process.exit(1); console.log('SQLite + Argon2 + WebSocket runtime modules load.');"
npm run security:scan
npm run verify:game
npm test
echo "Setup complete. Run: bash scripts/termux-doctor.sh"
echo "Then start both local services: bash scripts/termux-start.sh"
