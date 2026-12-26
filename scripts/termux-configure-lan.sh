#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
umask 077
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[[ -n "${PREFIX:-}" && -x "$PREFIX/bin/pkg" ]] || { echo "Run inside the official Termux app." >&2; exit 1; }
[[ -f .env ]] || { echo "Run bash scripts/termux-install.sh first." >&2; exit 1; }

valid_private_ipv4() {
  local ip="$1" a b c d octet
  [[ "$ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || return 1
  IFS=. read -r a b c d <<< "$ip"
  for octet in "$a" "$b" "$c" "$d"; do
    [[ "$octet" =~ ^[0-9]{1,3}$ ]] || return 1
    ((10#$octet <= 255)) || return 1
  done
  ((10#$d >= 1 && 10#$d <= 254)) || return 1
  if ((10#$a == 10)); then return 0; fi
  if ((10#$a == 172 && 10#$b >= 16 && 10#$b <= 31)); then return 0; fi
  if ((10#$a == 192 && 10#$b == 168)); then return 0; fi
  return 1
}

read -r -p "IP Wi-Fi/LAN của điện thoại [192.168.1.13]: " LAN_IP
LAN_IP="${LAN_IP:-192.168.1.13}"
valid_private_ipv4 "$LAN_IP" || { echo "Chỉ chấp nhận IPv4 riêng RFC1918 hợp lệ (10/8, 172.16/12, 192.168/16)." >&2; exit 1; }
if command -v ip >/dev/null 2>&1; then
  ADDRESSES="$(ip -o -4 addr show scope global 2>/dev/null | awk '{split($4,a,"/");print a[1]}')"
  if ! grep -Fxq "$LAN_IP" <<< "$ADDRESSES"; then
    echo "IP $LAN_IP chưa được gán cho thiết bị này. IP hiện có:" >&2
    printf '%s\n' "${ADDRESSES:- (không phát hiện)}" >&2
    exit 1
  fi
fi

set_env() {
  local key="$1" value="$2"
  if grep -q "^$key=" .env; then
    sed -i "s|^$key=.*|$key=$value|" .env
  else
    printf '%s=%s\n' "$key" "$value" >> .env
  fi
}
set_env NODE_ENV development
set_env HOST "$LAN_IP"
set_env SIM_HOST "$LAN_IP"
set_env CORS_ORIGINS "http://$LAN_IP:8787"
set_env TRUST_PROXY_HOPS 0
set_env PORT 8787
set_env SIM_PORT 8790
chmod 600 .env

cat > .termux-lan.env <<EOF
TERMUX_LAN_IP=$LAN_IP
EOF
chmod 600 .termux-lan.env
rm -f .termux-tunnel.env

echo
echo "Đã bật LAN mode và bind chính xác vào $LAN_IP."
echo "Cổng web/API: http://$LAN_IP:8787"
echo "WebSocket:    ws://$LAN_IP:8790/ws"
echo "Chạy: bash scripts/termux-start.sh"
echo "Bạn bè cùng Wi-Fi mở đúng URL trên; không cần chạy termux-tunnel.sh."
echo "Chỉ dùng trên Wi-Fi riêng đáng tin cậy. HTTP LAN không mã hóa mật khẩu; không dùng Wi-Fi công cộng."
echo "Nên đặt DHCP reservation cho $LAN_IP trong router để IP không thay đổi."
