#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[[ -n "${PREFIX:-}" && -x "$PREFIX/bin/pkg" ]] || { echo "Run inside the official Termux app." >&2; exit 1; }
[[ -f .env ]] || { echo "Run scripts/termux-install.sh first." >&2; exit 1; }
read -r -p "Domain đã trỏ A record tới VPS (không nhập https://): " DOMAIN
DOMAIN="$(printf '%s' "$DOMAIN" | tr '[:upper:]' '[:lower:]')"
[[ "$DOMAIN" =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$ ]] || { echo "Domain không hợp lệ." >&2; exit 1; }
read -r -p "SSH target VPS (user@IPv4 hoặc user@hostname): " TARGET
[[ "$TARGET" =~ ^[a-zA-Z0-9_.-]+@[a-zA-Z0-9.-]+$ ]] || { echo "SSH target không hợp lệ." >&2; exit 1; }
read -r -p "SSH port [22]: " SSH_PORT
if [[ -z "$SSH_PORT" ]]; then SSH_PORT=22; fi
[[ "$SSH_PORT" =~ ^[0-9]{1,5}$ ]] && (( SSH_PORT>=1 && SSH_PORT<=65535 )) || { echo "SSH port không hợp lệ." >&2; exit 1; }
set_env(){ local key="$1" value="$2"; if grep -q "^$key=" .env; then sed -i "s|^$key=.*|$key=$value|" .env; else printf '%s=%s\n' "$key" "$value" >> .env; fi; }
set_env NODE_ENV production
set_env HOST 127.0.0.1
set_env SIM_HOST 127.0.0.1
set_env CORS_ORIGINS "https://$DOMAIN"
set_env TRUST_PROXY_HOPS 1
set_env PORT 8787
set_env SIM_PORT 8790
chmod 600 .env
cat > .termux-tunnel.env <<EOF
TERMUX_DOMAIN=$DOMAIN
TERMUX_SSH_TARGET=$TARGET
TERMUX_SSH_PORT=$SSH_PORT
EOF
chmod 600 .termux-tunnel.env
rm -f .termux-lan.env
echo
echo "Đã cấu hình production origin https://$DOMAIN."
echo "API và simulation vẫn chỉ bind loopback; không mở cổng 8787/8790 ra Internet."
echo "Trên VPS cài Nginx theo ops/nginx/termux-reverse-tunnel.conf."
echo "Mở một phiên Termux chạy: bash scripts/termux-start.sh"
echo "Mở phiên Termux thứ hai chạy: bash scripts/termux-tunnel.sh"
echo "Đảm bảo VPS có Nginx + TLS certificate và SSH port-forward được phép."
echo "Sau khi đổi NODE_ENV sang production, truy cập game qua https://$DOMAIN, không dùng HTTP localhost."
