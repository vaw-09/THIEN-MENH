#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ ! -f .env || ! -d node_modules ]]; then
  echo "Run bash scripts/termux-install.sh first." >&2
  exit 1
fi

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 24 )); then
  echo "Node.js >=24 required; found $(node --version)." >&2
  exit 1
fi

mkdir -p logs data
if [[ -d .git ]]; then git rev-parse HEAD > data/build-id.tmp && mv data/build-id.tmp data/build-id; fi

read_env() {
  node --input-type=module -e "import 'dotenv/config';const k=process.argv[1];process.stdout.write(String(process.env[k]??''))" "$1"
}
API_PORT="$(read_env PORT)"
SIM_PORT="$(read_env SIM_PORT)"
API_HOST="$(read_env HOST)"
SIM_HOST="$(read_env SIM_HOST)"
NODE_ENV_VALUE="$(read_env NODE_ENV)"
API_PORT="${API_PORT:-8787}"
SIM_PORT="${SIM_PORT:-8790}"
API_HOST="${API_HOST:-127.0.0.1}"
SIM_HOST="${SIM_HOST:-127.0.0.1}"

valid_port() {
  [[ "$1" =~ ^[0-9]{1,5}$ ]] && (( 10#$1 >= 1024 && 10#$1 <= 65535 ))
}
valid_port "$API_PORT" || { echo "Invalid API port: $API_PORT (must be 1024-65535)." >&2; exit 1; }
valid_port "$SIM_PORT" || { echo "Invalid simulation port: $SIM_PORT (must be 1024-65535)." >&2; exit 1; }
[[ "$API_PORT" != "$SIM_PORT" ]] || { echo "API and simulation ports must be different." >&2; exit 1; }

LAN_IP=""
if [[ -f .termux-lan.env ]]; then
  LAN_IP="$(sed -n 's/^TERMUX_LAN_IP=//p' .termux-lan.env | head -n 1)"
  [[ "$LAN_IP" =~ ^(10\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}|172\.(1[6-9]|2[0-9]|3[01])\.[0-9]{1,3}\.[0-9]{1,3}|192\.168\.[0-9]{1,3}\.[0-9]{1,3})$ ]] || {
    echo "Invalid .termux-lan.env; rerun termux-configure-lan.sh." >&2
    exit 1
  }
  EXPECTED_ORIGIN="http://$LAN_IP:$API_PORT"
  CORS_ORIGINS_VALUE="$(read_env CORS_ORIGINS)"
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

# A previously valid DHCP address can change after reconnecting to Wi-Fi.
# Detect this before Node throws EADDRNOTAVAIL and show the live interface list.
if [[ -n "$LAN_IP" ]]; then
  node --input-type=module -e '
    import { networkInterfaces } from "node:os";
    const target = process.argv[1];
    const rows = Object.values(networkInterfaces()).flat().filter(Boolean);
    const ipv4 = rows.filter(x => x.family === "IPv4" || x.family === 4).map(x => x.address);
    if (!ipv4.includes(target)) {
      console.error("Configured LAN IP " + target + " is not assigned to this phone.");
      console.error("Current IPv4 addresses: " + (ipv4.join(", ") || "(none detected)"));
      console.error("Reconnect to the intended Wi-Fi, then run: bash scripts/termux-configure-lan.sh");
      process.exit(2);
    }
  ' "$LAN_IP"
fi

API_CHECK_HOST="$API_HOST"
SIM_CHECK_HOST="$SIM_HOST"
[[ "$API_CHECK_HOST" == "localhost" ]] && API_CHECK_HOST="127.0.0.1"
[[ "$SIM_CHECK_HOST" == "localhost" ]] && SIM_CHECK_HOST="127.0.0.1"

API_PID=""
SIM_PID=""
WAKE_LOCKED=0

show_log_tail() {
  local service="$1" file="$2"
  echo
  echo "========== $service log (last 80 lines): $file =========="
  if [[ -s "$file" ]]; then tail -n 80 "$file"; else echo "(log is empty)"; fi
  echo "========================================================="
}

cleanup() {
  trap - INT TERM EXIT
  if [[ -n "$SIM_PID" ]] && kill -0 "$SIM_PID" 2>/dev/null; then kill -TERM "$SIM_PID" 2>/dev/null || true; fi
  if [[ -n "$API_PID" ]] && kill -0 "$API_PID" 2>/dev/null; then kill -TERM "$API_PID" 2>/dev/null || true; fi
  [[ -n "$SIM_PID" ]] && wait "$SIM_PID" 2>/dev/null || true
  [[ -n "$API_PID" ]] && wait "$API_PID" 2>/dev/null || true
  if (( WAKE_LOCKED )) && command -v termux-wake-unlock >/dev/null 2>&1; then termux-wake-unlock || true; fi
}
trap cleanup INT TERM EXIT

if command -v termux-wake-lock >/dev/null 2>&1; then termux-wake-lock && WAKE_LOCKED=1; fi

echo "Starting THIÊN MỆNH API on $API_HOST:$API_PORT..."
printf '\n[%s] Starting API on %s:%s · Node %s\n' "$(date -Iseconds)" "$API_HOST" "$API_PORT" "$(node --version)" >> logs/api.log
# Launch Node directly, not through npm, so the tracked PID is the real server.
node server.js >> logs/api.log 2>&1 &
API_PID=$!
ready=0
for _ in $(seq 1 30); do
  if ! kill -0 "$API_PID" 2>/dev/null; then
    api_status=0
    wait "$API_PID" || api_status=$?
    API_PID=""
    echo "API process exited with status $api_status."
    show_log_tail "API STARTUP FAILURE" logs/api.log
    exit 1
  fi
  if node --input-type=module -e "const r=await fetch('http://$API_CHECK_HOST:$API_PORT/api/health',{headers:{'x-forwarded-proto':'https'},signal:AbortSignal.timeout(800)});if(!r.ok)process.exit(1)" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done
if (( ! ready )); then
  echo "API did not become healthy within 30 seconds."
  show_log_tail "API HEALTH TIMEOUT" logs/api.log
  exit 1
fi

echo "Starting simulation process on $SIM_HOST:$SIM_PORT..."
printf '\n[%s] Starting simulation on %s:%s\n' "$(date -Iseconds)" "$SIM_HOST" "$SIM_PORT" >> logs/simulation.log
node simulation-server.js >> logs/simulation.log 2>&1 &
SIM_PID=$!
ready=0
for _ in $(seq 1 20); do
  if ! kill -0 "$SIM_PID" 2>/dev/null; then
    sim_status=0
    wait "$SIM_PID" || sim_status=$?
    SIM_PID=""
    echo "Simulation process exited with status $sim_status."
    show_log_tail "SIMULATION STARTUP FAILURE" logs/simulation.log
    exit 1
  fi
  if node --input-type=module -e "const r=await fetch('http://$SIM_CHECK_HOST:$SIM_PORT/healthz',{signal:AbortSignal.timeout(800)});if(!r.ok)process.exit(1)" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done
if (( ! ready )); then
  echo "Simulation did not become healthy within 20 seconds."
  show_log_tail "SIMULATION HEALTH TIMEOUT" logs/simulation.log
  exit 1
fi

echo "Both services are healthy."
if [[ -n "$LAN_IP" ]]; then
  echo "LAN portal: http://$LAN_IP:$API_PORT"
  echo "Friends use this URL on the same Wi-Fi. Reserve the IP in your router."
  echo "LAN WebSocket: ws://$LAN_IP:$SIM_PORT/ws"
elif [[ -f .termux-tunnel.env ]]; then
  TERMUX_DOMAIN="$(sed -n 's/^TERMUX_DOMAIN=//p' .termux-tunnel.env | head -n 1)"
  TERMUX_SITE_ORIGIN="$(sed -n 's/^TERMUX_SITE_ORIGIN=//p' .termux-tunnel.env | head -n 1)"
  echo "Website: $TERMUX_SITE_ORIGIN (Neocities static hosting)"
  echo "Game API: https://$TERMUX_DOMAIN (VPS reverse tunnel to this Termux device)"
  echo "Game WebSocket: wss://$TERMUX_DOMAIN/ws"
  echo "Do not expose Termux ports 8787/8790 directly to the Internet."
else
  echo "Portal: http://127.0.0.1:$API_PORT"
  echo "Simulation: ws://127.0.0.1:$SIM_PORT/ws (local only)"
fi
echo "Logs: logs/api.log and logs/simulation.log"
echo "Press Ctrl+C to stop both services."
while kill -0 "$API_PID" 2>/dev/null && kill -0 "$SIM_PID" 2>/dev/null; do sleep 2; done
echo "One service stopped; shutting down the other."
if ! kill -0 "$API_PID" 2>/dev/null; then show_log_tail "API EXITED" logs/api.log; fi
if ! kill -0 "$SIM_PID" 2>/dev/null; then show_log_tail "SIMULATION EXITED" logs/simulation.log; fi
exit 1
