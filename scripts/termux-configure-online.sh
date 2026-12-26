#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[[ -n "${PREFIX:-}" && -x "$PREFIX/bin/pkg" ]] || { echo "Run inside the official Termux app." >&2; exit 1; }
[[ -f .env ]] || { echo "Run scripts/termux-install.sh first." >&2; exit 1; }

read -r -p "API domain trên VPS (ví dụ game.tenmiencuaban.vn; không nhập https://): " PUBLIC_HOST
PUBLIC_HOST="$(printf '%s' "$PUBLIC_HOST" | tr '[:upper:]' '[:lower:]')"
ENDPOINT_KIND="$(node scripts/validate-public-endpoint.mjs "$PUBLIC_HOST" | awk '{print $1}')"

read -r -p "Website origin Neocities (ví dụ https://tenmiencuaban.vn): " SITE_ORIGIN
SITE_ORIGIN="$(node --input-type=module -e '
const raw=String(process.argv[1]||"").trim();
let u;try{u=new URL(raw)}catch{throw new Error("Website origin không hợp lệ.")}
if(u.protocol!=="https:"||u.username||u.password||u.pathname!=="/"||u.search||u.hash)throw new Error("Website origin phải là HTTPS origin thuần, không có đường dẫn/query.");
process.stdout.write(u.origin);
' "$SITE_ORIGIN")"
SITE_HOST="$(node --input-type=module -e 'process.stdout.write(new URL(process.argv[1]).hostname)' "$SITE_ORIGIN")"
if [[ "$PUBLIC_HOST" != "$SITE_HOST" && "$PUBLIC_HOST" != *".$SITE_HOST" ]]; then
  echo "API domain phải nằm cùng website domain (ví dụ game.tenmiencuaban.vn dưới tenmiencuaban.vn), để cookie phiên SameSite hoạt động an toàn." >&2
  exit 1
fi

read -r -p "SSH target VPS (user@IPv4 hoặc user@hostname): " TARGET
[[ "$TARGET" =~ ^[a-zA-Z0-9_.-]+@[a-zA-Z0-9.-]+$ ]] || { echo "SSH target không hợp lệ." >&2; exit 1; }
read -r -p "SSH port [22]: " SSH_PORT
if [[ -z "$SSH_PORT" ]]; then SSH_PORT=22; fi
[[ "$SSH_PORT" =~ ^[0-9]{1,5}$ ]] && (( SSH_PORT>=1 && SSH_PORT<=65535 )) || { echo "SSH port không hợp lệ." >&2; exit 1; }

set_env(){
  local key="$1" value="$2"
  if grep -q "^$key=" .env; then
    sed -i "s|^$key=.*|$key=$value|" .env
  else
    printf '%s=%s\n' "$key" "$value" >> .env
  fi
}

# Keep the actual API and simulation private on the handset.
set_env NODE_ENV production
set_env HOST 127.0.0.1
set_env SIM_HOST 127.0.0.1
set_env CORS_ORIGINS "$SITE_ORIGIN"
set_env TRUST_PROXY_HOPS 1
set_env PORT 8787
set_env SIM_PORT 8790
chmod 600 .env

cat > .termux-tunnel.env <<EOF
TERMUX_DOMAIN=$PUBLIC_HOST
TERMUX_SITE_ORIGIN=$SITE_ORIGIN
TERMUX_SSH_TARGET=$TARGET
TERMUX_SSH_PORT=$SSH_PORT
EOF
chmod 600 .termux-tunnel.env
rm -f .termux-lan.env

echo
echo "Đã cấu hình API origin https://$PUBLIC_HOST ($ENDPOINT_KIND)."
echo "Neocities website origin: $SITE_ORIGIN"
echo "CORS chỉ cho phép đúng website Neocities: $SITE_ORIGIN"
if [[ "$ENDPOINT_KIND" == "PUBLIC_IPV4" ]]; then
  echo "Địa chỉ trên phải là IPv4 public tĩnh của VPS, không phải IP mạng của điện thoại."
  echo "HTTPS IP cần Let's Encrypt IP certificate: Certbot >=5.4, profile shortlived (chứng chỉ khoảng 6 ngày) và tự động renew."
  echo "Xem docs/TERMUX.md mục 'Dùng IPv4 public của VPS không cần mua domain'."
else
  echo "Đảm bảo DNS A record của $PUBLIC_HOST trỏ tới IPv4 public của VPS."
  echo "Cấp TLS certificate cho domain trên VPS bằng Certbot."
fi
echo "API và simulation vẫn chỉ bind loopback; không mở cổng 8787/8790 ra Internet."
echo "Trên VPS cài Nginx theo ops/nginx/termux-reverse-tunnel.conf và cấu hình TLS."
echo "Mở một phiên Termux chạy: bash scripts/termux-start.sh"
echo "Mở phiên Termux thứ hai chạy: bash scripts/termux-tunnel.sh"
echo "VPS cần nhận được TCP 80/443 và SSH; SSH server phải cho phép remote forwarding."
echo "Website chính: $SITE_ORIGIN (Neocities custom domain)."
echo "API + WebSocket: https://$PUBLIC_HOST và wss://$PUBLIC_HOST/ws."
echo "DNS website apex trỏ theo giá trị Neocities cung cấp; DNS API subdomain trỏ tới VPS."
echo "Người chơi mở website Neocities; không dùng IP LAN 192.168.1.13."
