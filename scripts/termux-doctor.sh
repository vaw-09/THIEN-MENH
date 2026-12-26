#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
fail=0
check(){ local label="$1"; shift; if "$@" >/dev/null 2>&1; then printf '[ OK ] %s\n' "$label"; else printf '[FAIL] %s\n' "$label"; fail=1; fi; }
echo "THIÊN MỆNH Termux Doctor · device $(uname -m)"
check "Node.js >=24.15" node --input-type=module -e 'const [a,b]=process.versions.node.split(".").map(Number);if(a<24||(a===24&&b<15))process.exit(1)'
check "npm available" command -v npm
check "npm >=12 install-script policy" node --input-type=module -e "import {execFileSync} from 'node:child_process';const v=execFileSync('npm', ['--version'], {encoding:'utf8'}).trim();if(Number(v.split('.')[0])<12)process.exit(1)"
check "Python 3" command -v python3
check "Clang" command -v clang
check "LLVM archive tool" bash -c 'command -v llvm-ar >/dev/null || command -v ar >/dev/null'
check "Make" command -v make
check "pkg-config" command -v pkg-config
check "curl available" command -v curl
DEPS_READY=0
if [[ -d node_modules ]]; then check "Project dependencies installed" test -d node_modules; DEPS_READY=1; else check "Project dependencies installed" test -d node_modules; fi
check "Private .env exists" test -f .env
check "Simulation source exists" test -f simulation-server.js
check "World streaming manifest exists" test -f public/world/manifest.json
check "Artist export validator exists" test -f scripts/blender/validate_and_export.py
check "Termux native builder exists" test -f scripts/termux-build-native.mjs
if [[ -f .env && "$DEPS_READY" == "1" ]]; then
  check "Backup encryption key is configured" node --input-type=module -e "import 'dotenv/config';if(!/^[a-f0-9]{64}$/i.test(process.env.BACKUP_ENCRYPTION_KEY||''))process.exit(1)"
  if [[ -f .termux-lan.env ]]; then
    LAN_IP="$(sed -n 's/^TERMUX_LAN_IP=//p' .termux-lan.env | head -n 1)"
    check "LAN mode uses exact private IP and Origin allowlist" node --input-type=module -e "import 'dotenv/config';const ip=process.argv[1];const privateIp=/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(ip);if(!privateIp||process.env.NODE_ENV!=='development'||process.env.HOST!==ip||process.env.SIM_HOST!==ip||process.env.CORS_ORIGINS!=='http://'+ip+':8787')process.exit(1)" "$LAN_IP"
    check "LAN IPv4 is currently assigned to this phone" node --input-type=module -e "import {networkInterfaces} from 'node:os';const target=process.argv[1];const ipv4=Object.values(networkInterfaces()).flat().filter(Boolean).filter(x=>x.family==='IPv4'||x.family===4).map(x=>x.address);if(!ipv4.includes(target)){console.error('Expected '+target+'; found '+ipv4.join(', '));process.exit(1)}" "$LAN_IP"
  else
    check "API binds to loopback" node --input-type=module -e "import 'dotenv/config';if(!['127.0.0.1','localhost'].includes(process.env.HOST||'127.0.0.1'))process.exit(1)"
    check "Simulation binds to loopback" node --input-type=module -e "import 'dotenv/config';if(!['127.0.0.1','localhost'].includes(process.env.SIM_HOST||'127.0.0.1'))process.exit(1)"
    if [[ -f .termux-tunnel.env ]]; then
      SITE_ORIGIN="$(sed -n 's/^TERMUX_SITE_ORIGIN=//p' .termux-tunnel.env | head -n 1)"
      API_DOMAIN="$(sed -n 's/^TERMUX_DOMAIN=//p' .termux-tunnel.env | head -n 1)"
      check "Neocities and public API HTTPS origins are allowlisted" node --input-type=module -e "import 'dotenv/config';const site=new URL(process.argv[1]);const api=process.argv[2];const allowed=(process.env.CORS_ORIGINS||'').split(',').map(x=>x.trim());if(site.protocol!=='https:'||!allowed.includes(site.origin)||!allowed.includes('https://'+api)||process.env.AUTH_BRIDGE_REDIRECT_ORIGINS!==site.origin)process.exit(1)" "$SITE_ORIGIN" "$API_DOMAIN"
    fi
  fi
  check "API port is valid" node --input-type=module -e "import 'dotenv/config';const p=Number(process.env.PORT||8787);if(!Number.isInteger(p)||p<1024||p>65535)process.exit(1)"
  check "Simulation port is valid" node --input-type=module -e "import 'dotenv/config';const p=Number(process.env.SIM_PORT||8790);if(!Number.isInteger(p)||p<1024||p>65535)process.exit(1)"
  check "API and simulation ports differ" node --input-type=module -e "import 'dotenv/config';if(Number(process.env.PORT||8787)===Number(process.env.SIM_PORT||8790))process.exit(1)"
fi
if [[ -d node_modules ]]; then
  check "Local node-gyp build tool" test -f node_modules/node-gyp/bin/node-gyp.js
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
check "Termux native builder syntax" node --check scripts/termux-build-native.mjs
check "World content JSON syntax" node --input-type=module -e "import fs from 'node:fs';JSON.parse(fs.readFileSync('public/data/world-content-v1.json','utf8'))"
check "Termux LAN setup shell syntax" bash -n scripts/termux-configure-lan.sh
check "Termux online setup shell syntax" bash -n scripts/termux-configure-online.sh
check "Termux reverse tunnel shell syntax" bash -n scripts/termux-tunnel.sh
check "Termux auto-update shell syntax" bash -n scripts/termux-auto-update.sh
check "Termux supervisor shell syntax" bash -n scripts/termux-supervisor.sh
check "Termux service runner shell syntax" bash -n scripts/termux-run-once.sh
if [[ -f data/thien-menh.sqlite ]]; then check "SQLite safe integrity check" npm run self-heal -- --check; else echo "[INFO] Database is created on first API start."; fi
if [[ "$DEPS_READY" == "1" ]]; then
  API_PORT="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(String(process.env.PORT||8787))")"
  SIM_PORT_VALUE="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(String(process.env.SIM_PORT||8790))")"
  node --input-type=module -e "import 'dotenv/config';const hosts=[process.env.HOST||'127.0.0.1',process.env.SIM_HOST||'127.0.0.1'];for(let i=0;i<2;i++){const name=i?'Simulation':'API',port=Number(process.argv[i+1]);try{const r=await fetch('http://'+hosts[i]+':'+port+(i?'/healthz':'/api/health'),{headers:i?{}:{'x-forwarded-proto':'https'},signal:AbortSignal.timeout(1000)});console.log('[ '+(r.ok?'UP ':'WARN')+' ] '+name+' HTTP '+r.status)}catch{console.log('[ INFO ] '+name+' is not currently running')}} " "$API_PORT" "$SIM_PORT_VALUE"
else
  echo "[SKIP] API/simulation health probes (dependencies are not installed)."
fi
if ((fail)); then
  echo "Doctor found blocking issues; inspect the [FAIL] commands above." >&2
  if [[ "$DEPS_READY" != "1" ]]; then echo "Next step: bash scripts/termux-install.sh" >&2; fi
  if [[ -f .env && "$DEPS_READY" == "1" ]]; then echo "For LAN play: bash scripts/termux-configure-lan.sh (enter the IP currently assigned to this phone)." >&2; fi
  exit 1
fi
echo "All Termux preflight checks passed."
