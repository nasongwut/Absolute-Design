#!/usr/bin/env bash
# =============================================================================
#  install-pm2.sh — เตรียมเซิร์ฟเวอร์ (Ubuntu / Debian) สำหรับ Absolute-Design
#
#  ติดตั้ง/ตั้งค่า:
#    1) Node.js LTS (ผ่าน NodeSource) ถ้ายังไม่มีหรือเวอร์ชันต่ำกว่าที่กำหนด
#    2) PM2 + pm2-logrotate
#    3) PM2 startup (systemd) ให้แอปรันอัตโนมัติเมื่อเครื่องรีบูต
#    4) postgresql-client (pg_dump) เวอร์ชันตรงกับ Neon — deploy.sh ใช้ backup DB
#    5) โครงสร้างโฟลเดอร์ /var/www/absolute (releases, shared, backups, logs)
#
#  การใช้งาน (รันด้วย sudo จาก user ที่จะใช้ deploy):
#    sudo ./install-pm2.sh
#    sudo DEPLOY_USER=deploy NODE_MAJOR=24 PG_MAJOR=17 ./install-pm2.sh
# =============================================================================
set -Eeuo pipefail

# ============================== CONFIG =======================================
DEPLOY_USER="${DEPLOY_USER:-${SUDO_USER:-$(whoami)}}" # user ที่รัน PM2 / deploy
NODE_MAJOR="${NODE_MAJOR:-24}"                       # Next.js 16 ต้องใช้ Node >= 20.9
PG_MAJOR="${PG_MAJOR:-17}"                           # ต้อง >= เวอร์ชัน Postgres ของ Neon
BASE_DIR="${BASE_DIR:-/var/www/absolute}"
INSTALL_PG_CLIENT="${INSTALL_PG_CLIENT:-1}"          # 0 = ข้าม
# =============================================================================

c_info="\033[1;34m"; c_ok="\033[1;32m"; c_warn="\033[1;33m"; c_err="\033[1;31m"; c_end="\033[0m"
log()  { echo -e "${c_info}==> $*${c_end}"; }
ok()   { echo -e "${c_ok}✔ $*${c_end}"; }
warn() { echo -e "${c_warn}⚠ $*${c_end}"; }
die()  { echo -e "${c_err}✘ $*${c_end}"; exit 1; }
trap 'die "ติดตั้งล้มเหลวที่บรรทัด $LINENO"' ERR

[[ $EUID -eq 0 ]] || die "กรุณารันด้วย sudo: sudo $0"
command -v apt-get >/dev/null || die "สคริปต์นี้รองรับ Ubuntu / Debian (apt) เท่านั้น"
id "$DEPLOY_USER" >/dev/null 2>&1 || die "ไม่พบ user '$DEPLOY_USER'"
[[ "$DEPLOY_USER" == "root" ]] && warn "กำลังตั้งค่าให้ PM2 รันด้วย root — แนะนำให้ใช้ user ธรรมดา (sudo จาก user นั้น)"

DEPLOY_HOME="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)"
export DEBIAN_FRONTEND=noninteractive

as_user() { sudo -u "$DEPLOY_USER" -H env PATH="$PATH" "$@"; }

# ------------------------------ 1. แพ็กเกจพื้นฐาน ------------------------------
log "อัปเดตแพ็กเกจพื้นฐาน ..."
apt-get update -y
apt-get install -y ca-certificates curl gnupg git build-essential util-linux lsb-release

# ------------------------------ 2. Node.js -----------------------------------
current_node_major=0
if command -v node >/dev/null 2>&1; then
  current_node_major="$(node -p 'process.versions.node.split(".")[0]')"
fi

if (( current_node_major < NODE_MAJOR )); then
  log "ติดตั้ง Node.js ${NODE_MAJOR}.x (เดิม: ${current_node_major:-ไม่มี}) ..."
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
else
  ok "มี Node.js $(node -v) อยู่แล้ว"
fi
ok "Node $(node -v) / npm $(npm -v)"

# ------------------------------ 3. PM2 ---------------------------------------
log "ติดตั้ง PM2 ..."
npm install -g pm2@latest
PM2_BIN="$(command -v pm2)"
ok "PM2 $(pm2 -v)"

log "ตั้งค่า PM2 startup (systemd) สำหรับ user '$DEPLOY_USER' ..."
env PATH="$PATH:$(dirname "$(command -v node)")" \
  "$PM2_BIN" startup systemd -u "$DEPLOY_USER" --hp "$DEPLOY_HOME" >/dev/null
systemctl enable "pm2-${DEPLOY_USER}" >/dev/null 2>&1 || true
ok "PM2 จะเริ่มเองเมื่อเครื่องรีบูต (service: pm2-${DEPLOY_USER})"

log "ติดตั้ง pm2-logrotate (กัน log เต็มดิสก์) ..."
as_user pm2 install pm2-logrotate >/dev/null
as_user pm2 set pm2-logrotate:max_size 20M >/dev/null
as_user pm2 set pm2-logrotate:retain 14 >/dev/null
as_user pm2 set pm2-logrotate:compress true >/dev/null
as_user pm2 save >/dev/null
ok "pm2-logrotate: 20MB/ไฟล์ เก็บ 14 ไฟล์ บีบอัด"

# ------------------------------ 4. pg_dump -----------------------------------
if [[ "$INSTALL_PG_CLIENT" == "1" ]]; then
  if command -v "pg_dump" >/dev/null 2>&1 && \
     [[ "$(pg_dump --version | grep -oE '[0-9]+' | head -1)" -ge "$PG_MAJOR" ]]; then
    ok "มี $(pg_dump --version) อยู่แล้ว"
  else
    log "ติดตั้ง postgresql-client-${PG_MAJOR} (จาก repo ทางการของ PostgreSQL) ..."
    install -d /usr/share/postgresql-common/pgdg
    curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc \
      -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc
    echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(lsb_release -cs)-pgdg main" \
      > /etc/apt/sources.list.d/pgdg.list
    apt-get update -y
    apt-get install -y "postgresql-client-${PG_MAJOR}"
    ok "$(pg_dump --version)"
  fi
fi

# ------------------------------ 5. โฟลเดอร์แอป --------------------------------
log "สร้างโครงสร้างโฟลเดอร์ $BASE_DIR ..."
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 755 \
  "$BASE_DIR" "$BASE_DIR/releases" "$BASE_DIR/shared" "$BASE_DIR/logs"
install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 700 "$BASE_DIR/backups"
ok "พร้อมแล้ว: $BASE_DIR"

trap - ERR
echo
ok "===== ติดตั้งเสร็จ ====="
cat <<EOF

ขั้นต่อไป (ทำด้วย user '$DEPLOY_USER'):
  1) วางไฟล์ env production:
       nano $BASE_DIR/shared/.env.prod && chmod 600 $BASE_DIR/shared/.env.prod
  2) ให้เซิร์ฟเวอร์ clone repo ได้ (เพิ่ม deploy key ใน GitHub):
       ssh-keygen -t ed25519 -C "deploy@\$(hostname)"   # แล้วนำ ~/.ssh/id_ed25519.pub ไปใส่
       ssh -T git@github.com
  3) Deploy ครั้งแรก:
       ./deploy.sh
  4) ดูสถานะ:
       pm2 status    |   pm2 logs absolute
EOF
