#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
if [[ ! -f .env || ! -d node_modules ]]; then echo "Run bash scripts/termux-install.sh first." >&2; exit 1; fi
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 24 )); then echo "Node.js >=24 required; found $(node --version)." >&2; exit 1; fi
mkdir -p logs data
API_PORT="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(String(process.env.PORT||8787))")"
SIM_PORT="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(String(process.env.SIM_PORT||8790))")"
API_HOST="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(process.env.HOST||'127.0.0.1')")"
SIM_HOST="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(process.env.SIM_HOST||'127.0.0.1')")"
if [[ "$API_HOST" != "127.0.0.1" && "$API_HOST" != "localhost" ]] || [[ "$SIM_HOST" != "127.0.0.1" && "$SIM_HOST" != "localhost" ]]; then echo "Refusing to start Termux in network-listening mode. Set HOST and SIM_HOST to 127.0.0.1." >&2; exit 1; fi
API_PID=""
SIM_PID=""
WAKE_LOCKED=0
cleanup(){
  trap - INT TERM EXIT
  [[ -n "$SIM_PID" ]] && kill "$SIM_PID" 2>/dev/null || true
  [[ -n "$API_PID" ]] && kill "$API_PID" 2>/dev/null || true
  [[ -n "$SIM_PID" ]] && wait "$SIM_PID" 2>/dev/null || true
  [[ -n "$API_PID" ]] && wait "$API_PID" 2>/dev/null || true
  if (( WAKE_LOCKED )) && command -v termux-wake-unlock >/dev/null 2>&1; then termux-wake-unlock || true; fi
}
trap cleanup INT TERM EXIT
if command -v termux-wake-lock >/dev/null 2>&1; then termux-wake-lock && WAKE_LOCKED=1; fi
echo "Starting THIÊN MỆNH API on 127.0.0.1:$API_PORT..."
npm start >> logs/api.log 2>&1 &
API_PID=$!
ready=0
for _ in $(seq 1 30); do
  if ! kill -0 "$API_PID" 2>/dev/null; then echo "API exited. See logs/api.log." >&2; exit 1; fi
  if node --input-type=module -e "const r=await fetch('http://127.0.0.1:$API_PORT/api/health',{headers:{'x-forwarded-proto':'https'},signal:AbortSignal.timeout(800)});if(!r.ok)process.exit(1)" >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
if (( ! ready )); then echo "API did not become healthy. See logs/api.log." >&2; exit 1; fi
echo "Starting simulation process on 127.0.0.1:$SIM_PORT..."
npm run start:simulation >> logs/simulation.log 2>&1 &
SIM_PID=$!
ready=0
for _ in $(seq 1 20); do
  if ! kill -0 "$SIM_PID" 2>/dev/null; then echo "Simulation exited. See logs/simulation.log." >&2; exit 1; fi
  if node --input-type=module -e "const r=await fetch('http://127.0.0.1:$SIM_PORT/healthz',{signal:AbortSignal.timeout(800)});if(!r.ok)process.exit(1)" >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
if (( ! ready )); then echo "Simulation did not become healthy. See logs/simulation.log." >&2; exit 1; fi
echo "Both services are healthy."
if [[ -f .termux-tunnel.env ]]; then source .termux-tunnel.env; echo "Portal: https://$TERMUX_DOMAIN (via VPS reverse tunnel)"; else echo "Portal: http://127.0.0.1:$API_PORT"; fi
echo "Simulation: ws://127.0.0.1:$SIM_PORT/ws (local only)"
echo "Logs: logs/api.log and logs/simulation.log"
echo "Press Ctrl+C to stop both services."
while kill -0 "$API_PID" 2>/dev/null && kill -0 "$SIM_PID" 2>/dev/null; do sleep 2; done
echo "One service stopped; shutting down the other."
