#!/usr/bin/env bash
# =============================================================================
#  deploy.sh — อัปเดตเซิร์ฟเวอร์ Absolute-Design แบบ Zero-Downtime + Backup DB ทุกครั้ง
#  (Next.js + Prisma + PostgreSQL/Neon + PM2)
#
#  ขั้นตอน:
#    1) Lock กันรันซ้อน
#    2) Backup ฐานข้อมูลด้วย pg_dump (ถ้า backup ล้มเหลว → หยุดทันที ไม่ deploy)
#       รหัสผ่านส่งผ่าน .pgpass ชั่วคราว (600) ไม่อยู่บน command line · เข้ารหัสด้วย age/gpg ถ้าตั้ง
#       BACKUP_AGE_RECIPIENT / BACKUP_GPG_RECIPIENT ใน deploy.conf
#       (สำคัญก่อน deploy migration ที่แก้ข้อมูล เช่น 20261208160000_unify_products)
#    3) ดึงโค้ดใหม่ลง releases/<timestamp>   ← เว็บเดิมยังรันจาก current/ ตามปกติ
#    4) npm ci --ignore-scripts (+ rebuild เฉพาะแพ็กเกจที่อนุญาต, prisma generate)
#       → prisma migrate deploy → npm run build:prod ในโฟลเดอร์ใหม่
#       ← เว็บไม่ล่มระหว่าง build เพราะไม่ได้แตะโฟลเดอร์ที่รันอยู่
#    5) สลับ symlink current -> release ใหม่ (atomic)
#    6) pm2 reload (cluster mode 1 instance: PM2 เปิด process ใหม่ให้พร้อมก่อนแล้วจึงปิดตัวเก่า → ไม่มี downtime
#       ใช้ instance เดียวเพราะ cache ของ Next (revalidateTag) อยู่ในหน่วยความจำของแต่ละ process — ดู ecosystem.config.js)
#    7) Health check → ถ้าไม่ผ่าน rollback กลับ release เดิมอัตโนมัติ
#    8) ลบ release / backup เก่า
#
#  โครงสร้างโฟลเดอร์บนเซิร์ฟเวอร์:
#    $BASE_DIR/
#      ├── current -> releases/20261204_204500   (symlink ที่ PM2 รัน)
#      ├── releases/                             (แต่ละเวอร์ชัน)
#      ├── shared/.env.prod                      (ไฟล์ env จริงของ production)
#      ├── backups/                              (ไฟล์ backup DB)
#      └── logs/
#
#  ต้องมี SECRET_BOX_KEY ใน shared/.env.prod (สร้างด้วย openssl rand -base64 32) — ไม่มี = ไม่ deploy
#
#  การใช้งาน:  ./deploy.sh            (deploy branch main)
#              ./deploy.sh develop    (ระบุ branch)
#  ค่าตั้งค่าเขียนทับได้ในไฟล์ deploy.conf ที่อยู่ข้างสคริปต์นี้ (ไฟล์นี้ถูก source — ต้องเป็นของ
#  user ที่ deploy และ chmod 600; อยู่ใน .gitignore ห้าม commit)
# =============================================================================
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
[[ -f "$SCRIPT_DIR/deploy.conf" ]] && source "$SCRIPT_DIR/deploy.conf"

# ============================== CONFIG =======================================
APP_NAME="${APP_NAME:-absolute}"                    # ชื่อ process ใน PM2 (ตรงกับ ecosystem.config.js)
BASE_DIR="${BASE_DIR:-/var/www/absolute}"
REPO_URL="${REPO_URL:-git@github.com:nasongwut/Absolute-Design.git}"
BRANCH="${1:-${BRANCH:-main}}"

KEEP_RELEASES="${KEEP_RELEASES:-5}"                 # เก็บ release ย้อนหลังกี่ชุด
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}" # เก็บ backup กี่วัน

# ไฟล์/โฟลเดอร์ที่ใช้ร่วมกันทุก release (อยู่ใน $BASE_DIR/shared)
SHARED_FILES=("${SHARED_FILES[@]:-.env.prod}")
SHARED_DIRS=("${SHARED_DIRS[@]:-}")

# ---- Database ----
# อ่าน DATABASE_URL (และ DIRECT_URL ถ้ามี) จาก shared/.env.prod อัตโนมัติ
DB_ENV_FILE="${DB_ENV_FILE:-$BASE_DIR/shared/.env.prod}"
DB_BACKUP_URL="${DB_BACKUP_URL:-}"                  # ตั้งเองได้ ถ้าไม่ตั้งจะคำนวณจาก .env.prod
PG_DUMP_BIN="${PG_DUMP_BIN:-pg_dump}"               # เช่น /usr/lib/postgresql/17/bin/pg_dump
BACKUP_AGE_RECIPIENT="${BACKUP_AGE_RECIPIENT:-}"    # age public key (age1...) → backup เข้ารหัส (.dump.age)
BACKUP_GPG_RECIPIENT="${BACKUP_GPG_RECIPIENT:-}"    # หรือ gpg recipient (ต้อง import public key ไว้แล้ว)
# ถ้า deploy.conf ไม่ได้ตั้ง recipient: ใช้ค่าจากไฟล์ตั้งค่า backup รายคืน (Install_server.sh) ถ้าอ่านได้
BACKUP_CONF="${BACKUP_CONF:-/etc/${APP_NAME}-backup.conf}"
APP_ENV_FILE="${APP_ENV_FILE:-$BASE_DIR/shared/.env.prod}" # env ของแอป (ต้องมี SECRET_BOX_KEY)

# ---- Build / Run ----
INSTALL_CMD="${INSTALL_CMD:-}"                      # ว่าง = npm ci --ignore-scripts + rebuild เฉพาะ REBUILD_PKGS + prisma generate
REBUILD_PKGS="${REBUILD_PKGS:-@prisma/engines prisma esbuild puppeteer}"
MIGRATE_CMD="${MIGRATE_CMD:-npm run db:deploy:prod}" # เว้นว่าง = ไม่รัน migration
BUILD_CMD="${BUILD_CMD:-npm run build:prod}"
PM2_ECOSYSTEM="${PM2_ECOSYSTEM:-ecosystem.config.js}"

# ---- Health check ----
HEALTHCHECK_URL="${HEALTHCHECK_URL:-http://127.0.0.1:3000/}"
HEALTHCHECK_RETRIES="${HEALTHCHECK_RETRIES:-20}"
HEALTHCHECK_DELAY="${HEALTHCHECK_DELAY:-3}"
# =============================================================================

TS="$(date +%Y%m%d_%H%M%S)"
RELEASES_DIR="$BASE_DIR/releases"
SHARED_DIR="$BASE_DIR/shared"
BACKUP_DIR="$BASE_DIR/backups"
LOG_DIR="$BASE_DIR/logs"
CURRENT_LINK="$BASE_DIR/current"
NEW_RELEASE="$RELEASES_DIR/$TS"
PREV_RELEASE=""
SWITCHED=0
MIGRATED=0
BACKUP_FILE=""

mkdir -p "$RELEASES_DIR" "$SHARED_DIR" "$BACKUP_DIR" "$LOG_DIR"
LOG_FILE="$LOG_DIR/deploy_$TS.log"
exec > >(tee -a "$LOG_FILE") 2>&1

# ------------------------------ helpers --------------------------------------
c_info="\033[1;34m"; c_ok="\033[1;32m"; c_warn="\033[1;33m"; c_err="\033[1;31m"; c_end="\033[0m"
log()  { echo -e "${c_info}[$(date +%H:%M:%S)] $*${c_end}"; }
ok()   { echo -e "${c_ok}[$(date +%H:%M:%S)] ✔ $*${c_end}"; }
warn() { echo -e "${c_warn}[$(date +%H:%M:%S)] ⚠ $*${c_end}"; }
die()  { echo -e "${c_err}[$(date +%H:%M:%S)] ✘ $*${c_end}"; exit 1; }

require() { command -v "$1" >/dev/null 2>&1 || die "ไม่พบคำสั่ง '$1' กรุณาติดตั้งก่อน"; }

# อ่านค่าตัวแปรจากไฟล์ .env (ไม่ต้อง source ทั้งไฟล์) — ไม่มี key / ไม่มีไฟล์ = ค่าว่าง (ไม่ fail)
# (grep ไม่เจอ = exit 1 ซึ่งภายใต้ pipefail จะทำให้ $(env_get ...) ล้มทั้งสคริปต์ จึงต้อง || true)
env_get() {
  local key="$1" file="$2"
  [[ -f "$file" ]] || return 0
  { grep -E "^[[:space:]]*(export[[:space:]]+)?${key}=" "$file" || true; } | tail -n1 \
    | sed -E "s/^[[:space:]]*(export[[:space:]]+)?${key}=//; s/^[\"']//; s/[\"'][[:space:]]*$//"
}

switch_current() {   # สลับ symlink แบบ atomic (ไม่มีช่วงที่ current หายไป)
  ln -sfn "$1" "$CURRENT_LINK.tmp"
  mv -Tf "$CURRENT_LINK.tmp" "$CURRENT_LINK"
}

pm2_reload() {
  # startOrReload: ครั้งแรกจะ start, ครั้งต่อไปจะ reload ทีละ instance
  # และอ่าน ecosystem.config.js ใหม่ทุกครั้ง (ค่าใน .env.prod ที่แก้จะมีผล)
  (cd "$CURRENT_LINK" && pm2 startOrReload "$PM2_ECOSYSTEM" --env production --update-env)
  pm2 save >/dev/null
}

health_check() {
  local i code
  for ((i = 1; i <= HEALTHCHECK_RETRIES; i++)); do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$HEALTHCHECK_URL" || true)"
    if [[ "$code" =~ ^(2|3)[0-9][0-9]$ ]]; then
      ok "Health check ผ่าน (HTTP $code)"
      return 0
    fi
    warn "Health check ครั้งที่ $i/$HEALTHCHECK_RETRIES ได้ HTTP ${code:-000} — รอ ${HEALTHCHECK_DELAY}s"
    sleep "$HEALTHCHECK_DELAY"
  done
  return 1
}

on_error() {
  local exit_code=$?
  [[ -n "${PGPASS_TMP:-}" ]] && rm -f "$PGPASS_TMP"
  echo
  if [[ $SWITCHED -eq 0 ]]; then
    warn "Deploy ล้มเหลวก่อนสลับเวอร์ชัน — เว็บยังรันเวอร์ชันเดิมตามปกติ"
    [[ -d "$NEW_RELEASE" ]] && rm -rf "$NEW_RELEASE" && warn "ลบ release ที่ล้มเหลว: $NEW_RELEASE"
  fi
  [[ $MIGRATED -eq 1 ]] && warn "มีการรัน migration ไปแล้ว หากต้องคืนค่า DB ให้ใช้ไฟล์: $BACKUP_FILE"
  [[ -n "$BACKUP_FILE" ]] && warn "Backup DB ล่าสุด: $BACKUP_FILE"
  echo -e "${c_err}Deploy FAILED (exit $exit_code) — ดู log: $LOG_FILE${c_end}"
  exit "$exit_code"
}
trap on_error ERR
# .pgpass ชั่วคราวต้องถูกลบเสมอ — ทั้งจบปกติ, error, Ctrl+C หรือถูก kill
cleanup_tmp() {
  if [[ -n "${PGPASS_TMP:-}" ]]; then rm -f "$PGPASS_TMP"; fi
  return 0
}
trap cleanup_tmp EXIT
trap 'cleanup_tmp; trap - ERR; echo -e "${c_err}ยกเลิก (signal) — ดู log: $LOG_FILE${c_end}"; exit 130' INT TERM

# ------------------------------ 0. Lock --------------------------------------
exec 9>"$BASE_DIR/.deploy.lock"
flock -n 9 || die "มีการ deploy อื่นกำลังทำงานอยู่"

log "===== เริ่ม Deploy $APP_NAME (branch: $BRANCH) ====="
for c in git node npm pm2 curl flock "$PG_DUMP_BIN"; do require "$c"; done

# SECRET_BOX_KEY จำเป็นใน production (lib/secret-box.ts ไม่ยอมเข้ารหัสค่าลับถ้าไม่มี) — ตรวจก่อนแตะอะไร
if [[ -z "$(env_get SECRET_BOX_KEY "$APP_ENV_FILE")" ]]; then
  die "ไม่พบ SECRET_BOX_KEY ใน $APP_ENV_FILE — ยกเลิก deploy
    เพิ่มด้วย:  umask 077; printf 'SECRET_BOX_KEY=\"%s\"\\\\n' \"\$(openssl rand -base64 32)\" >> $APP_ENV_FILE
    แล้วเก็บสำเนาไว้นอกเซิร์ฟเวอร์ (password manager) — ทำหาย = ต้องกรอก Microsoft client secret ใหม่"
fi

# recipient สำหรับเข้ารหัส backup: deploy.conf ก่อน แล้วค่อยไฟล์ตั้งค่า backup รายคืน (อ่านแบบข้อมูล ไม่ source)
if [[ -z "$BACKUP_AGE_RECIPIENT$BACKUP_GPG_RECIPIENT" && -r "$BACKUP_CONF" ]]; then
  BACKUP_AGE_RECIPIENT="$(env_get BACKUP_AGE_RECIPIENT "$BACKUP_CONF")"
  BACKUP_GPG_RECIPIENT="$(env_get BACKUP_GPG_RECIPIENT "$BACKUP_CONF")"
fi
[[ -L "$CURRENT_LINK" ]] && PREV_RELEASE="$(readlink -f "$CURRENT_LINK")"

# ------------------------------ 1. Backup DB ---------------------------------
# สร้าง URL สำหรับ pg_dump:
#  - ใช้ DIRECT_URL ถ้ามี ไม่งั้นใช้ DATABASE_URL แล้วตัด "-pooler" ของ Neon ออก
#    (pg_dump ผ่าน pooler ไม่ได้ เหมือน prisma migrate)
#  - เก็บไว้เฉพาะพารามิเตอร์ที่ libpq รู้จัก (sslmode, channel_binding)
#    ตัดพารามิเตอร์ของ Prisma เช่น schema, connection_limit, pgbouncer ทิ้ง
build_backup_url() {
  local url base query out="" p
  url="$(env_get DIRECT_URL "$DB_ENV_FILE")"
  [[ -z "$url" ]] && url="$(env_get DATABASE_URL "$DB_ENV_FILE")"
  [[ -z "$url" ]] && die "ไม่พบ DATABASE_URL ใน $DB_ENV_FILE"
  url="${url/-pooler./.}"
  base="${url%%\?*}"
  if [[ "$url" == *\?* ]]; then
    query="${url#*\?}"
    IFS='&' read -ra params <<< "$query"
    for p in "${params[@]}"; do
      case "$p" in sslmode=*|channel_binding=*) out+="${out:+&}$p" ;; esac
    done
  fi
  echo "${base}${out:+?$out}"
}

# แยก URL เป็นตัวแปร libpq (PGHOST/PGPORT/PGUSER/PGDATABASE/PGSSLMODE...) + .pgpass ชั่วคราว (600)
# → รหัสผ่านไม่อยู่บน command line (ps / history) และไม่อยู่ใน log
PGPASS_TMP=""
pg_env_from_url() {
  local parts pw
  parts="$(DBURL="$1" node -e '
    const u = new URL(process.env.DBURL), d = decodeURIComponent, q = u.searchParams;
    process.stdout.write([u.hostname || "127.0.0.1", u.port || "5432", d(u.username), d(u.pathname.replace(/^\/+/, "")),
      q.get("sslmode") || "", q.get("channel_binding") || "", d(u.password)].join("\n"));')"
  { IFS= read -r PGHOST; IFS= read -r PGPORT; IFS= read -r PGUSER; IFS= read -r PGDATABASE
    IFS= read -r PGSSLMODE; IFS= read -r PGCHANNELBINDING; IFS= read -r pw || true; } <<<"$parts"
  export PGHOST PGPORT PGUSER PGDATABASE
  if [[ -n "$PGSSLMODE" ]]; then export PGSSLMODE; else unset PGSSLMODE; fi
  if [[ -n "$PGCHANNELBINDING" ]]; then export PGCHANNELBINDING; else unset PGCHANNELBINDING; fi
  PGPASS_TMP="$(mktemp "${TMPDIR:-/tmp}/deploy-pgpass.XXXXXX")"; chmod 600 "$PGPASS_TMP"
  pw="${pw//\\/\\\\}"; pw="${pw//:/\\:}"
  printf '*:*:*:*:%s\n' "$pw" >"$PGPASS_TMP"
  export PGPASSFILE="$PGPASS_TMP"
}
pg_env_clear() {
  [[ -n "$PGPASS_TMP" ]] && rm -f "$PGPASS_TMP"
  PGPASS_TMP=""
  unset PGPASSFILE PGHOST PGPORT PGUSER PGDATABASE PGSSLMODE PGCHANNELBINDING
}

backup_db() {
  log "Backup ฐานข้อมูล PostgreSQL ..."
  local url db_name
  url="${DB_BACKUP_URL:-$(build_backup_url)}"
  pg_env_from_url "$url"
  db_name="$PGDATABASE"
  BACKUP_FILE="$BACKUP_DIR/${db_name}_${TS}.dump"

  # -Fc = custom format (บีบอัดในตัว, กู้คืนด้วย pg_restore) · เชื่อมต่อผ่านตัวแปร PG* + PGPASSFILE
  ( umask 077; "$PG_DUMP_BIN" -Fc -Z 9 --no-owner --no-privileges -f "$BACKUP_FILE" )
  pg_env_clear

  [[ -s "$BACKUP_FILE" ]] || die "ไฟล์ backup ว่างเปล่า — ยกเลิก deploy"
  # ตรวจว่าไฟล์อ่านได้จริง
  if command -v pg_restore >/dev/null 2>&1; then
    pg_restore --list "$BACKUP_FILE" >/dev/null || die "ไฟล์ backup เสีย — ยกเลิก deploy"
  fi
  chmod 600 "$BACKUP_FILE"

  # เข้ารหัส (ถ้าตั้ง recipient) แล้วลบไฟล์ที่ไม่เข้ารหัส
  if [[ -n "$BACKUP_AGE_RECIPIENT" ]]; then
    require age
    ( umask 077; age -r "$BACKUP_AGE_RECIPIENT" -o "$BACKUP_FILE.age" "$BACKUP_FILE" )
    rm -f "$BACKUP_FILE"; BACKUP_FILE="$BACKUP_FILE.age"
  elif [[ -n "$BACKUP_GPG_RECIPIENT" ]]; then
    require gpg
    ( umask 077; gpg --batch --yes --trust-model always --encrypt -r "$BACKUP_GPG_RECIPIENT" -o "$BACKUP_FILE.gpg" "$BACKUP_FILE" )
    rm -f "$BACKUP_FILE"; BACKUP_FILE="$BACKUP_FILE.gpg"
  else
    warn "Backup ไม่ได้เข้ารหัส (chmod 600) — ตั้ง BACKUP_AGE_RECIPIENT ใน deploy.conf เพื่อเข้ารหัส"
  fi
  chmod 600 "$BACKUP_FILE"
  ok "Backup สำเร็จ: $BACKUP_FILE ($(du -h "$BACKUP_FILE" | cut -f1))"
}
backup_db

# ------------------------------ 2. ดึงโค้ด -------------------------------------
log "Clone โค้ดลง $NEW_RELEASE ..."
git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$NEW_RELEASE"
COMMIT="$(git -C "$NEW_RELEASE" rev-parse --short HEAD)"
echo "$COMMIT" > "$NEW_RELEASE/REVISION"
ok "Commit: $COMMIT"

# ------------------------------ 3. Link shared -------------------------------
log "เชื่อม shared files/dirs ..."
for f in "${SHARED_FILES[@]}"; do
  [[ -z "$f" ]] && continue
  [[ -f "$SHARED_DIR/$f" ]] || die "ไม่พบ $SHARED_DIR/$f (สร้างไฟล์นี้ก่อน deploy ครั้งแรก)"
  mkdir -p "$(dirname "$NEW_RELEASE/$f")"
  ln -sfn "$SHARED_DIR/$f" "$NEW_RELEASE/$f"
done
for d in "${SHARED_DIRS[@]}"; do
  [[ -z "$d" ]] && continue
  mkdir -p "$SHARED_DIR/$d" "$(dirname "$NEW_RELEASE/$d")"
  rm -rf "${NEW_RELEASE:?}/$d"
  ln -sfn "$SHARED_DIR/$d" "$NEW_RELEASE/$d"
done

# ------------------------------ 4. Install / Migrate / Build -----------------
# ทั้งหมดทำใน release ใหม่ — เว็บที่รันอยู่ (current) ไม่ได้รับผลกระทบ
cd "$NEW_RELEASE"

# ใช้ cache ของ Next.js จาก release เดิมเพื่อให้ build เร็วขึ้น
if [[ -n "$PREV_RELEASE" && -d "$PREV_RELEASE/.next/cache" ]]; then
  mkdir -p .next && cp -a "$PREV_RELEASE/.next/cache" .next/ || true
fi

if [[ -n "$INSTALL_CMD" ]]; then
  log "ติดตั้ง dependencies: $INSTALL_CMD"
  $INSTALL_CMD
else
  # ไม่รัน install script ของทุกแพ็กเกจ: rebuild เฉพาะที่อนุญาต แล้ว prisma generate เอง
  # (postinstall ใน package.json = prisma generate + "prisma skills sync" ซึ่งไม่จำเป็นบนเซิร์ฟเวอร์)
  log "ติดตั้ง dependencies: npm ci --ignore-scripts + npm rebuild $REBUILD_PKGS + prisma generate"
  npm ci --ignore-scripts --no-audit --no-fund
  # shellcheck disable=SC2086
  npm rebuild $REBUILD_PKGS
  npx --no-install prisma generate
fi

# รัน migration ก่อน build เพราะ next build อาจ query ฐานข้อมูลด้วย schema ใหม่
# (ควรเขียน migration แบบเพิ่มคอลัมน์/ตาราง เพื่อให้เวอร์ชันเดิมที่ยังรันอยู่ใช้งานต่อได้)
if [[ -n "$MIGRATE_CMD" ]]; then
  log "รัน migration: $MIGRATE_CMD"
  MIGRATED=1
  $MIGRATE_CMD
  ok "Migration สำเร็จ"
fi

log "Build: $BUILD_CMD  (เว็บยังรันเวอร์ชันเดิมอยู่)"
$BUILD_CMD
ok "Build สำเร็จ"

# ------------------------------ 5. Switch + Reload ---------------------------
log "สลับ current -> $NEW_RELEASE"
switch_current "$NEW_RELEASE"
SWITCHED=1

log "Reload PM2 (zero-downtime) ..."
pm2_reload

# ------------------------------ 6. Health check / Rollback -------------------
if ! health_check; then
  warn "Health check ไม่ผ่าน!"
  if [[ -n "$PREV_RELEASE" && -d "$PREV_RELEASE" ]]; then
    warn "Rollback กลับไป $PREV_RELEASE ..."
    switch_current "$PREV_RELEASE"
    pm2_reload
    if health_check; then
      warn "Rollback สำเร็จ — เว็บกลับมาใช้เวอร์ชันเดิมแล้ว"
    else
      echo -e "${c_err}Rollback แล้วแต่ยังเข้าเว็บไม่ได้ ตรวจสอบด่วน: pm2 logs $APP_NAME${c_end}"
    fi
    [[ $MIGRATED -eq 1 ]] && \
      warn "ฐานข้อมูลไม่ได้ถูกย้อนกลับ หากจำเป็นให้กู้คืนจาก: $BACKUP_FILE"
  fi
  trap - ERR
  die "Deploy ล้มเหลว — ดู log: $LOG_FILE"
fi

# ------------------------------ 7. Cleanup -----------------------------------
log "ลบ release เก่า (เก็บไว้ $KEEP_RELEASES ชุด) ..."
cd "$RELEASES_DIR"
ls -1dt */ 2>/dev/null | tail -n +$((KEEP_RELEASES + 1)) | while read -r old; do
  [[ "$(readlink -f "$old")" == "$(readlink -f "$CURRENT_LINK")" ]] && continue
  rm -rf "${RELEASES_DIR:?}/$old"
  echo "  - ลบ $old"
done

log "ลบ backup ที่เก่ากว่า $BACKUP_RETENTION_DAYS วัน ..."
find "$BACKUP_DIR" -type f \( -name '*.dump' -o -name '*.dump.age' -o -name '*.dump.gpg' \) -mtime +"$BACKUP_RETENTION_DAYS" -print -delete
find "$LOG_DIR" -type f -name 'deploy_*.log' -mtime +30 -delete

trap - ERR
echo
ok "===== Deploy สำเร็จ ====="
echo "  Release : $NEW_RELEASE"
echo "  Commit  : $COMMIT"
echo "  Backup  : $BACKUP_FILE"
echo "  Log     : $LOG_FILE"
echo
echo "  กู้คืน DB (ถ้าจำเป็น — ข้อมูลที่เขียนหลัง backup จะหาย):"
echo "    (.age: age -d -i <key> $BACKUP_FILE > /tmp/db.dump · .gpg: gpg -d ...)"
echo "    pg_restore --clean --if-exists --no-owner -h <host> -U <user> -d <db> <file.dump>"
echo "    (รหัสผ่านจาก ~/.pgpass หรือพิมพ์เมื่อถูกถาม — อย่าใส่ URL ที่มีรหัสผ่านบน command line)"
