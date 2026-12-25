#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
fail=0
check(){ local label="$1"; shift; if "$@" >/dev/null 2>&1; then printf '[ OK ] %s\n' "$label"; else printf '[FAIL] %s\n' "$label"; fail=1; fi; }
echo "THIEN-MENH Termux Doctor · device $(uname -m)"
check "Node.js >=24" bash -c 'command -v node >/dev/null && [ "$(node -p "Number(process.versions.node.split(\".\")[0])")" -ge 24 ]'
check "npm available" command -v npm
check "Python 3" command -v python3
check "Clang" command -v clang
check "Make" command -v make
check "pkg-config" command -v pkg-config
check "Project dependencies installed" test -d node_modules
check "Local environment file exists" test -f .env
if [[ -d node_modules ]]; then
  check "better-sqlite3 native addon" node --input-type=module -e "import Database from 'better-sqlite3';const d=new Database(':memory:');d.close()"
  check "Argon2 native addon" node --input-type=module -e "import argon2 from 'argon2';if(typeof argon2.hash!=='function')process.exit(1)"
fi
check "Secret scan" npm run security:scan
check "Game source integrity" npm run verify:game
if [[ -f data/thien-menh.sqlite ]]; then check "SQLite safe integrity check" npm run self-heal -- --check; else echo "[INFO] Database is created on first server start."; fi
if ((fail)); then echo "Some checks failed. Inspect the first failing command."; exit 1; fi
echo "All Termux environment checks passed."
