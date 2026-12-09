#!/usr/bin/env bash
# =============================================================================
#  first_deploy.sh — zero-downtime deploy of this Next.js app to the server
#
#  Run from your local machine (any folder inside the project):
#     bash scripts/first_deploy.sh              deploy (first time and every time after)
#     bash scripts/first_deploy.sh --status     show status on the server
#     bash scripts/first_deploy.sh --rollback   go back to the previous release (no downtime)
#     bash scripts/first_deploy.sh --restore-db <backup id>   restore the app database from a
#                                               deploy backup (asks you to type the id to confirm)
#     bash scripts/first_deploy.sh --conf <path/server.conf>   choose a server explicitly
#
#  Deploy order
#    1) Check local machine + connect with the SSH key (values from Install_server.sh)
#       First connection: only the server's ed25519 host key is scanned; its exact SHA256 fingerprint
#       must equal SSH_HOST_FINGERPRINT=SHA256:... (or be confirmed by you), and only that key is
#       saved to known_hosts. Every connection uses HostKeyAlgorithms=ssh-ed25519 + StrictHostKeyChecking=yes
#       Missing SECRET_BOX_KEY in the server .env → generated once (openssl rand -base64 32), with a reminder
#    2) Backup on the server: pg_dump of every app database + roles (without password hashes)
#       + nginx config. The .env / pgAdmin data are NOT copied into the backup set.
#       Encrypted with BACKUP_AGE_RECIPIENT / BACKUP_GPG_RECIPIENT from /etc/<app>-backup.conf
#       (same as the nightly backup); without a recipient: plain 600 files + a warning every deploy
#    3) SSH tunnel to PostgreSQL on the server → prisma migrate deploy
#       (+ production seed = owner account only, on a fresh database) → npm run build locally
#       (the build reads real production data, so cached pages are correct)
#       The server .env is parsed as data (never executed); only the variables the
#       migrate/build need are used (DATABASE_URL, DIRECT_URL, SITE_URL, ADMIN_EMAIL, NEXT_PUBLIC_*)
#       SECRET_BOX_KEY is NOT given to the build (runtime only) — it stays on the server
#    4) Pack + upload → unpack to releases/<time> → npm ci --ignore-scripts on the server
#       (+ only the allow-listed install scripts, prisma generate)
#    5) Blue/green: start the new version on the spare port (old one keeps serving)
#       → health check → point nginx to the new port (graceful reload)
#       → check again through nginx → stop the old version
#    6) On any failure: the old version keeps running and the new one is removed.
#       The database is NEVER restored automatically (that would delete orders / messages
#       written during the deploy) — the script prints the backup id and the
#       --restore-db command for the operator to run after checking.
#
#  Back up the database before deploying data migrations such as
#  20261208160000_unify_products (step 2 does this; keep the backup until verified).
# =============================================================================
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REL_SCRIPT="${SCRIPT_DIR#"$PROJECT_DIR"/}"
TS="$(date +%Y%m%d-%H%M%S)"

MODE="deploy"; CONF=""; RESTORE_ID=""
while [ $# -gt 0 ]; do
  case "$1" in
    --status) MODE="status" ;;
    --rollback) MODE="rollback" ;;
    --restore-db) MODE="restore"; RESTORE_ID="${2:-}"; shift
      [[ "$RESTORE_ID" =~ ^[0-9]{8}-[0-9]{6}$ ]] || { echo "--restore-db needs a backup id like 20261209-153000 (see --status)"; exit 1; } ;;
    --conf) CONF="${2:-}"; shift ;;
    -h|--help) sed -n '2,41p' "$0"; exit 0 ;;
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
# variables taken from the server .env for migrate/build (plus every NEXT_PUBLIC_*); nothing else is exported
#  - DATABASE_URL / DIRECT_URL: migrate + seed, and `next build` itself reads the database
#    (generateStaticParams of the public pages and "use cache" data in lib/site/* are prerendered at build time)
#  - SITE_URL: canonical / sitemap URLs baked into prerendered pages · ADMIN_EMAIL: production seed
#  - SECRET_BOX_KEY is deliberately NOT exported: it is only used at runtime (lib/secret-box.ts seal/open,
#    lib/analytics/visitor.ts), never at module top level or during prerender — so it never leaves the server
BUILD_ENV_VARS="${BUILD_ENV_VARS:-DATABASE_URL DIRECT_URL SITE_URL ADMIN_EMAIL}"
# packages whose install scripts may run (npm ci --ignore-scripts, then npm rebuild only these)
REBUILD_PKGS="${REBUILD_PKGS:-@prisma/engines prisma esbuild puppeteer}"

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
# env_file_get FILE KEY — value of KEY from a dotenv file, parsed as DATA (never sourced / eval'd).
# Only lines "KEY=value" (optionally "export KEY=value") are read; one pair of surrounding quotes is removed.
env_file_get() {
  local file="$1" key="$2" line val=""
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in "export "*) line="${line#export }" ;; esac
    [[ "$line" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]] || continue
    [ "${line%%=*}" = "$key" ] || continue
    val="${line#*=}"
  done <"$file"
  if [[ "$val" =~ ^\"(.*)\"$ ]] || [[ "$val" =~ ^\'(.*)\'$ ]]; then val="${BASH_REMATCH[1]}"; fi
  printf '%s' "$val"
}
# verify_host_key HOST PORT [KNOWN_HOSTS] — first connection: scan ONLY the ed25519 host key, compute its exact
# SHA256 fingerprint and require full-string equality with SSH_HOST_FINGERPRINT=SHA256:... (or an explicit "y"
# after comparing with the provider console), then save ONLY that key. Connections use
# HostKeyAlgorithms=ssh-ed25519, so another key type offered by a MITM can never be accepted instead.
verify_host_key() {
  local host="$1" port="$2" kh="${3:-$HOME/.ssh/known_hosts}" entry scan lines f_host f_type f_key fp a=""
  entry="$host"; [ "$port" != 22 ] && entry="[$host]:$port"
  mkdir -p "$(dirname "$kh")"; touch "$kh"; chmod 600 "$kh"
  # already trusted = an ed25519 key for this host is in known_hosts (other key types are not used)
  if ssh-keygen -F "$entry" -f "$kh" 2>/dev/null | grep -qE '[[:space:]]ssh-ed25519[[:space:]]'; then return 0; fi
  scan="$(ssh-keyscan -p "$port" -T 10 -t ed25519 "$host" 2>/dev/null | grep -vE '^[[:space:]]*(#|$)' || true)"
  lines="$(printf '%s\n' "$scan" | grep -c . || true)"
  [ "$lines" = 1 ] || { err "Cannot read exactly one ed25519 SSH host key of $entry (got ${lines:-0})"; return 1; }
  read -r f_host f_type f_key _ <<<"$scan"
  [ "$f_type" = ssh-ed25519 ] && [[ "$f_key" =~ ^[A-Za-z0-9+/]+=*$ ]] \
    || { err "Unexpected ssh-keyscan output for $entry"; return 1; }
  fp="$(printf '%s %s %s\n' "$entry" "$f_type" "$f_key" | ssh-keygen -lf - -E sha256 2>/dev/null | awk '{print $2}')"
  [[ "$fp" =~ ^SHA256:[A-Za-z0-9+/]{43}$ ]] || { err "Cannot compute the host key fingerprint of $entry"; return 1; }
  warn "First connection to $entry — its SSH host key is not known yet:"
  warn "    ED25519 $fp"
  if [ -n "${SSH_HOST_FINGERPRINT:-}" ]; then
    # exact token comparison (no substring / prefix match)
    [ "$fp" = "${SSH_HOST_FINGERPRINT}" ] \
      || { err "Host key $fp does not match SSH_HOST_FINGERPRINT=$SSH_HOST_FINGERPRINT — possible MITM, stopping"; return 1; }
    ok "Host key matches SSH_HOST_FINGERPRINT"
  else
    warn "Compare with the server console of your provider:  ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub"
    read -r -p "Is the ED25519 fingerprint exactly $fp ? [y/N]: " a || true
    case "$a" in y|Y|yes) ;; *) err "Host key not confirmed — stopping"; return 1 ;; esac
  fi
  printf '%s %s %s\n' "$entry" "$f_type" "$f_key" >>"$kh"
  ok "Saved the ed25519 host key of $entry to $kh"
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
# nightly-backup config on the server (Install_server.sh) — deploy backups use the same age/gpg recipient
BACKUP_CONF="${BACKUP_CONF:-/etc/$APP_NAME-backup.conf}"
ALT_PORT="${ALT_PORT:-$((APP_PORT + 1))}"
DB_LOCAL_PORT=""

mkdir -p "$CONF_DIR/deploys"; chmod 700 "$CONF_DIR/deploys"
LOG="$CONF_DIR/deploys/$MODE-$TS.log"
exec > >(tee -a "$LOG") 2>&1

# -----------------------------------------------------------------------------
# SSH (one shared connection for the whole script = fast, single auth)
# -----------------------------------------------------------------------------
SSH_OPTS=(-p "$SSH_PORT" -i "$LOCAL_KEY" -o IdentitiesOnly=yes -o BatchMode=yes
          -o StrictHostKeyChecking=yes -o HostKeyAlgorithms=ssh-ed25519 -o ConnectTimeout=15 -o ServerAliveInterval=20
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
    # never restore automatically: orders / messages / documents written since the backup would be lost
    warn "The database WAS changed in this run (migration/seed) and has NOT been restored."
    warn "  The previous version is still serving; migrations are additive, so it normally keeps working."
    warn "  Backup taken before this deploy: $APP_DIR/backups/$BACKUP_ID"
    warn "  Restoring deletes everything written since that backup. Only if you really need it:"
    warn "    bash $REL_SCRIPT/deploy.sh --restore-db $BACKUP_ID"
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
    for v in APP_NAME APP_DIR APP_PORT ALT_PORT DOMAIN ENABLE_SSL SITE_FILE BACKUP_CONF HEALTH_PATHS HEALTH_TIMEOUT \
             DRAIN_SECONDS KEEP_RELEASES KEEP_BACKUPS REBUILD_PKGS; do
      printf '%s=%q\n' "$v" "${!v-}"
    done
    cat <<'REMOTE'
# ---- read the sudo password from the first stdin line, then drop stdin ----
IFS= read -r SUDO_PASS || SUDO_PASS=""
# put-env: the env file follows the password line on stdin → a private temp file (mktemp = 600, umask 077)
# next to shared/.env, removed by the EXIT trap if anything fails (never a predictable /tmp name)
PUT_TMP=""
if [ "${1:-}" = put-env ]; then
  umask 077; mkdir -p "$APP_DIR/shared"
  PUT_TMP="$(mktemp "$APP_DIR/shared/.env.upload.XXXXXX")"
  trap 'rm -f "$PUT_TMP"' EXIT
  cat >"$PUT_TMP"
fi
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
# pg_env — connect libpq tools to the app database WITHOUT a password on the command line:
# PGHOST/PGPORT/PGUSER/PGDATABASE/PGSSLMODE + a temporary .pgpass (600) for the password
pg_env() {
  local u parts
  u="$(env_get DATABASE_URL)"
  [ -n "$u" ] || { echo "shared/.env has no DATABASE_URL"; return 1; }
  parts="$(DBURL="$u" node -e '
    const u = new URL(process.env.DBURL), d = decodeURIComponent;
    process.stdout.write([u.hostname || "127.0.0.1", u.port || "5432", d(u.username), d(u.pathname.replace(/^\/+/, "")),
      u.searchParams.get("sslmode") || "", d(u.password)].join("\n"));')"
  { IFS= read -r PGHOST; IFS= read -r PGPORT; IFS= read -r PGUSER; IFS= read -r PGDATABASE; IFS= read -r PGSSLMODE; IFS= read -r PG_PW || true; } <<<"$parts"
  export PGHOST PGPORT PGUSER PGDATABASE
  if [ -n "$PGSSLMODE" ]; then export PGSSLMODE; else unset PGSSLMODE; fi
  PGPASSFILE="$(mktemp /tmp/app-pgpass.XXXXXX)"; chmod 600 "$PGPASSFILE"; export PGPASSFILE
  trap 'rm -f "$PGPASSFILE"' EXIT
  PG_PW="${PG_PW//\\/\\\\}"; PG_PW="${PG_PW//:/\\:}"
  printf '*:*:*:*:%s\n' "$PG_PW" >"$PGPASSFILE"; PG_PW=""
}
# bk_conf_get KEY → value from $BACKUP_CONF (root-only file; read with sudo, parsed as data — never sourced)
bk_conf_get() {
  local line v=""
  sudo_ test -f "$BACKUP_CONF" 2>/dev/null || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in "$1="*) v="${line#*=}" ;; esac
  done < <(sudo_ cat "$BACKUP_CONF" 2>/dev/null || true)
  v="${v%\"}"; v="${v#\"}"
  printf '%s' "$v"
}
# encrypt_backup DIR — encrypt the dumps like the nightly backup (age -r / gpg -e -r), then delete the plaintext
encrypt_backup() {
  local d="$1" age_r gpg_r f me
  age_r="$(bk_conf_get BACKUP_AGE_RECIPIENT)"; gpg_r="$(bk_conf_get BACKUP_GPG_RECIPIENT)"
  if [ -n "$age_r" ]; then
    command -v age >/dev/null || { echo "BACKUP_AGE_RECIPIENT is set in $BACKUP_CONF but 'age' is not installed (sudo apt install age)"; return 1; }
    for f in "$d"/globals.sql "$d"/db-*.dump; do
      [ -e "$f" ] || continue
      age -r "$age_r" -o "$f.age" "$f"
      [ -s "$f.age" ] || { echo "encryption failed: $f"; return 1; }
      chmod 600 "$f.age"; rm -f "$f"
    done
    log "backup encrypted with age (private key is not on this server)"
  elif [ -n "$gpg_r" ]; then
    command -v gpg >/dev/null || { echo "BACKUP_GPG_RECIPIENT is set in $BACKUP_CONF but gpg is not installed"; return 1; }
    me="$(id -un):$(id -gn)"
    for f in "$d"/globals.sql "$d"/db-*.dump; do
      [ -e "$f" ] || continue
      # root's keyring — the recipient's public key is imported for root (same as the nightly backup)
      sudo_ gpg --batch --yes --trust-model always --encrypt -r "$gpg_r" -o "$f.gpg" "$f"
      sudo_ chown "$me" "$f.gpg"; chmod 600 "$f.gpg"
      [ -s "$f.gpg" ] || { echo "encryption failed: $f"; return 1; }
      rm -f "$f"
    done
    log "backup encrypted with gpg"
  else
    log "!! WARNING: this deploy backup is NOT encrypted (plain 600 files in $d)."
    log "!!   Set BACKUP_AGE_RECIPIENT (age1...) in $BACKUP_CONF to encrypt nightly AND deploy backups."
    echo "BACKUP_PLAIN=1"
  fi
}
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

put-env)  # stdin (after the sudo password line) → shared/.env, atomically via the mktemp file above
  [ -n "$PUT_TMP" ] && [ -s "$PUT_TMP" ] || { echo "put-env: nothing received on stdin"; exit 1; }
  chmod 600 "$PUT_TMP"; mv -f "$PUT_TMP" "$SHARED/.env"; PUT_TMP=""
  log "saved $SHARED/.env" ;;

ensure-secret-box-key)  # SECRET_BOX_KEY is required in production — generate it once if shared/.env has none
  [ -f "$SHARED/.env" ] || { echo "shared/.env not found"; exit 1; }
  if [ -n "$(env_get SECRET_BOX_KEY)" ]; then echo "SECRET_BOX_KEY=present"; exit 0; fi
  if command -v openssl >/dev/null; then k="$(openssl rand -base64 32)"
  else k="$(node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("base64"))')"; fi
  [[ "$k" =~ ^[A-Za-z0-9+/]{43}=$ ]] || { echo "could not generate SECRET_BOX_KEY"; exit 1; }
  umask 077
  # drop an empty "SECRET_BOX_KEY=" line, keep everything else, append the new key (file stays 600)
  grep -vE '^(export[[:space:]]+)?SECRET_BOX_KEY=' "$SHARED/.env" > "$SHARED/.env.tmp" || true
  [ ! -s "$SHARED/.env.tmp" ] || [ -z "$(tail -c1 "$SHARED/.env.tmp")" ] || echo >> "$SHARED/.env.tmp"
  { echo "# encrypts secrets stored in the database — generated by first_deploy.sh $(date '+%F %T'); keep a copy OUTSIDE this server"
    printf 'SECRET_BOX_KEY="%s"\n' "$k"; } >> "$SHARED/.env.tmp"
  chmod 600 "$SHARED/.env.tmp"; mv -f "$SHARED/.env.tmp" "$SHARED/.env"; k=""
  log "generated SECRET_BOX_KEY in $SHARED/.env"
  echo "SECRET_BOX_KEY=generated" ;;

db-info)
  pg_env
  mig="$(psql -tAc "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL" 2>/dev/null || echo 0)"
  echo "MIGRATIONS=${mig:-0}" ;;

backup)
  # database only (+ nginx config). Secrets (.env, pgAdmin data, pm2 env) are deliberately NOT copied here:
  # a copy of this folder must not be enough to decrypt stored secrets (SECRET_BOX_KEY lives only in .env).
  # Nightly encrypted backups: see the <app>-db-backup.timer installed by Install_server.sh — the dumps below
  # are encrypted with the same recipient (encrypt_backup) once they have been verified.
  id="$1"; d="$BK_DIR/$id"; umask 077; mkdir -p "$d"; chmod 700 "$d"; cd /tmp
  log "backup → $d"
  # roles without password hashes (--no-role-passwords)
  sudo_ -u postgres pg_dumpall --globals-only --no-role-passwords > "$d/globals.sql"
  dbs="$(sudo_ -u postgres psql -tAc "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname <> 'postgres'")"
  for db in $dbs; do
    sudo_ -u postgres pg_dump -Fc "$db" > "$d/db-$db.dump"
    log "  db $db ($(du -h "$d/db-$db.dump" | cut -f1))"
  done
  sudo_ cat "$SITE_FILE" > "$d/nginx-site.conf"
  [ -f "$STATE" ] && cp "$STATE" "$d/deploy.state"
  # verify the backup is actually usable
  n=0
  for f in "$d"/db-*.dump; do [ -e "$f" ] || continue; pg_restore -l "$f" >/dev/null; n=$((n+1)); done
  [ "$n" -gt 0 ] || { echo "Backup is empty (no database dumped)"; exit 1; }
  chmod 600 "$d"/*
  encrypt_backup "$d"
  log "backup OK ($(du -sh "$d" | cut -f1))"
  # keep the latest KEEP_BACKUPS sets
  ls -1d "$BK_DIR"/*/ 2>/dev/null | sort | head -n "-$KEEP_BACKUPS" | xargs -r rm -rf
  ;;

restore-db)  # restore the app database as the app's own db user (objects keep their owner)
  # only run by an explicit "first_deploy.sh --restore-db <id>" — never automatically
  id="$1"; [[ "$id" =~ ^[0-9]{8}-[0-9]{6}$ ]] || { echo "Invalid backup id: $id"; exit 1; }
  d="$BK_DIR/$id"; pg_env; db="$PGDATABASE"
  f="$d/db-$db.dump"
  if [ ! -f "$f" ]; then
    if [ -f "$f.age" ] || [ -f "$f.gpg" ]; then
      echo "Backup $id is encrypted and the private key is (correctly) not on this server. To restore:"
      echo "  1) copy $f.age (or .gpg) to the machine that has the private key and decrypt it:"
      echo "       age -d -i key.txt db-$db.dump.age > db-$db.dump      (gpg: gpg -d -o db-$db.dump db-$db.dump.gpg)"
      echo "  2) upload the decrypted file as $f (chmod 600) and run --restore-db $id again"
      echo "     (the decrypted copy is deleted automatically after the restore)"
      exit 1
    fi
    echo "Not found: $f"; exit 1
  fi
  log "restore $db from $f"
  psql -qtAc "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=current_database() AND pid <> pg_backend_pid() AND state <> 'active'" >/dev/null 2>&1 || true
  # drop everything owned by the db user (incl. tables from new migrations), then load the backup — one transaction
  { echo 'DROP OWNED BY CURRENT_USER CASCADE;'; pg_restore --no-owner --no-privileges -f - "$f"; } \
    | psql -X -q -v ON_ERROR_STOP=1 --single-transaction >/dev/null
  # a decrypted copy uploaded for this restore → do not leave plaintext next to the encrypted backup
  if [ -f "$f.age" ] || [ -f "$f.gpg" ]; then rm -f "$f"; log "removed the decrypted copy $f"; fi
  log "restore done" ;;

drop-env-key)  # drop-env-key KEY → remove KEY=... from shared/.env (e.g. ADMIN_PASSWORD after the first seed)
  k="$1"; [[ "$k" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || { echo "Invalid key"; exit 1; }
  [ -f "$SHARED/.env" ] || exit 0
  umask 077; grep -vE "^(export[[:space:]]+)?$k=" "$SHARED/.env" > "$SHARED/.env.tmp" || true
  install -m 600 "$SHARED/.env.tmp" "$SHARED/.env"; rm -f "$SHARED/.env.tmp"
  log "removed $k from shared/.env" ;;

unpack)
  id="$1"; r="$REL_DIR/$id"; t="$REL_DIR/$id.tgz"
  [ -f "$t" ] || { echo "Not found: $t"; exit 1; }
  rm -rf "$r"; mkdir -p "$r"; tar --warning=no-unknown-keyword -xzf "$t" -C "$r"; rm -f "$t"
  [ -f "$r/.next/BUILD_ID" ] || { echo "No .next/BUILD_ID in release"; exit 1; }
  ln -sfn "$SHARED/.env" "$r/.env"
  # install scripts are not run blindly: only the allow-listed packages are rebuilt, then prisma generate
  # (package.json "postinstall" = prisma generate + optional "prisma skills sync" — not needed on the server)
  log "npm ci --ignore-scripts, npm rebuild $REBUILD_PKGS, prisma generate"
  cd "$r"; npm ci --ignore-scripts --no-audit --no-fund --loglevel=error
  # shellcheck disable=SC2086
  npm rebuild $REBUILD_PKGS --no-audit --no-fund --loglevel=error
  npx --no-install prisma generate >/dev/null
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

*) echo "usage: deploy-remote.sh lock|unlock|preflight|sync-domain|get-env|put-env|ensure-secret-box-key|drop-env-key|db-info|backup|restore-db|unpack|start|switch|finalize|abort|previous|status"; exit 2 ;;
esac
REMOTE
  } >"$TMP_LOCAL/deploy-remote.sh"
}

kv() { printf '%s\n' "$1" | { grep -E "^$2=" || true; } | tail -1 | cut -d= -f2-; }   # empty if KEY is absent

# -----------------------------------------------------------------------------
# Start
# -----------------------------------------------------------------------------
step "Server: $NEW_USER@$SERVER:$SSH_PORT  app=$APP_NAME  dir=$APP_DIR  ($MODE)"
[ -f "$LOCAL_KEY" ] || { err "SSH key not found: $LOCAL_KEY"; exit 1; }

if [ -n "${DEPLOY_SUDO_PASS:-}" ]; then SUDO_PASS="$DEPLOY_SUDO_PASS"
else read -r -s -p "sudo password of $NEW_USER on the server: " SUDO_PASS; echo; fi

verify_host_key "$SERVER" "$SSH_PORT" "${SSH_KNOWN_HOSTS:-$HOME/.ssh/known_hosts}" || exit 1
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

# ------------------------------ restore-db ------------------------------------
if [ "$MODE" = restore ]; then
  warn "Restore the app database from backup $RESTORE_ID ($APP_DIR/backups/$RESTORE_ID)."
  warn "Everything written to the database AFTER that backup (orders, messages, documents, users) will be LOST."
  warn "A fresh safety backup of the current database is taken first."
  read -r -p "Type the backup id ($RESTORE_ID) to confirm: " ans || true
  [ "${ans:-}" = "$RESTORE_ID" ] || { err "Not confirmed — nothing changed"; trap - ERR; exit 1; }
  rr lock "restore-$TS"; LOCKED=1
  PHASE="restore"
  rr backup "$TS"; ok "Safety backup: $APP_DIR/backups/$TS"
  rr restore-db "$RESTORE_ID"
  rr unlock; LOCKED=0
  trap - ERR
  ok "Database restored from $RESTORE_ID (the state before the restore is in backup $TS)"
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
if [ ! -d node_modules ]; then
  # no install scripts from arbitrary packages: rebuild only the allow-listed ones, then prisma generate
  npm ci --ignore-scripts
  # shellcheck disable=SC2086
  npm rebuild $REBUILD_PKGS
  npx --no-install prisma generate
fi
GIT_REV="$( [ "$IS_GIT" = 1 ] && git rev-parse --short HEAD 2>/dev/null || echo none)"
USE_PRISMA=0; { [ -d prisma ] || ls prisma.config.* >/dev/null 2>&1; } && USE_PRISMA=1
HAS_SEED=0
if [ "$USE_PRISMA" = 1 ] && { grep -qsE '^[^/]*seed[[:space:]]*:' prisma.config.* || grep -qE '"seed"[[:space:]]*:' package.json; }; then HAS_SEED=1; fi
ok "Local ready (git $GIT_REV, node $(node -v), prisma: $([ "$USE_PRISMA" = 1 ] && echo yes || echo no))"

rr lock "$TS"; LOCKED=1

if [ "$(kv "$PRE" ENV)" = missing ]; then
  [ -f "$CONF_DIR/env.production" ] || { err "Server has no shared/.env and $CONF_DIR/env.production was not found"; false; }
  step "First time: uploading env.production → $APP_DIR/shared/.env"
  # password line + file on stdin; the server writes it to a mktemp file (600) and moves it into place
  { printf '%s\n' "$SUDO_PASS"; cat "$CONF_DIR/env.production"; } \
    | rsh "bash $(printf '%q' "$APP_DIR/bin/deploy-remote.sh") put-env"
fi

# SECRET_BOX_KEY is required in production (lib/secret-box.ts fails closed without it)
SBK_OUT="$(rr ensure-secret-box-key)"   # a failure here stops the deploy (ERR trap)
if [ "$(kv "$SBK_OUT" SECRET_BOX_KEY)" = generated ]; then
  warn "################################################################################"
  warn "SECRET_BOX_KEY was missing and has been GENERATED into $APP_DIR/shared/.env (600)."
  warn "Store a copy OUTSIDE the server now (password manager / vault) — not with the backups:"
  warn "  ssh -p $SSH_PORT -i $LOCAL_KEY $NEW_USER@$SERVER \"grep '^SECRET_BOX_KEY=' $APP_DIR/shared/.env\""
  warn "Losing it = the Microsoft client secret must be re-entered in the admin."
  warn "################################################################################"
fi

step "2) Back up every app database + nginx config on the server (no .env / secrets)"
PHASE="backup"
BACKUP_ID="$TS"
rrt "$TMP_LOCAL/out" backup "$BACKUP_ID"
ok "Backup: $APP_DIR/backups/$BACKUP_ID"
if [ "$(kv "$(cat "$TMP_LOCAL/out")" BACKUP_PLAIN)" = 1 ]; then
  warn "Deploy backup is NOT encrypted — set BACKUP_AGE_RECIPIENT=age1... in /etc/$APP_NAME-backup.conf on the server"
fi

rr sync-domain

step "3) Migrate database + build locally"
PHASE="migrate"
( umask 077; rr get-env >"$TMP_LOCAL/server.env" ); chmod 600 "$TMP_LOCAL/server.env"
REMOTE_DB_URL="$(env_file_get "$TMP_LOCAL/server.env" DATABASE_URL)"
[ -n "$REMOTE_DB_URL" ] || { err "shared/.env has no DATABASE_URL"; false; }
DB_LOCAL_PORT=15432
while port_busy "$DB_LOCAL_PORT"; do DB_LOCAL_PORT=$((DB_LOCAL_PORT + 1)); done
ssh "${SSH_OPTS[@]}" -O forward -L "$DB_LOCAL_PORT:127.0.0.1:5432" "$NEW_USER@$SERVER" >/dev/null
TUNNEL_OPEN=1
ok "SSH tunnel: localhost:$DB_LOCAL_PORT → server:5432"

# Build with selected values from the server's .env; database URLs are pointed through the tunnel.
# The file is parsed as data (env_file_get) — never sourced — so a tampered server .env cannot run
# commands on this machine, and only the variables migrate/build need are exported.
# (prisma.config.ts prefers DIRECT_URL — if it were left as 127.0.0.1:5432 the migration
#  would hit the database on THIS machine, so every DB URL is rewritten.)
# shellcheck disable=SC2086
unset $DB_URL_VARS $BUILD_ENV_VARS
NEXT_PUBLIC_VARS="$(sed -nE 's/^(export[[:space:]]+)?(NEXT_PUBLIC_[A-Za-z0-9_]*)=.*/\2/p' "$TMP_LOCAL/server.env" | sort -u | tr '\n' ' ')"
for v in $DB_URL_VARS $BUILD_ENV_VARS $NEXT_PUBLIC_VARS; do
  [[ "$v" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
  val="$(env_file_get "$TMP_LOCAL/server.env" "$v")"
  [ -n "$val" ] && export "$v=$val"
done
# no DIRECT_URL on the server → use DATABASE_URL (never fall back to a DIRECT_URL from a local .env)
[ -n "${DIRECT_URL:-}" ] || export DIRECT_URL="$DATABASE_URL"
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
    step "Seeding the database — production mode: owner account only (admin: ${ADMIN_EMAIL:-?})"
    MIGRATED=1   # the database changed in this run (reported on failure; never restored automatically)
    # ADMIN_PASSWORD is passed only to the seed process (environment, not the command line)
    SEED_MODE=production ADMIN_PASSWORD="$(env_file_get "$TMP_LOCAL/server.env" ADMIN_PASSWORD)" npx prisma db seed
    # the initial password is no longer needed on the server
    rr drop-env-key ADMIN_PASSWORD
    warn "ADMIN_PASSWORD was removed from the server .env. Log in as ${ADMIN_EMAIL:-the admin} with the password in"
    warn "  $CONF_DIR/env.production, change it in the admin, then delete the ADMIN_PASSWORD line from that file."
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
