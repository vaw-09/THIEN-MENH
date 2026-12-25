#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
if [[ ! -f .env || ! -d node_modules ]]; then echo "Run bash scripts/termux-install.sh first." >&2; exit 1; fi
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 24 )); then echo "Node.js >=24 required; found $(node --version)." >&2; exit 1; fi
PORT_VALUE="$(node --input-type=module -e "import 'dotenv/config'; process.stdout.write(String(process.env.PORT||8787))")"
echo "THIEN-MENH API is starting on port $PORT_VALUE"
echo "Open http://127.0.0.1:$PORT_VALUE on this Android device."
echo "Keep Termux visible during local testing; Android may stop background processes."
exec npm start
