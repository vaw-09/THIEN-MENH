#!/data/data/com.termux/files/usr/bin/bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[[ -d .git ]] || { echo "Auto-update requires a Git clone." >&2; exit 1; }
[[ -n "${PREFIX:-}" && -x "$PREFIX/bin/pkg" ]] || { echo "Run inside the official Termux app." >&2; exit 1; }
mkdir -p logs data
INTERVAL="${TM_UPDATE_INTERVAL_SECONDS:-90}"
[[ "$INTERVAL" =~ ^[0-9]+$ ]] && (( INTERVAL >= 30 && INTERVAL <= 3600 )) || INTERVAL=90
STATUS="logs/update-status.txt"
LOCK="logs/update.lock"
write_status(){ printf '%s | %s\n' "$(date -Iseconds)" "$*" > "$STATUS.tmp"; mv "$STATUS.tmp" "$STATUS"; }
update_once(){
  if ! mkdir "$LOCK" 2>/dev/null; then return 0; fi
  trap 'rmdir "$LOCK" 2>/dev/null || true' RETURN
  if [[ "$(git branch --show-current)" != "main" ]]; then write_status "Bỏ qua: chỉ tự cập nhật trên nhánh main."; return 0; fi
  if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then write_status "Bỏ qua: phát hiện sửa đổi tracked files tại máy chủ."; return 0; fi
  if ! git fetch --quiet origin main; then write_status "Không thể kiểm tra GitHub; sẽ thử lại."; return 0; fi
  local current target changed backup_done=0
  current="$(git rev-parse HEAD)"
  target="$(git rev-parse FETCH_HEAD)"
  if [[ "$current" == "$target" ]]; then return 0; fi
  if ! git merge-base --is-ancestor "$current" "$target"; then write_status "Bỏ qua: cập nhật không phải fast-forward; cần kiểm tra thủ công."; return 0; fi
  changed="$(git diff --name-only "$current" "$target")"
  if grep -Eq '(^|/)(package\.json|package-lock\.json|\.npmrc)$' <<< "$changed"; then
    write_status "Bản mới thay đổi dependency; tạm dừng tự cập nhật để cài native modules an toàn."
    return 0
  fi
  if [[ -f data/thien-menh.sqlite ]]; then
    if ! npm run backup; then write_status "Backup thất bại; hủy cập nhật."; return 0; fi
    backup_done=1
  fi
  if ! git merge --ff-only "$target"; then
    git reset --hard "$current" >/dev/null 2>&1 || true
    write_status "Fast-forward thất bại; đã giữ nguyên phiên bản cũ."
    return 0
  fi
  local ok=1
  npm run security:scan || ok=0
  npm run verify:game || ok=0
  npm test || ok=0
  if (( ! ok )); then
    git reset --hard "$current"
    write_status "Kiểm thử bản mới thất bại; đã rollback về $current."
    return 0
  fi
  printf '%s\n' "$target" > data/build-id.tmp
  mv data/build-id.tmp data/build-id
  touch logs/restart-required
  write_status "Đã xác minh và cài $target; server đang khởi động lại an toàn. Backup=$backup_done"
}
if [[ "${1:-}" == "--once" ]]; then update_once; exit 0; fi
write_status "Theo dõi cập nhật main mỗi ${INTERVAL}s."
while true; do
  update_once || write_status "Updater gặp lỗi; sẽ thử lại."
  sleep "$INTERVAL"
done
