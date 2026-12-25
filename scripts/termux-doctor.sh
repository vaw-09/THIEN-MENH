#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
fail=0
check(){ local label="$1"; shift; if "$@" >/dev/null 2>&1; then printf '[ OK ] %s\n' "$label"; else printf '[FAIL] %s\n' "$label"; fail=1; fi; }
echo "THIÊN MỆNH Termux Doctor · device $(uname -m)"
check "Node.js >=24" bash -c 'command -v node >/dev/null && [ "$(node -p "Number(process.versions.node.split(\".\")[0])")" -ge 24 ]'
check "npm available" command -v npm
check "Python 3" command -v python3
check "Clang" command -v clang
check "Make" command -v make
check "pkg-config" command -v pkg-config
check "curl available" command -v curl
check "Project dependencies installed" test -d node_modules
check "Private .env exists" test -f .env
check "Simulation source exists" test -f simulation-server.js
check "World streaming manifest exists" test -f public/world/manifest.json
check "Artist export validator exists" test -f scripts/blender/validate_and_export.py
if [[ -f .env ]]; then
  check "Backup encryption key is configured" node --input-type=module -e "import 'dotenv/config';if(!/^[a-f0-9]{64}$/i.test(process.env.BACKUP_ENCRYPTION_KEY||''))process.exit(1)"
  check "API binds to loopback" node --input-type=module -e "import 'dotenv/config';if(!['127.0.0.1','localhost'].includes(process.env.HOST||'127.0.0.1'))process.exit(1)"
  check "Simulation binds to loopback" node --input-type=module -e "import 'dotenv/config';if(!['127.0.0.1','localhost'].includes(process.env.SIM_HOST||'127.0.0.1'))process.exit(1)"
  check "Simulation port is valid" node --input-type=module -e "import 'dotenv/config';const p=Number(process.env.SIM_PORT||8790);if(!Number.isInteger(p)||p<1024||p>65535)process.exit(1)"
fi
if [[ -d node_modules ]]; then
  check "better-sqlite3 native addon" node --input-type=module -e "import Database from 'better-sqlite3';const d=new Database(':memory:');d.close()"
  check "Argon2 native addon" node --input-type=module -e "import argon2 from 'argon2';if(typeof argon2.hash!=='function')process.exit(1)"
  check "WebSocket dependency" node --input-type=module -e "import {WebSocketServer} from 'ws';if(typeof WebSocketServer!=='function')process.exit(1)"
fi
check "Node simulation syntax" node --check simulation-server.js
check "Node simulation core syntax" node --check src/simulation-core.js
check "Node runtime client syntax" node --check public/runtime/mmo-client.js
check "World streaming client syntax" node --check public/runtime/world-stream.js
check "Adaptive quality client syntax" node --check public/runtime/quality.js
check "V7 renderer patcher syntax" node --check public/runtime/v7-patcher.js
check "Renderer bridge syntax" node --check public/runtime/renderer-bridge.js
check "Canvas content HUD syntax" node --check public/runtime/content-hud.js
check "World content JSON syntax" node --input-type=module -e "import fs from 'node:fs';JSON.parse(fs.readFileSync('public/data/world-content-v1.json','utf8'))"
check "Termux online setup shell syntax" bash -n scripts/termux-configure-online.sh
check "Termux reverse tunnel shell syntax" bash -n scripts/termux-tunnel.sh
check "Secret scan" npm run security:scan
check "Game source integrity" npm run verify:game
if [[ -f data/thien-menh.sqlite ]]; then check "SQLite safe integrity check" npm run self-heal -- --check; else echo "[INFO] Database is created on first API start."; fi
API_PORT="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(String(process.env.PORT||8787))")"
SIM_PORT_VALUE="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(String(process.env.SIM_PORT||8790))")"
node --input-type=module -e "const ports=[['API',Number(process.argv[1])],['Simulation',Number(process.argv[2])]];for(const [name,port] of ports){try{const r=await fetch('http://127.0.0.1:'+port+(name==='API'?'/api/health':'/healthz'),{headers:name==='API'?{'x-forwarded-proto':'https'}:{},signal:AbortSignal.timeout(1000)});console.log('[ '+(r.ok?'UP ':'WARN')+' ] '+name+' HTTP '+r.status)}catch{console.log('[ INFO ] '+name+' is not currently running')}}" "$API_PORT" "$SIM_PORT_VALUE"
if ((fail)); then echo "Doctor found blocking issues; inspect the first [FAIL] command." >&2; exit 1; fi
echo "All Termux preflight checks passed."
