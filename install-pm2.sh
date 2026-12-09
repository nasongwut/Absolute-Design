#!/usr/bin/env bash
# =============================================================================
#  install-pm2.sh — เตรียมเซิร์ฟเวอร์ (Ubuntu / Debian) สำหรับ Absolute-Design
#
#  ติดตั้ง/ตั้งค่า:
#    1) Node.js LTS จาก apt repo ของ NodeSource (ตรวจ fingerprint ของ signing key + signed-by
#       ไม่ใช้ curl | bash) ถ้ายังไม่มีหรือเวอร์ชันต่ำกว่าที่กำหนด
#    2) PM2 (pin เวอร์ชัน) + pm2-logrotate
#    3) PM2 startup (systemd) ให้แอปรันอัตโนมัติเมื่อเครื่องรีบูต
#    4) postgresql-client (pg_dump) เวอร์ชันตรงกับ Neon — deploy.sh ใช้ backup DB
#       (apt repo ของ PostgreSQL: ตรวจ fingerprint ของ signing key ACCC4CF8 ก่อนใช้ — ไม่ตรง = หยุด)
#    5) โครงสร้างโฟลเดอร์ /var/www/absolute (releases, shared, backups, logs)
#    6) Firewall (UFW): เปิดเฉพาะ SSH + 80/443 (Next.js ฟัง 127.0.0.1 เท่านั้น ดู ecosystem.config.js)
#       → ต้องมี nginx (reverse proxy) หน้าแอปเสมอ — สคริปต์นี้ไม่ได้ติดตั้ง nginx ให้ (ดูขั้นต่อไปตอนจบ)
#
#  การใช้งาน (รันด้วย sudo จาก user ที่จะใช้ deploy):
#    sudo ./install-pm2.sh
#    sudo DEPLOY_USER=deploy NODE_MAJOR=24 PG_MAJOR=17 ./install-pm2.sh
#    sudo ENABLE_UFW=0 ./install-pm2.sh        (ข้ามการตั้ง firewall)
# =============================================================================
set -Eeuo pipefail

# ============================== CONFIG =======================================
DEPLOY_USER="${DEPLOY_USER:-${SUDO_USER:-$(whoami)}}" # user ที่รัน PM2 / deploy
NODE_MAJOR="${NODE_MAJOR:-24}"                       # Next.js 16 ต้องใช้ Node >= 20.9
PG_MAJOR="${PG_MAJOR:-17}"                           # ต้อง >= เวอร์ชัน Postgres ของ Neon
BASE_DIR="${BASE_DIR:-/var/www/absolute}"
INSTALL_PG_CLIENT="${INSTALL_PG_CLIENT:-1}"          # 0 = ข้าม
PM2_VERSION="${PM2_VERSION:-7.1.2}"                  # pin เวอร์ชัน (supply chain) — อัปเดตเองเมื่อพร้อม
PM2_LOGROTATE_VERSION="${PM2_LOGROTATE_VERSION:-3.0.1}"
# signing key ของ NodeSource (https://github.com/nodesource/distributions) — ไม่ตรง = หยุดติดตั้ง
NODESOURCE_KEY_FPR="${NODESOURCE_KEY_FPR:-6F71F525282841EEDAF851B42F59B5F99B1BE0B4}"
# signing key ของ apt repo PostgreSQL (PGDG, key id ACCC4CF8) — ไม่ตรง = หยุดติดตั้ง (เปลี่ยนได้ด้วย env ถ้า PGDG เปลี่ยน key)
PGDG_KEY_FPR="${PGDG_KEY_FPR:-B97B0AFCAA1A47F044F244A07FCC7D46ACCC4CF8}"
ENABLE_UFW="${ENABLE_UFW:-1}"                        # 0 = ไม่ตั้ง firewall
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
# key_fprs FILE → fingerprint ของ primary key ทุกตัวในไฟล์ key (บรรทัดละตัว) — ต้องมีตัวเดียวและตรงกับที่ pin ไว้
key_fprs() { gpg --show-keys --with-colons "$1" 2>/dev/null | awk -F: '/^pub:/{w=1; next} /^fpr:/ && w {print $10; w=0}'; }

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
  log "ติดตั้ง Node.js ${NODE_MAJOR}.x (เดิม: ${current_node_major:-ไม่มี}) จาก apt repo ของ NodeSource ..."
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key -o /tmp/nodesource-repo.asc
  fpr="$(key_fprs /tmp/nodesource-repo.asc)"
  [[ "$fpr" == "$NODESOURCE_KEY_FPR" ]] || die "fingerprint ของ signing key NodeSource ไม่ตรง ($fpr) — หยุดติดตั้ง"
  gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg /tmp/nodesource-repo.asc
  chmod 644 /etc/apt/keyrings/nodesource.gpg; rm -f /tmp/nodesource-repo.asc
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  printf 'Package: nodejs\nPin: origin deb.nodesource.com\nPin-Priority: 600\n' > /etc/apt/preferences.d/nodesource
  apt-get update -y
  apt-get install -y nodejs
else
  ok "มี Node.js $(node -v) อยู่แล้ว"
fi
ok "Node $(node -v) / npm $(npm -v)"

# ------------------------------ 3. PM2 ---------------------------------------
log "ติดตั้ง PM2 ${PM2_VERSION} ..."
npm install -g "pm2@${PM2_VERSION}"
PM2_BIN="$(command -v pm2)"
ok "PM2 $(pm2 -v)"

log "ตั้งค่า PM2 startup (systemd) สำหรับ user '$DEPLOY_USER' ..."
env PATH="$PATH:$(dirname "$(command -v node)")" \
  "$PM2_BIN" startup systemd -u "$DEPLOY_USER" --hp "$DEPLOY_HOME" >/dev/null
systemctl enable "pm2-${DEPLOY_USER}" >/dev/null 2>&1 || true
ok "PM2 จะเริ่มเองเมื่อเครื่องรีบูต (service: pm2-${DEPLOY_USER})"

log "ติดตั้ง pm2-logrotate (กัน log เต็มดิสก์) ..."
as_user pm2 install "pm2-logrotate@${PM2_LOGROTATE_VERSION}" >/dev/null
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
    pgdg_tmp="$(mktemp)"
    curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc -o "$pgdg_tmp"
    fpr="$(key_fprs "$pgdg_tmp")"
    if [[ "$fpr" != "$PGDG_KEY_FPR" ]]; then
      rm -f "$pgdg_tmp"
      die "fingerprint ของ signing key PostgreSQL (PGDG) ไม่ตรง (${fpr:-อ่านไม่ได้} ≠ $PGDG_KEY_FPR) — หยุดติดตั้ง"
    fi
    install -m 644 "$pgdg_tmp" /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc; rm -f "$pgdg_tmp"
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

# ------------------------------ 6. Firewall ----------------------------------
if [[ "$ENABLE_UFW" == "1" ]]; then
  log "ตั้งค่า firewall (UFW): SSH + HTTP/HTTPS เท่านั้น ..."
  apt-get install -y ufw
  ssh_ports="$(sshd -T 2>/dev/null | awk '/^port /{print $2}' | sort -u)"
  for p in ${ssh_ports:-22}; do ufw allow "${p}/tcp" >/dev/null; done   # เปิด SSH ก่อน enable กันล็อกตัวเอง
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw --force enable >/dev/null
  ok "UFW: เปิด SSH (${ssh_ports:-22}) 80 443 · port 3000 ไม่เปิดสู่ภายนอก"
else
  warn "ข้ามการตั้ง UFW (ENABLE_UFW=0) — ตรวจว่า port 3000 ไม่เปิดสู่อินเทอร์เน็ต"
fi

# ------------------------------ 7. ตรวจ SECRET_BOX_KEY ------------------------
ENV_PROD="$BASE_DIR/shared/.env.prod"
if [[ -f "$ENV_PROD" ]] && ! grep -qE '^[[:space:]]*(export[[:space:]]+)?SECRET_BOX_KEY=["'"'"']?[A-Za-z0-9+/_=-]{20,}' "$ENV_PROD"; then
  warn "$ENV_PROD ยังไม่มี SECRET_BOX_KEY — deploy.sh จะไม่ยอม deploy จนกว่าจะเพิ่ม:"
  warn "  umask 077; printf 'SECRET_BOX_KEY=\"%s\"\\\\n' \"\$(openssl rand -base64 32)\" >> $ENV_PROD"
fi

trap - ERR
echo
ok "===== ติดตั้งเสร็จ ====="
cat <<EOF

ขั้นต่อไป (ทำด้วย user '$DEPLOY_USER'):
  1) วางไฟล์ env production (ดูตัวแปรทั้งหมดใน .env.example):
       nano $BASE_DIR/shared/.env.prod && chmod 600 $BASE_DIR/shared/.env.prod
     ต้องมี SECRET_BOX_KEY (สร้างด้วย: openssl rand -base64 32) และเก็บสำเนาไว้นอกเซิร์ฟเวอร์/นอกชุด backup
     — ไม่มี SECRET_BOX_KEY = deploy.sh ไม่ยอม deploy และแอปไม่ยอมเข้ารหัสค่าลับ (production)
  2) ติดตั้ง nginx เป็น reverse proxy (จำเป็น): Next.js ฟังเฉพาะ 127.0.0.1:3000 จึงเข้าจากภายนอกตรง ๆ ไม่ได้
       sudo apt-get install -y nginx certbot python3-certbot-nginx
     แล้วตั้ง site ให้ proxy_pass ไป http://127.0.0.1:3000 พร้อม header X-Real-IP / X-Forwarded-For /
     X-Forwarded-Proto (แอปใช้ X-Real-IP เป็น IP ผู้ใช้) — ตัวอย่างครบ (rate limit, keepalive) ใน scripts/README.md
     หัวข้อ "nginx สำหรับ deploy.sh ที่ root" · ออก SSL: sudo certbot --nginx -d <domain> --redirect
  3) ให้เซิร์ฟเวอร์ clone repo ได้ (เพิ่ม deploy key ใน GitHub):
       ssh-keygen -t ed25519 -C "deploy@\$(hostname)"   # แล้วนำ ~/.ssh/id_ed25519.pub ไปใส่
       ssh -T git@github.com    # fingerprint ของ GitHub ต้องเป็น SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU
  4) Deploy ครั้งแรก:
       ./deploy.sh
  5) ดูสถานะ:
       pm2 status    |   pm2 logs absolute
EOF
