#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
if [[ ! -f .env || ! -d node_modules ]]; then echo "Run bash scripts/termux-install.sh first." >&2; exit 1; fi
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 24 )); then echo "Node.js >=24 required; found $(node --version)." >&2; exit 1; fi
mkdir -p logs data
if [[ -d .git ]]; then git rev-parse HEAD > data/build-id.tmp && mv data/build-id.tmp data/build-id; fi
API_PORT="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(String(process.env.PORT||8787))")"
SIM_PORT="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(String(process.env.SIM_PORT||8790))")"
API_HOST="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(process.env.HOST||'127.0.0.1')")"
SIM_HOST="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(process.env.SIM_HOST||'127.0.0.1')")"
NODE_ENV_VALUE="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(process.env.NODE_ENV||'development')")"
LAN_IP=""
if [[ -f .termux-lan.env ]]; then
  LAN_IP="$(sed -n 's/^TERMUX_LAN_IP=//p' .termux-lan.env | head -n 1)"
  [[ "$LAN_IP" =~ ^(10\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}|172\.(1[6-9]|2[0-9]|3[01])\.[0-9]{1,3}\.[0-9]{1,3}|192\.168\.[0-9]{1,3}\.[0-9]{1,3})$ ]] || { echo "Invalid .termux-lan.env; rerun termux-configure-lan.sh." >&2; exit 1; }
  EXPECTED_ORIGIN="http://$LAN_IP:$API_PORT"
  CORS_ORIGINS_VALUE="$(node --input-type=module -e "import 'dotenv/config';process.stdout.write(process.env.CORS_ORIGINS||'')")"
  if [[ "$NODE_ENV_VALUE" != "development" || "$API_HOST" != "$LAN_IP" || "$SIM_HOST" != "$LAN_IP" || "$CORS_ORIGINS_VALUE" != "$EXPECTED_ORIGIN" ]]; then
    echo "LAN settings do not match .env. Rerun bash scripts/termux-configure-lan.sh." >&2
    exit 1
  fi
else
  if [[ "$API_HOST" != "127.0.0.1" && "$API_HOST" != "localhost" ]] || [[ "$SIM_HOST" != "127.0.0.1" && "$SIM_HOST" != "localhost" ]]; then
    echo "Refusing network bind without .termux-lan.env. Use termux-configure-lan.sh or restore loopback hosts." >&2
    exit 1
  fi
fi
API_CHECK_HOST="$API_HOST"
SIM_CHECK_HOST="$SIM_HOST"
[[ "$API_CHECK_HOST" == "localhost" ]] && API_CHECK_HOST="127.0.0.1"
[[ "$SIM_CHECK_HOST" == "localhost" ]] && SIM_CHECK_HOST="127.0.0.1"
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

echo "Starting THIÊN MỆNH API on $API_HOST:$API_PORT..."
npm start >> logs/api.log 2>&1 &
API_PID=$!
ready=0
for _ in $(seq 1 30); do
  if ! kill -0 "$API_PID" 2>/dev/null; then echo "API exited. See logs/api.log." >&2; exit 1; fi
  if node --input-type=module -e "const r=await fetch('http://$API_CHECK_HOST:$API_PORT/api/health',{headers:{'x-forwarded-proto':'https'},signal:AbortSignal.timeout(800)});if(!r.ok)process.exit(1)" >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
if (( ! ready )); then echo "API did not become healthy. See logs/api.log." >&2; exit 1; fi

echo "Starting simulation process on $SIM_HOST:$SIM_PORT..."
npm run start:simulation >> logs/simulation.log 2>&1 &
SIM_PID=$!
ready=0
for _ in $(seq 1 20); do
  if ! kill -0 "$SIM_PID" 2>/dev/null; then echo "Simulation exited. See logs/simulation.log." >&2; exit 1; fi
  if node --input-type=module -e "const r=await fetch('http://$SIM_CHECK_HOST:$SIM_PORT/healthz',{signal:AbortSignal.timeout(800)});if(!r.ok)process.exit(1)" >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
if (( ! ready )); then echo "Simulation did not become healthy. See logs/simulation.log." >&2; exit 1; fi

echo "Both services are healthy."
if [[ -n "$LAN_IP" ]]; then
  echo "LAN portal: http://$LAN_IP:$API_PORT"
  echo "Friends use this URL on the same Wi-Fi. Reserve the IP in your router."
  echo "LAN WebSocket: ws://$LAN_IP:$SIM_PORT/ws"
elif [[ -f .termux-tunnel.env ]]; then
  TERMUX_DOMAIN="$(sed -n 's/^TERMUX_DOMAIN=//p' .termux-tunnel.env | head -n 1)"
  echo "Portal: https://$TERMUX_DOMAIN (via VPS reverse tunnel)"
  echo "Simulation is reachable through the HTTPS /ws reverse proxy."
else
  echo "Portal: http://127.0.0.1:$API_PORT"
  echo "Simulation: ws://127.0.0.1:$SIM_PORT/ws (local only)"
fi
echo "Logs: logs/api.log and logs/simulation.log"
echo "Press Ctrl+C to stop both services."
while kill -0 "$API_PID" 2>/dev/null && kill -0 "$SIM_PID" 2>/dev/null; do sleep 2; done
echo "One service stopped; shutting down the other."
