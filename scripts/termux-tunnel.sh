#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[[ -n "${PREFIX:-}" && -x "$PREFIX/bin/pkg" ]] || { echo "Run inside the official Termux app." >&2; exit 1; }
[[ ! -f .termux-lan.env ]] || { echo "LAN mode is active. Use the LAN URL or rerun termux-configure-online.sh before opening a VPS tunnel." >&2; exit 1; }
[[ -f .termux-tunnel.env ]] || { echo "Run bash scripts/termux-configure-online.sh first." >&2; exit 1; }
source .termux-tunnel.env
[[ -n "$TERMUX_SSH_TARGET" ]] || { echo "Missing SSH target." >&2; exit 1; }
if [[ -z "$TERMUX_SSH_PORT" ]]; then TERMUX_SSH_PORT=22; fi
command -v ssh >/dev/null 2>&1 || { pkg install -y openssh; }
echo "Game API/WSS: https://$TERMUX_DOMAIN -> VPS Nginx -> this Termux device"
echo "The Neocities website is static and does not run the game server."
echo "Only VPS loopback ports 18787/18790 are forwarded. Press Ctrl+C to stop."
exec ssh -NT -p "$TERMUX_SSH_PORT" \
  -o ExitOnForwardFailure=yes -o ServerAliveInterval=15 \
  -o ServerAliveCountMax=4 -o TCPKeepAlive=yes \
  -o ExitOnForwardFailure=yes -o StrictHostKeyChecking=ask \
  -R 127.0.0.1:18787:127.0.0.1:8787 \
  -R 127.0.0.1:18790:127.0.0.1:8790 \
  "$TERMUX_SSH_TARGET"
