#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
if [[ ! -f .env || ! -f data/thien-menh.sqlite ]]; then echo "No configured environment/database. Start the server once before backup." >&2; exit 1; fi
npm run backup
npm run self-heal -- --check
echo "Encrypted backups are stored in $ROOT/backups (outside public/)."
