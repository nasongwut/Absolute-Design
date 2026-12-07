#!/usr/bin/env bash
# =============================================================================
#  first_deploy.sh — zero-downtime deploy of this Next.js app to the server
#
#  Run from your local machine (any folder inside the project):
#     bash scripts/first_deploy.sh              deploy (first time and every time after)
#     bash scripts/first_deploy.sh --status     show status on the server
#     bash scripts/first_deploy.sh --rollback   go back to the previous release (no downtime)
#     bash scripts/first_deploy.sh --conf <path/server.conf>   choose a server explicitly
#
#  Deploy order
#    1) Check local machine + connect with the SSH key (values from Install_server.sh)
#    2) Backup on the server: every database (pg_dumpall + pg_dump per DB), .env,
#       nginx config, pgAdmin data
#    3) SSH tunnel to PostgreSQL on the server → prisma migrate deploy
#       (+ seed on a fresh database) → npm run build locally
#       (the build reads real production data, so cached pages are correct)
#    4) Pack + upload → unpack to releases/<time> → npm ci on the server
#    5) Blue/green: start the new version on the spare port (old one keeps serving)
#       → health check → point nginx to the new port (graceful reload)
#       → check again through nginx → stop the old version
#    6) On any failure: the old version keeps running, the new one is removed,
#       and if the database was migrated → restore it from the backup in step 2
# =============================================================================
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REL_SCRIPT="${SCRIPT_DIR#"$PROJECT_DIR"/}"
TS="$(date +%Y%m%d-%H%M%S)"

MODE="deploy"; CONF=""
while [ $# -gt 0 ]; do
  case "$1" in
    --status) MODE="status" ;;
    --rollback) MODE="rollback" ;;
    --conf) CONF="${2:-}"; shift ;;
    -h|--help) sed -n '2,27p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1"; exit 1 ;;
  esac
  shift
done

# Tunable with environment variables
HEALTH_PATHS_ENV="${HEALTH_PATHS:-}"              # paths that must return 200 (default: server.conf)
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-120}"           # seconds to wait for the new version
DRAIN_SECONDS="${DRAIN_SECONDS:-15}"              # wait for in-flight requests before stopping the old version
KEEP_RELEASES="${KEEP_RELEASES:-5}"
KEEP_BACKUPS="${KEEP_BACKUPS:-10}"
SKIP_BUILD="${SKIP_BUILD:-0}"                     # 1 = reuse the existing .next build (testing)
SEED="${SEED:-auto}"                              # auto = seed only a fresh database | always | never
DB_URL_VARS="${DB_URL_VARS:-DATABASE_URL DIRECT_URL}"   # env vars routed through the SSH tunnel during build

# -----------------------------------------------------------------------------
if [ -t 1 ]; then
  C_B=$'\033[1m'; C_G=$'\033[32m'; C_Y=$'\033[33m'; C_R=$'\033[31m'; C_C=$'\033[36m'; C_0=$'\033[0m'
else
  C_B=""; C_G=""; C_Y=""; C_R=""; C_C=""; C_0=""
fi
step() { printf '\n%s==> %s%s\n' "$C_C$C_B" "$*" "$C_0"; }
ok()   { printf '%s✔ %s%s\n' "$C_G" "$*" "$C_0"; }
warn() { printf '%s! %s%s\n' "$C_Y" "$*" "$C_0" >&2; }
err()  { printf '%s✘ %s%s\n' "$C_R" "$*" "$C_0" >&2; }
confirm() {
  local d="${2:-y}" a=""
  read -r -p "$1 [$( [ "$d" = y ] && echo Y/n || echo y/N )]: " a || true
  case "${a:-$d}" in y|Y|yes) return 0 ;; *) return 1 ;; esac
}
sha256() { if command -v shasum >/dev/null; then shasum -a 256 "$1"; else sha256sum "$1"; fi | cut -d' ' -f1; }
port_busy() {
  if command -v lsof >/dev/null; then lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
  else (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; fi
}

TMP_LOCAL="$(mktemp -d "${TMPDIR:-/tmp}/app-deploy.XXXXXX")"; chmod 700 "$TMP_LOCAL"
SSH_CTL="$TMP_LOCAL/ctl"
TUNNEL_OPEN=0
PHASE="init"          # init → backup → migrate → build → upload → start → switch → done
MIGRATED=0
BACKUP_ID=""
LOCKED=0
REL_ID="$TS"         # release being deployed / rolled back to

# -----------------------------------------------------------------------------
# Pick server.conf
# -----------------------------------------------------------------------------
if [ -z "$CONF" ]; then
  confs=()
  for f in "$SCRIPT_DIR"/servers/*/server.conf; do [ -f "$f" ] && confs+=("$f"); done
  if [ "${#confs[@]}" -eq 0 ]; then
    echo "No $REL_SCRIPT/servers/*/server.conf found (created by Install_server.sh) — use --conf <path>"; exit 1
  elif [ "${#confs[@]}" -eq 1 ]; then
    CONF="${confs[0]}"
  else
    echo "Choose a server:"
    i=1; for f in "${confs[@]}"; do echo "  $i) $(basename "$(dirname "$f")")"; i=$((i+1)); done
    read -r -p "Number: " n
    CONF="${confs[$((n-1))]:-}"; [ -n "$CONF" ] || { echo "Invalid choice"; exit 1; }
  fi
fi
[ -f "$CONF" ] || { echo "Not found: $CONF"; exit 1; }
# shellcheck disable=SC1090
. "$CONF"
CONF_DIR="$(cd "$(dirname "$CONF")" && pwd)"
for v in SERVER SSH_PORT NEW_USER LOCAL_KEY APP_NAME APP_DIR APP_PORT; do
  [ -n "${!v:-}" ] || { echo "server.conf is missing $v"; exit 1; }
done
DOMAIN="${DOMAIN:-}"; ENABLE_SSL="${ENABLE_SSL:-n}"
HEALTH_PATHS="${HEALTH_PATHS_ENV:-${HEALTH_PATHS:-/}}"
SITE_FILE="${SITE_FILE:-/etc/nginx/sites-available/$APP_NAME}"
ALT_PORT="${ALT_PORT:-$((APP_PORT + 1))}"
DB_LOCAL_PORT=""

mkdir -p "$CONF_DIR/deploys"; chmod 700 "$CONF_DIR/deploys"
LOG="$CONF_DIR/deploys/$MODE-$TS.log"
exec > >(tee -a "$LOG") 2>&1

# -----------------------------------------------------------------------------
# SSH (one shared connection for the whole script = fast, single auth)
# -----------------------------------------------------------------------------
SSH_OPTS=(-p "$SSH_PORT" -i "$LOCAL_KEY" -o IdentitiesOnly=yes -o BatchMode=yes
          -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o ServerAliveInterval=20
          -o ControlPath="$SSH_CTL")
[ -n "${SSH_KNOWN_HOSTS:-}" ] && SSH_OPTS+=(-o UserKnownHostsFile="$SSH_KNOWN_HOSTS")
rsh() { ssh "${SSH_OPTS[@]}" "$NEW_USER@$SERVER" "$@"; }

# rrt <file> <command> [args] — like rr, but shows output live and also saves it
rrt() { local f="$1"; shift; rr "$@" | tee "$f" | grep -v '_PORT=' || [ "${PIPESTATUS[0]}" = 0 ]; }

# rr <command> [args]  — run the server-side script (sudo password on stdin, first line)
rr() {
  local args="" a
  for a in "$@"; do args+=" $(printf '%q' "$a")"; done
  printf '%s\n' "$SUDO_PASS" | rsh "bash $(printf '%q' "$APP_DIR/bin/deploy-remote.sh")$args"
}

close_tunnel() {
  if [ "$TUNNEL_OPEN" = 1 ]; then
    ssh "${SSH_OPTS[@]}" -O cancel -L "$DB_LOCAL_PORT:127.0.0.1:5432" "$NEW_USER@$SERVER" 2>/dev/null || true
    TUNNEL_OPEN=0
  fi
}

cleanup() {
  close_tunnel
  ssh "${SSH_OPTS[@]}" -O exit "$NEW_USER@$SERVER" >/dev/null 2>&1 || true
  rm -rf "$TMP_LOCAL"
}
trap cleanup EXIT

# Undo on failure — the old version keeps serving the whole time
rollback_on_failure() {
  local reason="$1"
  err "Deploy failed at phase '$PHASE': $reason"
  set +e
  case "$PHASE" in
    start|switch)
      warn "Removing the new version (the old version is still serving)"
      if [ "$MODE" = rollback ]; then rr abort "$REL_ID" keep; else rr abort "$REL_ID"; fi
      ;;
    upload)
      rr abort "$REL_ID" >/dev/null 2>&1
      ;;
  esac
  if [ "$MIGRATED" = 1 ] && [ -n "$BACKUP_ID" ]; then
    warn "The database was changed in this run → restoring it from backup $BACKUP_ID"
    if rr restore-db "$BACKUP_ID"; then ok "Database restored"; else err "Database restore failed — see 'Restore the database manually' in $REL_SCRIPT/README.md"; fi
  fi
  [ "$LOCKED" = 1 ] && rr unlock >/dev/null 2>&1
  err "Result: the site is still running the previous version  |  log: $LOG"
  exit 1
}
on_err() {
  # errors inside a subshell ($(...)) are handled by the parent, so we don't roll back twice
  [ "${BASH_SUBSHELL:-0}" -gt 0 ] && exit 1
  rollback_on_failure "command failed at line $1: $2"
}
trap 'on_err $LINENO "$BASH_COMMAND"' ERR
trap 'trap - ERR; rollback_on_failure "cancelled (Ctrl+C)"' INT TERM

# -----------------------------------------------------------------------------
# Server-side script (uploaded to $APP_DIR/bin/deploy-remote.sh every run)
# -----------------------------------------------------------------------------
write_remote_script() {
  {
    echo '#!/usr/bin/env bash'
    echo 'set -Eeuo pipefail'
    for v in APP_NAME APP_DIR APP_PORT ALT_PORT DOMAIN ENABLE_SSL SITE_FILE HEALTH_PATHS HEALTH_TIMEOUT \
             DRAIN_SECONDS KEEP_RELEASES KEEP_BACKUPS; do
      printf '%s=%q\n' "$v" "${!v-}"
    done
    cat <<'REMOTE'
# ---- read the sudo password from the first stdin line, then drop stdin ----
IFS= read -r SUDO_PASS || SUDO_PASS=""
exec </dev/null
sudo_() { printf '%s\n' "$SUDO_PASS" | sudo -S -p '' "$@"; }

REL_DIR="$APP_DIR/releases"; SHARED="$APP_DIR/shared"; BK_DIR="$APP_DIR/backups"
STATE="$APP_DIR/deploy.state"; LOCK="$APP_DIR/.deploy.lock"
mkdir -p "$REL_DIR" "$SHARED" "$BK_DIR"
export PATH="/usr/local/bin:/usr/bin:/bin:$PATH"
log() { printf '   [server] %s\n' "$*"; }

env_get() {  # env_get KEY  → value from shared/.env (quotes removed)
  local line; line="$(grep -E "^$1=" "$SHARED/.env" 2>/dev/null | tail -1 || true)"
  line="${line#*=}"; line="${line%\"}"; line="${line#\"}"; line="${line%\'}"; line="${line#\'}"
  printf '%s' "$line"
}
db_url() { local u; u="$(env_get DATABASE_URL)"; printf '%s' "${u%%\?*}"; }   # libpq does not know ?schema=
pm_name() { printf '%s-%s' "$APP_NAME" "$1"; }
port_up() { curl -s -o /dev/null --max-time 3 "http://127.0.0.1:$1/" ; }
upstream_port() {
  sudo_ sed -n "/^upstream ${APP_NAME}_next/,/^}/ s/.*server 127\.0\.0\.1:\([0-9]*\);.*/\1/p" "$SITE_FILE" | head -1
}
state_get() { [ -f "$STATE" ] && grep -E "^$1=" "$STATE" | tail -1 | cut -d= -f2- || true; }
state_set() {
  touch "$STATE"; grep -vE "^$1=" "$STATE" > "$STATE.tmp" || true
  printf '%s=%s\n' "$1" "$2" >> "$STATE.tmp"; mv "$STATE.tmp" "$STATE"
}

check_health() {  # check_health <port>
  local port="$1" deadline=$((SECONDS + HEALTH_TIMEOUT)) p code all first tmp="/tmp/app-health.$$"
  log "health check http://127.0.0.1:$port  (paths: $HEALTH_PATHS, timeout ${HEALTH_TIMEOUT}s)"
  while [ $SECONDS -lt $deadline ]; do
    all=1; first=1
    for p in $HEALTH_PATHS; do
      code="$(curl -s -o "$tmp" -w '%{http_code}' --max-time 15 "http://127.0.0.1:$port$p" || echo 000)"
      if [ "$code" != 200 ]; then all=0; break; fi
      if [ "$first" = 1 ] && ! grep -qi '</html>' "$tmp"; then all=0; code="200 but not HTML"; break; fi
      first=0
    done
    rm -f "$tmp"
    if [ "$all" = 1 ]; then log "health OK"; return 0; fi
    sleep 3
  done
  log "health FAIL (last: $p → $code)"
  return 1
}

check_public() {  # check through nginx (same path as real users) — https only if nginx really has SSL
  local code url host="${DOMAIN:-localhost}" e="/tmp/app-curl.$$"
  if [ -n "$DOMAIN" ] && sudo_ grep -qE '^\s*listen\s+(\[::\]:)?443' "$SITE_FILE"; then
    url="https://$DOMAIN/"
    code="$(curl -sSk -o /dev/null -w '%{http_code}' --max-time 15 --resolve "$DOMAIN:443:127.0.0.1" "$url" 2>"$e")" || true
  else
    url="http://127.0.0.1/ (Host: $host)"
    code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 -H "Host: $host" http://127.0.0.1/ 2>"$e")" || true
  fi
  code="${code:-000}"
  log "check via nginx $url → $code $(head -c 200 "$e" 2>/dev/null)"; rm -f "$e"
  [ "$code" -ge 200 ] 2>/dev/null && [ "$code" -lt 400 ]
}

nginx_reload() { sudo_ nginx -t >/dev/null 2>&1 && { sudo_ systemctl reload nginx 2>/dev/null || sudo_ nginx -s reload; }; }

set_upstream() {  # set_upstream <port>
  sudo_ sed -i "/^upstream ${APP_NAME}_next/,/^}/ s/server 127\.0\.0\.1:[0-9]*;/server 127.0.0.1:$1;/" "$SITE_FILE"
}

cmd="${1:-}"; shift || true
case "$cmd" in

lock)
  if [ -d "$LOCK" ] && [ $(( $(date +%s) - $(stat -c %Y "$LOCK") )) -lt 3600 ]; then
    echo "Another deploy is running ($(cat "$LOCK/info" 2>/dev/null)) — if it is stuck, delete $LOCK"; exit 1
  fi
  rm -rf "$LOCK"; mkdir "$LOCK"; echo "$1 $(date)" > "$LOCK/info" ;;

unlock) rm -rf "$LOCK" ;;

preflight)
  for c in node npm pm2 nginx psql pg_dump curl tar; do
    command -v "$c" >/dev/null || { echo "Server is missing '$c' (run Install_server.sh first)"; exit 1; }
  done
  sudo_ true || { echo "Wrong sudo password"; exit 1; }
  sudo_ test -f "$SITE_FILE" || { echo "nginx config not found: $SITE_FILE"; exit 1; }
  [ -n "$(upstream_port)" ] || { echo "No 'upstream ${APP_NAME}_next' in $SITE_FILE"; exit 1; }
  # servers set up with the older deploy.sh keep their env in shared/.env.prod
  if [ ! -f "$SHARED/.env" ] && [ -f "$SHARED/.env.prod" ]; then
    install -m 600 "$SHARED/.env.prod" "$SHARED/.env"; log "copied shared/.env.prod → shared/.env"
  fi
  log "node $(node -v), pm2 $(pm2 -v | tail -1), $(psql --version)"
  [ -f "$SHARED/.env" ] && echo "ENV=present" || echo "ENV=missing"
  ;;

sync-domain)  # make nginx server_name match DOMAIN in server.conf
  [ -n "$DOMAIN" ] || exit 0
  dre="$(printf '%s' "$DOMAIN" | sed 's/\./\\./g')"
  if sudo_ grep -qE "server_name[^;]*[[:space:]]$dre[[:space:];]" "$SITE_FILE"; then log "nginx server_name: $DOMAIN (already set)"; exit 0; fi
  if sudo_ grep -qE '^\s*listen\s+(\[::\]:)?443' "$SITE_FILE"; then
    log "!! nginx has SSL for another domain — not changing server_name automatically (edit $SITE_FILE)"; exit 0
  fi
  sudo_ cp -p "$SITE_FILE" "$SITE_FILE.pre-domain"
  sudo_ sed -i -E "s/^([[:space:]]*server_name)[[:space:]]+[^;]*;/\1 $DOMAIN www.$DOMAIN;/" "$SITE_FILE"
  if nginx_reload; then
    sudo_ rm -f "$SITE_FILE.pre-domain"; log "nginx server_name → $DOMAIN www.$DOMAIN"
  else
    sudo_ cp -p "$SITE_FILE.pre-domain" "$SITE_FILE"; nginx_reload || true
    echo "Could not change server_name — original restored"; exit 1
  fi ;;

get-env) cat "$SHARED/.env" ;;

put-env)  # take a file from /tmp and move it into shared/
  install -m 600 "$1" "$SHARED/.env"; rm -f "$1"; log "saved $SHARED/.env" ;;

db-info)
  mig="$(psql "$(db_url)" -tAc "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL" 2>/dev/null || echo 0)"
  echo "MIGRATIONS=${mig:-0}" ;;

backup)
  id="$1"; d="$BK_DIR/$id"; mkdir -p "$d"; chmod 700 "$d"; cd /tmp
  log "backup → $d"
  sudo_ -u postgres pg_dumpall --clean --if-exists | gzip > "$d/all-databases.sql.gz"
  dbs="$(sudo_ -u postgres psql -tAc "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname <> 'postgres'")"
  for db in $dbs; do
    sudo_ -u postgres pg_dump -Fc "$db" > "$d/db-$db.dump"
    log "  db $db ($(du -h "$d/db-$db.dump" | cut -f1))"
  done
  [ -f "$SHARED/.env" ] && cp -p "$SHARED/.env" "$d/env"
  sudo_ cat "$SITE_FILE" > "$d/nginx-site.conf"
  [ -f "$STATE" ] && cp "$STATE" "$d/deploy.state"
  if sudo_ test -d /var/lib/docker/volumes/pgadmin-data/_data; then
    sudo_ tar -czf - -C /var/lib/docker/volumes/pgadmin-data _data > "$d/pgadmin-data.tgz" 2>/dev/null || true
  fi
  pm2 jlist > "$d/pm2.json" 2>/dev/null || true
  # verify the backup is actually usable
  gzip -t "$d/all-databases.sql.gz"
  [ "$(gzip -dc "$d/all-databases.sql.gz" | head -c 100000 | wc -c)" -gt 100 ] || { echo "Backup is empty"; exit 1; }
  for f in "$d"/db-*.dump; do [ -e "$f" ] || continue; pg_restore -l "$f" >/dev/null; done
  chmod 600 "$d"/*
  log "backup OK ($(du -sh "$d" | cut -f1))"
  # keep the latest KEEP_BACKUPS sets
  ls -1d "$BK_DIR"/*/ 2>/dev/null | sort | head -n "-$KEEP_BACKUPS" | xargs -r rm -rf
  ;;

restore-db)  # restore the app database as the app's own db user (objects keep their owner)
  id="$1"; d="$BK_DIR/$id"; url="$(db_url)"
  db="$(printf '%s' "$url" | sed -E 's#.*/([^/]+)$#\1#')"
  f="$d/db-$db.dump"; [ -f "$f" ] || { echo "Not found: $f"; exit 1; }
  log "restore $db from $f"
  psql "$url" -qtAc "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=current_database() AND pid <> pg_backend_pid() AND state <> 'active'" >/dev/null 2>&1 || true
  # drop everything owned by the db user (incl. tables from new migrations), then load the backup — one transaction
  { echo 'DROP OWNED BY CURRENT_USER CASCADE;'; pg_restore --no-owner --no-privileges -f - "$f"; } \
    | psql -X -q -v ON_ERROR_STOP=1 --single-transaction "$url" >/dev/null
  log "restore done" ;;

unpack)
  id="$1"; r="$REL_DIR/$id"; t="$REL_DIR/$id.tgz"
  [ -f "$t" ] || { echo "Not found: $t"; exit 1; }
  rm -rf "$r"; mkdir -p "$r"; tar --warning=no-unknown-keyword -xzf "$t" -C "$r"; rm -f "$t"
  [ -f "$r/.next/BUILD_ID" ] || { echo "No .next/BUILD_ID in release"; exit 1; }
  ln -sfn "$SHARED/.env" "$r/.env"
  log "npm ci (Linux dependencies + prisma generate via postinstall)"
  cd "$r"; npm ci --no-audit --no-fund --loglevel=error
  log "release ready: $r" ;;

start)  # start <release id>  → run on the port that is not serving
  id="$1"; r="$REL_DIR/$id"; [ -d "$r" ] || { echo "Not found: $r"; exit 1; }
  live="$(upstream_port)"
  if port_up "$live"; then
    [ "$live" = "$APP_PORT" ] && new="$ALT_PORT" || new="$APP_PORT"
  else
    new="$live"   # nothing is serving yet (first deploy)
  fi
  pm2 delete "$(pm_name "$new")" >/dev/null 2>&1 || true
  if port_up "$new"; then echo "Port $new is used by another program — stop it first"; exit 1; fi
  if [ "$new" = "$live" ]; then
    log "start $(pm_name "$new") from $r (port $new) — nothing serving yet (first deploy)"
  else
    log "start $(pm_name "$new") from $r (port $new) — old version still serving on port $live"
  fi
  cd "$r"
  NODE_ENV=production PORT="$new" pm2 start "$r/node_modules/next/dist/bin/next" --name "$(pm_name "$new")" --cwd "$r" \
    --time --max-memory-restart 1G -- start -p "$new" -H 127.0.0.1 >/dev/null
  if ! check_health "$new"; then
    pm2 logs "$(pm_name "$new")" --lines 40 --nostream 2>&1 | tail -40 || true
    exit 1
  fi
  echo "NEW_PORT=$new"; echo "LIVE_PORT=$live" ;;

switch)  # switch <release id> <new port>
  id="$1"; new="$2"; old="$(upstream_port)"
  sudo_ cp -p "$SITE_FILE" "$SITE_FILE.pre-deploy"
  if [ "$old" != "$new" ]; then
    set_upstream "$new"
    if ! nginx_reload; then
      sudo_ cp -p "$SITE_FILE.pre-deploy" "$SITE_FILE"; nginx_reload || true
      echo "New nginx config failed — original restored"; exit 1
    fi
    log "nginx → 127.0.0.1:$new (graceful reload)"
  fi
  sleep 2
  if ! check_public; then
    sudo_ cp -p "$SITE_FILE.pre-deploy" "$SITE_FILE"; nginx_reload || true
    echo "Check through nginx failed — switched back to port $old"; exit 1
  fi
  echo "OLD_PORT=$old" ;;

finalize)  # finalize <release id> <new port> <old port>
  id="$1"; new="$2"; old="$3"
  prev="$(state_get CURRENT)"
  ln -sfn "$REL_DIR/$id" "$APP_DIR/current"
  state_set CURRENT "$id"; state_set PORT "$new"; [ -n "$prev" ] && [ "$prev" != "$id" ] && state_set PREVIOUS "$prev"
  state_set UPDATED "$(date '+%F %T')"
  sudo_ rm -f "$SITE_FILE.pre-deploy"
  if [ "$old" != "$new" ]; then
    log "waiting ${DRAIN_SECONDS}s for in-flight requests, then stopping port $old"
    sleep "$DRAIN_SECONDS"
    pm2 delete "$(pm_name "$old")" >/dev/null 2>&1 || true
  fi
  pm2 delete "$APP_NAME" >/dev/null 2>&1 || true   # old-style process (ecosystem.config.js / manual), if any
  pm2 save >/dev/null
  # keep the latest KEEP_RELEASES releases (never current/previous)
  keep_prev="$(state_get PREVIOUS)"
  ls -1 "$REL_DIR" | grep -E '^[0-9]{8}-[0-9]{6}$' | sort | head -n "-$KEEP_RELEASES" | while read -r x; do
    [ "$x" = "$id" ] || [ "$x" = "$keep_prev" ] || rm -rf "${REL_DIR:?}/$x"
  done
  log "done: current → releases/$id (port $new)" ;;

abort)  # abort <release id> [keep]  → remove a new version that is not serving
  id="$1"; keep="${2:-}"; live="$(upstream_port)"
  [ -f "$SITE_FILE.pre-deploy" ] && { sudo_ cp -p "$SITE_FILE.pre-deploy" "$SITE_FILE"; sudo_ rm -f "$SITE_FILE.pre-deploy"; nginx_reload || true; live="$(upstream_port)"; }
  for p in "$APP_PORT" "$ALT_PORT"; do
    # only remove processes running from this release (the live release is a different folder)
    if pm2 describe "$(pm_name "$p")" 2>/dev/null | grep -q "$REL_DIR/$id"; then
      pm2 delete "$(pm_name "$p")" >/dev/null 2>&1 || true; log "removed $(pm_name "$p")"
    fi
  done
  [ "$keep" = keep ] || rm -rf "${REL_DIR:?}/$id" "$REL_DIR/$id.tgz"
  pm2 save >/dev/null 2>&1 || true
  log "still serving on port $live" ;;

previous)
  cur="$(state_get CURRENT)"; p="$(state_get PREVIOUS)"
  if [ -z "$p" ] || [ ! -d "$REL_DIR/$p" ]; then
    p="$(ls -1 "$REL_DIR" | grep -E '^[0-9]{8}-[0-9]{6}$' | sort | grep -vx "$cur" | tail -1 || true)"
  fi
  echo "PREV=$p" ;;

status)
  echo "Current release  : $(state_get CURRENT)  (port $(upstream_port))"
  echo "Previous release : $(state_get PREVIOUS)"
  echo "Last updated     : $(state_get UPDATED)"
  echo "Releases         : $(ls -1 "$REL_DIR" 2>/dev/null | tr '\n' ' ')"
  echo "Backups          : $(ls -1 "$BK_DIR" 2>/dev/null | tr '\n' ' ')"
  pm2 ls 2>/dev/null | grep -E "$APP_NAME|name" || true
  check_public && echo "Website: OK" || echo "Website: NOT responding normally" ;;

*) echo "usage: deploy-remote.sh lock|unlock|preflight|sync-domain|get-env|put-env|db-info|backup|restore-db|unpack|start|switch|finalize|abort|previous|status"; exit 2 ;;
esac
REMOTE
  } >"$TMP_LOCAL/deploy-remote.sh"
}

kv() { printf '%s\n' "$1" | grep -E "^$2=" | tail -1 | cut -d= -f2-; }

# -----------------------------------------------------------------------------
# Start
# -----------------------------------------------------------------------------
step "Server: $NEW_USER@$SERVER:$SSH_PORT  app=$APP_NAME  dir=$APP_DIR  ($MODE)"
[ -f "$LOCAL_KEY" ] || { err "SSH key not found: $LOCAL_KEY"; exit 1; }

if [ -n "${DEPLOY_SUDO_PASS:-}" ]; then SUDO_PASS="$DEPLOY_SUDO_PASS"
else read -r -s -p "sudo password of $NEW_USER on the server: " SUDO_PASS; echo; fi

ssh "${SSH_OPTS[@]}" -o ControlMaster=yes -o ControlPersist=600 -fN "$NEW_USER@$SERVER" \
  || { err "Cannot SSH into the server"; exit 1; }
ok "Connected to server"

write_remote_script
rsh "mkdir -p $(printf '%q' "$APP_DIR/bin") && cat > $(printf '%q' "$APP_DIR/bin/deploy-remote.sh") && chmod 700 $(printf '%q' "$APP_DIR/bin/deploy-remote.sh")" \
  <"$TMP_LOCAL/deploy-remote.sh"
PRE="$(rr preflight)"; printf '%s\n' "$PRE" | grep -v '^ENV=' || true

# --------------------------- status / rollback --------------------------------
if [ "$MODE" = status ]; then trap - ERR; rr status; exit 0; fi

if [ "$MODE" = rollback ]; then
  PREV="$(kv "$(rr previous)" PREV)"
  [ -n "$PREV" ] || { err "No previous release to roll back to"; exit 1; }
  confirm "Roll back to release $PREV ? (no downtime, database is not changed)" y || exit 1
  rr lock "rollback-$TS"; LOCKED=1
  PHASE="start"; REL_ID="$PREV"
  rrt "$TMP_LOCAL/out" start "$PREV"
  NEW_PORT="$(kv "$(cat "$TMP_LOCAL/out")" NEW_PORT)"
  PHASE="switch"; rrt "$TMP_LOCAL/out" switch "$PREV" "$NEW_PORT"
  OLD_PORT="$(kv "$(cat "$TMP_LOCAL/out")" OLD_PORT)"
  PHASE="done"; rr finalize "$PREV" "$NEW_PORT" "$OLD_PORT"; rr unlock; LOCKED=0
  ok "Rolled back to $PREV"
  warn "To roll back the database too, see 'Restore the database manually' in $REL_SCRIPT/README.md"
  exit 0
fi

# --------------------------------- deploy -------------------------------------
step "1) Check local machine"
cd "$PROJECT_DIR"
for c in node npm tar ssh; do command -v "$c" >/dev/null || { err "Missing command: $c"; exit 1; }; done
[ -f package.json ] && [ -f package-lock.json ] || { err "package.json / package-lock.json not found"; exit 1; }
IS_GIT=0; git rev-parse --is-inside-work-tree >/dev/null 2>&1 && IS_GIT=1
if [ "$IS_GIT" = 1 ] && [ -n "$(git status --porcelain 2>/dev/null)" ]; then
  warn "There are uncommitted changes — they will be deployed too"
  git status --short | head -15
  confirm "Continue?" y || exit 1
fi
[ -d node_modules ] || npm ci
GIT_REV="$( [ "$IS_GIT" = 1 ] && git rev-parse --short HEAD 2>/dev/null || echo none)"
USE_PRISMA=0; { [ -d prisma ] || ls prisma.config.* >/dev/null 2>&1; } && USE_PRISMA=1
HAS_SEED=0
if [ "$USE_PRISMA" = 1 ] && { grep -qsE '^[^/]*seed[[:space:]]*:' prisma.config.* || grep -qE '"seed"[[:space:]]*:' package.json; }; then HAS_SEED=1; fi
ok "Local ready (git $GIT_REV, node $(node -v), prisma: $([ "$USE_PRISMA" = 1 ] && echo yes || echo no))"

rr lock "$TS"; LOCKED=1

if [ "$(kv "$PRE" ENV)" = missing ]; then
  [ -f "$CONF_DIR/env.production" ] || { err "Server has no shared/.env and $CONF_DIR/env.production was not found"; false; }
  step "First time: uploading env.production → $APP_DIR/shared/.env"
  rsh "umask 077; cat > /tmp/app-env.$TS" <"$CONF_DIR/env.production"
  rr put-env "/tmp/app-env.$TS"
fi

step "2) Back up every database + .env + nginx + pgAdmin on the server"
PHASE="backup"
BACKUP_ID="$TS"
rr backup "$BACKUP_ID"
ok "Backup: $APP_DIR/backups/$BACKUP_ID"

rr sync-domain

step "3) Migrate database + build locally"
PHASE="migrate"
rr get-env >"$TMP_LOCAL/server.env"; chmod 600 "$TMP_LOCAL/server.env"
REMOTE_DB_URL="$(grep -E '^DATABASE_URL=' "$TMP_LOCAL/server.env" | tail -1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/')"
[ -n "$REMOTE_DB_URL" ] || { err "shared/.env has no DATABASE_URL"; false; }
DB_LOCAL_PORT=15432
while port_busy "$DB_LOCAL_PORT"; do DB_LOCAL_PORT=$((DB_LOCAL_PORT + 1)); done
ssh "${SSH_OPTS[@]}" -O forward -L "$DB_LOCAL_PORT:127.0.0.1:5432" "$NEW_USER@$SERVER" >/dev/null
TUNNEL_OPEN=1
ok "SSH tunnel: localhost:$DB_LOCAL_PORT → server:5432"

# Build with the server's .env values; database URLs are pointed through the tunnel.
# (prisma.config.ts prefers DIRECT_URL — if it were left as 127.0.0.1:5432 the migration
#  would hit the database on THIS machine, so every DB URL is rewritten.)
set -a
# shellcheck disable=SC1090
. "$TMP_LOCAL/server.env"
set +a
for v in $DB_URL_VARS; do
  [ -n "${!v:-}" ] || continue
  printf -v "$v" '%s' "$(printf '%s' "${!v}" | sed -E "s#@[^/@]+/#@127.0.0.1:$DB_LOCAL_PORT/#")"
  export "${v?}"
done
export NODE_ENV=production NEXT_TELEMETRY_DISABLED=1

if [ "$USE_PRISMA" = 1 ]; then
  MIG_BEFORE="$(kv "$(rr db-info)" MIGRATIONS)"
  MIGRATED=1   # if migrate dies half-way, restore the DB
  npx prisma migrate deploy
  MIG_AFTER="$(kv "$(rr db-info)" MIGRATIONS)"
  if [ "${MIG_AFTER:-0}" = "${MIG_BEFORE:-0}" ]; then MIGRATED=0; fi
  ok "migrations: ${MIG_BEFORE:-0} → ${MIG_AFTER:-0}"
  DO_SEED=0
  case "$SEED" in
    always) DO_SEED=1 ;;
    never)  DO_SEED=0 ;;
    *)      [ "$HAS_SEED" = 1 ] && [ "${MIG_BEFORE:-0}" = 0 ] && DO_SEED=1 ;;
  esac
  if [ "$DO_SEED" = 1 ]; then
    step "Seeding the database (admin: ${ADMIN_EMAIL:-?})"
    MIGRATED=1   # if anything fails after this, restore the DB to its pre-seed state
    npx prisma db seed
  fi
fi

PHASE="build"
if [ "$SKIP_BUILD" = 1 ] && [ -f .next/BUILD_ID ]; then
  warn "SKIP_BUILD=1 — reusing existing .next"
else
  npm run build
fi
close_tunnel
ok "Build done (BUILD_ID $(cat .next/BUILD_ID))"

step "4) Pack + upload"
PHASE="upload"
PKG="$TMP_LOCAL/release.tgz"
if [ "$IS_GIT" = 1 ]; then
  git ls-files -co --exclude-standard | while IFS= read -r f; do [ -e "$f" ] && printf '%s\n' "$f"; done
else
  find . -type f -not -path './node_modules/*' -not -path './.next/*' -not -path './.git/*' | sed 's#^\./##'
fi | grep -vE "^(${REL_SCRIPT}/servers/|\.env|(.*/)?\.env)" >"$TMP_LOCAL/files.txt"
echo ".next" >>"$TMP_LOCAL/files.txt"
printf '{"release":"%s","git":"%s","builtOn":"%s","builtAt":"%s"}\n' "$TS" "$GIT_REV" "$(hostname)" "$(date '+%F %T')" >.next/release.json
TAR_EXTRA=()
tar --version 2>/dev/null | grep -qi bsdtar && TAR_EXTRA=(--no-xattrs --no-mac-metadata)
COPYFILE_DISABLE=1 tar "${TAR_EXTRA[@]}" -czf "$PKG" --exclude '.next/cache' --exclude '.next/dev' --exclude '.next/trace' \
  --exclude '.next/trace-build' -T "$TMP_LOCAL/files.txt"
ok "Packed $(du -h "$PKG" | cut -f1)"
LSUM="$(sha256 "$PKG")"
rsh "cat > $(printf '%q' "$APP_DIR/releases/$TS.tgz")" <"$PKG"
RSUM="$(rsh "sha256sum $(printf '%q' "$APP_DIR/releases/$TS.tgz")" | cut -d' ' -f1)"
[ "$LSUM" = "$RSUM" ] || { err "Checksum mismatch"; false; }
ok "Upload complete (sha256 matches)"
rr unpack "$TS"

step "5) Blue/green: start the new version next to the old one, then health-check"
PHASE="start"
rrt "$TMP_LOCAL/out" start "$TS"
NEW_PORT="$(kv "$(cat "$TMP_LOCAL/out")" NEW_PORT)"
[ -n "$NEW_PORT" ] || { err "Did not get the new version's port"; false; }

PHASE="switch"
rrt "$TMP_LOCAL/out" switch "$TS" "$NEW_PORT"
OLD_PORT="$(kv "$(cat "$TMP_LOCAL/out")" OLD_PORT)"

PHASE="done"
rr finalize "$TS" "$NEW_PORT" "${OLD_PORT:-$NEW_PORT}" || warn "finalize had a minor problem (the site already runs the new version)"
rr unlock || true; LOCKED=0
trap - ERR

step "Deploy succeeded 🎉"
echo "  Release : $TS (git $GIT_REV)"
echo "  Port    : $NEW_PORT  (nginx points here)"
echo "  Backup  : $APP_DIR/backups/$BACKUP_ID"
echo "  Website : $( [ "$ENABLE_SSL" = y ] && echo "https://$DOMAIN" || echo "http://${DOMAIN:-$SERVER}" )"
echo "  Log     : $LOG"
echo "  Rollback: bash $REL_SCRIPT/deploy.sh --rollback"
