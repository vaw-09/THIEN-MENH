#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[[ -n "${PREFIX:-}" && -x "$PREFIX/bin/pkg" ]] || { echo "Run inside the official Termux app." >&2; exit 1; }
mkdir -p logs data
UPDATE_PID=""
RUN_PID=""
cleanup(){
  trap - INT TERM EXIT
  [[ -n "$RUN_PID" ]] && kill -TERM "$RUN_PID" 2>/dev/null || true
  [[ -n "$UPDATE_PID" ]] && kill "$UPDATE_PID" 2>/dev/null || true
  [[ -n "$RUN_PID" ]] && wait "$RUN_PID" 2>/dev/null || true
  [[ -n "$UPDATE_PID" ]] && wait "$UPDATE_PID" 2>/dev/null || true
}
trap cleanup INT TERM EXIT
bash scripts/termux-auto-update.sh >> logs/update.log 2>&1 &
UPDATE_PID=$!
echo "GitHub main auto-update watcher is running."
while true; do
  rm -f logs/restart-required
  bash scripts/termux-run-once.sh &
  RUN_PID=$!
  restart=0
  run_status=0
  while kill -0 "$RUN_PID" 2>/dev/null; do
    if [[ -f logs/restart-required ]]; then
      rm -f logs/restart-required
      restart=1
      kill -TERM "$RUN_PID" 2>/dev/null || true
      break
    fi
    sleep 2
  done
  wait "$RUN_PID" || run_status=$?
  RUN_PID=""
  if (( restart )); then
    echo "Validated update installed; restarting game services."
    sleep 2
    continue
  fi
  exit "$run_status"
done
