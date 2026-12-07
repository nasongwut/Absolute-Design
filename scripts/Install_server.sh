#!/usr/bin/env bash
# =============================================================================
#  Install_server.sh — prepare a fresh Ubuntu server to run this Next.js app
#
#  Run from your local machine (macOS / Linux), at the project root:
#     bash scripts/Install_server.sh               full setup
#     bash scripts/Install_server.sh --stack-only  re-install the software stack only
#
#  Steps
#    1) Ask for server IP, initial login (root), new user, GitHub email, etc.
#    2) Create a local SSH key (unique file name, never overwrites ~/.ssh files)
#    3) SSH in with the initial login -> create a sudo user, install the
#       public key, create a GitHub SSH key on the server
#    4) Verify key login + sudo for the new user BEFORE locking sshd, then:
#         - no root login
#         - no password login (SSH keys only)
#         - only the new user may log in
#    5) Install Nginx, PostgreSQL, pgAdmin 4, Node.js, PM2, Certbot,
#       UFW, Fail2ban, swap, unattended-upgrades
#    6) Save every value + how-to as Markdown in scripts/servers/<ip>-<time>/
#       (this folder is git-ignored — it contains passwords, never commit it)
#
#  Supported servers: Ubuntu 22.04 / 24.04 / 26.04 (apt-based)
# =============================================================================
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
OUT_BASE="$SCRIPT_DIR/servers"
TS="$(date +%Y%m%d-%H%M%S)"

# -----------------------------------------------------------------------------
# Project defaults (offered as defaults in the prompts — change them here)
# -----------------------------------------------------------------------------
DEF_HEALTH_PATHS="/th /admin-login"   # paths that must return 200 (/ redirects to /th or /en)
DEF_NODE_MAJOR="24"                   # Next.js 16 needs Node >= 20.9
DEF_PG_VERSION="18"
DEF_TIMEZONE="Asia/Bangkok"
HARDEN_FILE="/etc/ssh/sshd_config.d/00-server-hardening.conf"

STACK_ONLY=0
case "${1:-}" in
  --stack-only) STACK_ONLY=1 ;;
  -h|--help) sed -n '2,25p' "$0"; exit 0 ;;
  "") ;;
  *) echo "Unknown option: $1  (use --stack-only or --help)"; exit 1 ;;
esac

# -----------------------------------------------------------------------------
# helpers
# -----------------------------------------------------------------------------
if [ -t 1 ]; then
  C_B=$'\033[1m'; C_G=$'\033[32m'; C_Y=$'\033[33m'; C_R=$'\033[31m'; C_C=$'\033[36m'; C_0=$'\033[0m'
else
  C_B=""; C_G=""; C_Y=""; C_R=""; C_C=""; C_0=""
fi
step() { printf '\n%s==> %s%s\n' "$C_C$C_B" "$*" "$C_0"; }
ok()   { printf '%s✔ %s%s\n' "$C_G" "$*" "$C_0"; }
warn() { printf '%s! %s%s\n' "$C_Y" "$*" "$C_0" >&2; }
die()  { printf '%s✘ %s%s\n' "$C_R" "$*" "$C_0" >&2; exit 1; }

TMP_LOCAL="$(mktemp -d "${TMPDIR:-/tmp}/srv-install.XXXXXX")"
chmod 700 "$TMP_LOCAL"
cleanup() { rm -rf "$TMP_LOCAL"; }
trap cleanup EXIT
trap 'die "Stopped at line $LINENO (command: $BASH_COMMAND)"' ERR

# ask VAR "question" [default]
ask() {
  local __var="$1" __prompt="$2" __def="${3:-}" __ans=""
  while :; do
    if [ -n "$__def" ]; then
      read -r -p "$__prompt [$__def]: " __ans || true
      __ans="${__ans:-$__def}"
    else
      read -r -p "$__prompt: " __ans || true
    fi
    [ -n "$__ans" ] && break
    warn "Cannot be empty"
  done
  printf -v "$__var" '%s' "$__ans"
}

# ask_optional VAR "question"  (may be empty)
ask_optional() {
  local __var="$1" __prompt="$2" __ans=""
  read -r -p "$__prompt: " __ans || true
  printf -v "$__var" '%s' "$__ans"
}

# ask_secret VAR "question" [confirm=1] [allow_empty=0]
ask_secret() {
  local __var="$1" __prompt="$2" __confirm="${3:-1}" __empty="${4:-0}" __a="" __b=""
  while :; do
    read -r -s -p "$__prompt: " __a || true; echo
    if [ -z "$__a" ] && [ "$__empty" != 1 ]; then warn "Cannot be empty"; continue; fi
    if [ "$__confirm" = 1 ] && [ -n "$__a" ]; then
      read -r -s -p "  Confirm: " __b || true; echo
      [ "$__a" = "$__b" ] || { warn "Does not match, try again"; continue; }
    fi
    break
  done
  printf -v "$__var" '%s' "$__a"
}

# confirm "question" [y|n]
confirm() {
  local __def="${2:-y}" __ans=""
  read -r -p "$1 [$( [ "$__def" = y ] && echo Y/n || echo y/N )]: " __ans || true
  __ans="${__ans:-$__def}"
  case "$__ans" in y|Y|yes|YES) return 0 ;; *) return 1 ;; esac
}

need() { command -v "$1" >/dev/null 2>&1 || die "Command '$1' not found on this machine"; }
gen_secret() { openssl rand -hex "${1:-24}"; }
slugify() { printf '%s' "$1" | tr -c 'A-Za-z0-9' '_' | sed 's/__*/_/g; s/^_//; s/_$//'; }

for c in ssh ssh-keygen openssl sed tr; do need "$c"; done

# App name default = "name" in package.json (lower-case, a-z 0-9 _ -)
PKG_NAME="$(sed -n 's/^[[:space:]]*"name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$PROJECT_DIR/package.json" 2>/dev/null | head -1)"
PKG_NAME="${PKG_NAME##*/}"
DEF_APP_NAME="$(printf '%s' "${PKG_NAME:-$(basename "$PROJECT_DIR")}" | tr 'A-Z' 'a-z' | tr -c 'a-z0-9_-' '-' | sed 's/--*/-/g; s/^-//; s/-$//')"
DEF_APP_NAME="${DEF_APP_NAME:-webapp}"

# Keep scripts/servers/ out of git (it holds passwords and keys)
if git -C "$PROJECT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  REL_SCRIPT="${SCRIPT_DIR#"$PROJECT_DIR"/}"
  if ! git -C "$PROJECT_DIR" check-ignore -q "$REL_SCRIPT/servers/x" 2>/dev/null; then
    printf '\n# server credentials created by %s/Install_server.sh — never commit\n/%s/servers/\n' \
      "$REL_SCRIPT" "$REL_SCRIPT" >>"$PROJECT_DIR/.gitignore"
    ok "Added /$REL_SCRIPT/servers/ to .gitignore"
  fi
fi

# ssh needs SSH_ASKPASS_REQUIRE (OpenSSH >= 8.4) to send the password automatically
ssh_ver="$(ssh -V 2>&1 | sed -E 's/^OpenSSH_([0-9]+)\.([0-9]+).*/\1 \2/')"
read -r SSH_MAJ SSH_MIN <<<"$ssh_ver" || true
if [ "${SSH_MAJ:-0}" -lt 8 ] 2>/dev/null || { [ "${SSH_MAJ:-0}" -eq 8 ] && [ "${SSH_MIN:-0}" -lt 4 ]; } 2>/dev/null; then
  warn "OpenSSH on this machine is older than 8.4 — ssh may ask for the password itself; type the same password when asked"
fi

# -----------------------------------------------------------------------------
# SSH wrappers
# -----------------------------------------------------------------------------
SSH_COMMON=(-o StrictHostKeyChecking=accept-new -o ConnectTimeout=15 -o ServerAliveInterval=30)

ASKPASS="$TMP_LOCAL/askpass.sh"
cat >"$ASKPASS" <<'EOF'
#!/bin/sh
printf '%s\n' "$SRV_SSH_PASS"
EOF
chmod 700 "$ASKPASS"

# ssh as the initial user (password or existing key)
ssh_init() {
  if [ "$INIT_AUTH" = "password" ]; then
    SRV_SSH_PASS="$INIT_PASS" SSH_ASKPASS="$ASKPASS" SSH_ASKPASS_REQUIRE=force DISPLAY="${DISPLAY:-:0}" \
      ssh "${SSH_COMMON[@]}" -p "$SSH_PORT" \
        -o PreferredAuthentications=password,keyboard-interactive -o PubkeyAuthentication=no \
        -o NumberOfPasswordPrompts=1 \
        "$INIT_USER@$SERVER" "$@"
  else
    ssh "${SSH_COMMON[@]}" -p "$SSH_PORT" -i "$INIT_KEY" -o IdentitiesOnly=yes -o BatchMode=yes \
      "$INIT_USER@$SERVER" "$@"
  fi
}

# ssh as the new user with the generated key (no password)
ssh_new() {
  ssh "${SSH_COMMON[@]}" -p "$SSH_PORT" -i "$LOCAL_KEY" -o IdentitiesOnly=yes -o BatchMode=yes \
    -o PasswordAuthentication=no "$NEW_USER@$SERVER" "$@"
}

# run_remote <init|new> <local_script>   — upload, then run as root
run_remote() {
  local who="$1" file="$2" rpath="/tmp/srv-$$-$RANDOM.sh" fn sudo_pw
  if [ "$who" = init ]; then fn=ssh_init; sudo_pw="$INIT_PASS"; else fn=ssh_new; sudo_pw="$NEW_PASS"; fi
  "$fn" "umask 077; cat > $rpath" <"$file"
  if [ "$who" = init ] && [ "$INIT_USER" = root ]; then
    "$fn" "bash $rpath; rc=\$?; rm -f $rpath; exit \$rc" </dev/null
  else
    printf '%s\n' "$sudo_pw" | "$fn" "sudo -S -p '' bash $rpath; rc=\$?; rm -f $rpath; exit \$rc"
  fi
}

# variables -> header of a remote script (escaped with %q)
env_header() {
  local v
  echo '#!/usr/bin/env bash'
  echo 'set -Eeuo pipefail'
  echo 'export DEBIAN_FRONTEND=noninteractive'
  for v in "$@"; do printf '%s=%q\n' "$v" "${!v-}"; done
}

# =============================================================================
# 1) Collect values
# =============================================================================
step "1) Server details"
ask SERVER   "Server IP address / hostname"
while :; do ask SSH_PORT "SSH port" "22"; [[ "$SSH_PORT" =~ ^[0-9]+$ ]] && break; warn "Port must be a number"; done

if [ "$STACK_ONLY" = 1 ]; then
  ask NEW_USER  "Existing user (SSH key login)"
  ask LOCAL_KEY "Path to the private key on this machine" "$HOME/.ssh/id_ed25519"
  LOCAL_KEY="${LOCAL_KEY/#\~/$HOME}"
  [ -f "$LOCAL_KEY" ] || die "File not found: $LOCAL_KEY"
  ask_secret NEW_PASS "sudo password of $NEW_USER" 0
  GITHUB_EMAIL=""; GIT_NAME=""; INIT_USER="(skipped)"; INIT_AUTH="-"; INIT_PASS=""
else
  ask INIT_USER "Initial user that can log in now (usually root)" "root"
  echo "  Login method for $INIT_USER:  1) password   2) existing key file"
  ask INIT_AUTH_CHOICE "Choose" "1"
  if [ "$INIT_AUTH_CHOICE" = 2 ]; then
    INIT_AUTH="key"
    ask INIT_KEY "Path to key file" "$HOME/.ssh/id_ed25519"
    INIT_KEY="${INIT_KEY/#\~/$HOME}"
    [ -f "$INIT_KEY" ] || die "File not found: $INIT_KEY"
    if [ "$INIT_USER" != root ]; then
      ask_secret INIT_PASS "sudo password of $INIT_USER" 0
    else
      INIT_PASS=""
    fi
  else
    INIT_AUTH="password"
    ask_secret INIT_PASS "Password of $INIT_USER" 0
  fi

  echo
  while :; do
    ask NEW_USER "New user to create (a-z 0-9 _ -)"
    if [[ "$NEW_USER" =~ ^[a-z_][a-z0-9_-]{0,31}$ ]] && [ "$NEW_USER" != root ]; then break; fi
    warn "Invalid user name"
  done
  while :; do
    ask_secret NEW_PASS "Password for $NEW_USER (used for sudo)" 1
    [ "${#NEW_PASS}" -ge 8 ] && break
    warn "Use at least 8 characters"
  done
  ask GITHUB_EMAIL "GitHub email (for the server's GitHub SSH key)"
  ask GIT_NAME     "Name for git commits on the server" "$NEW_USER"
fi

echo
step "Next.js production settings"
ask_optional DOMAIN "Website domain (e.g. example.com — leave empty if none yet)"
DOMAIN="${DOMAIN#http://}"; DOMAIN="${DOMAIN#https://}"; DOMAIN="${DOMAIN#www.}"; DOMAIN="${DOMAIN%%/*}"
while :; do ask APP_NAME "App name (used for PM2 / nginx / folder)" "$DEF_APP_NAME"; [[ "$APP_NAME" =~ ^[a-z0-9_-]+$ ]] && break; warn "Only a-z 0-9 _ - allowed"; done
while :; do ask APP_PORT "Port Next.js runs on (the next port is used for blue/green)" "3000"; [[ "$APP_PORT" =~ ^[0-9]+$ ]] && break; warn "Port must be a number"; done
ask APP_DIR      "App folder on the server" "/var/www/$APP_NAME"
ask HEALTH_PATHS "Health-check paths that must return 200 (space separated)" "$DEF_HEALTH_PATHS"
ask NODE_MAJOR   "Node.js major version (LTS)" "$DEF_NODE_MAJOR"
ask PG_VERSION   "PostgreSQL version" "$DEF_PG_VERSION"
DB_DEF="$(printf '%s' "$APP_NAME" | tr '-' '_')"
while :; do ask DB_NAME "Database name" "$DB_DEF"; [[ "$DB_NAME" =~ ^[a-z_][a-z0-9_]*$ ]] && break; warn "Only a-z 0-9 _ allowed"; done
while :; do ask DB_USER "Database user" "$DB_DEF"; [[ "$DB_USER" =~ ^[a-z_][a-z0-9_]*$ ]] && break; warn "Only a-z 0-9 _ allowed"; done
DB_PASS="$(gen_secret 24)"
ask ADMIN_EMAIL   "Email of the first admin account (created by the seed)" "admin@${DOMAIN:-example.com}"
ADMIN_PASSWORD="$(gen_secret 10)"
ask PGADMIN_EMAIL "Email for pgAdmin login" "${GITHUB_EMAIL:-$ADMIN_EMAIL}"
PGADMIN_PASS="$(gen_secret 12)"
ask TIMEZONE "Timezone" "$DEF_TIMEZONE"
ENABLE_SSL="n"
if [ -n "$DOMAIN" ] && confirm "Issue SSL (Let's Encrypt) now? (DNS for $DOMAIN must already point to $SERVER)" n; then
  ENABLE_SSL="y"
  ask SSL_EMAIL "Email for Let's Encrypt" "${GITHUB_EMAIL:-$PGADMIN_EMAIL}"
fi
SSL_EMAIL="${SSL_EMAIL:-}"

SLUG="$(slugify "$SERVER")"
OUT_DIR="$OUT_BASE/${SLUG}-${TS}"
mkdir -p "$OUT_DIR"; chmod 700 "$OUT_BASE" "$OUT_DIR"
LOG="$OUT_DIR/install.log"
exec > >(tee -a "$LOG") 2>&1
ok "Logging to $LOG"

echo
echo "${C_B}Summary${C_0}"
echo "  Server        : $SERVER:$SSH_PORT"
[ "$STACK_ONLY" = 1 ] || echo "  Initial login : $INIT_USER ($INIT_AUTH)"
echo "  New user      : $NEW_USER"
echo "  Domain        : ${DOMAIN:-(none)}"
echo "  App           : $APP_NAME  ->  $APP_DIR  (port $APP_PORT)"
echo "  Health paths  : $HEALTH_PATHS"
echo "  Node / PG     : $NODE_MAJOR / $PG_VERSION"
confirm "Start now?" y || die "Cancelled"

# =============================================================================
# 2) Create a local SSH key (never overwrites)
# =============================================================================
if [ "$STACK_ONLY" = 0 ]; then
  step "2) Create SSH key on this machine"
  mkdir -p "$HOME/.ssh"; chmod 700 "$HOME/.ssh"
  base="$HOME/.ssh/id_ed25519_${SLUG}_${NEW_USER}"
  LOCAL_KEY="$base"; n=1
  while [ -e "$LOCAL_KEY" ] || [ -e "$LOCAL_KEY.pub" ]; do
    LOCAL_KEY="${base}_${TS}"; [ "$n" -gt 1 ] && LOCAL_KEY="${base}_${TS}_$n"; n=$((n+1))
  done
  ssh-keygen -q -t ed25519 -a 100 -N "" -C "${NEW_USER}@${SERVER} (${APP_NAME} ${TS})" -f "$LOCAL_KEY"
  chmod 600 "$LOCAL_KEY"; chmod 644 "$LOCAL_KEY.pub"
  ok "Key created: $LOCAL_KEY  (and .pub)"
fi
LOCAL_PUB="$(cat "$LOCAL_KEY.pub" 2>/dev/null || ssh-keygen -y -f "$LOCAL_KEY")"

# =============================================================================
# 3) Bootstrap: user + key + GitHub key  (sshd not locked yet)
# =============================================================================
if [ "$STACK_ONLY" = 0 ]; then
  step "3) Test connection as $INIT_USER"
  ssh_init "echo connected-as-\$(whoami)" </dev/null || die "Cannot log in as $INIT_USER@$SERVER — check IP / port / password"
  ok "Connected"

  step "3) Create user $NEW_USER, install public key, create GitHub key"
  BOOT="$TMP_LOCAL/bootstrap.sh"
  {
    env_header NEW_USER NEW_PASS LOCAL_PUB GITHUB_EMAIL GIT_NAME
    cat <<'REMOTE'
command -v apt-get >/dev/null || { echo "This server is not Debian/Ubuntu (no apt-get)"; exit 1; }
. /etc/os-release; echo "OS: $PRETTY_NAME"

if id "$NEW_USER" >/dev/null 2>&1; then
  echo "User $NEW_USER already exists — updating password/groups"
else
  adduser --disabled-password --gecos "" "$NEW_USER"
fi
printf '%s:%s\n' "$NEW_USER" "$NEW_PASS" | chpasswd
usermod -aG sudo "$NEW_USER"

H="$(getent passwd "$NEW_USER" | cut -d: -f6)"
install -d -m 700 -o "$NEW_USER" -g "$NEW_USER" "$H/.ssh"
touch "$H/.ssh/authorized_keys"
grep -qxF "$LOCAL_PUB" "$H/.ssh/authorized_keys" || printf '%s\n' "$LOCAL_PUB" >> "$H/.ssh/authorized_keys"
chmod 600 "$H/.ssh/authorized_keys"; chown "$NEW_USER:$NEW_USER" "$H/.ssh/authorized_keys"

# GitHub key on the server (never overwrite)
GH="$H/.ssh/id_ed25519_github"
if [ -f "$GH" ]; then
  echo "GitHub key already exists: $GH"
else
  sudo -u "$NEW_USER" ssh-keygen -q -t ed25519 -N "" -C "$GITHUB_EMAIL" -f "$GH"
fi
CFG="$H/.ssh/config"
if ! grep -q 'id_ed25519_github' "$CFG" 2>/dev/null; then
  cat >> "$CFG" <<EOF

Host github.com
  HostName github.com
  User git
  IdentityFile ~/.ssh/id_ed25519_github
  IdentitiesOnly yes
EOF
fi
chown "$NEW_USER:$NEW_USER" "$CFG"; chmod 600 "$CFG"
ssh-keyscan -t ed25519,rsa,ecdsa github.com 2>/dev/null | sudo -u "$NEW_USER" tee -a "$H/.ssh/known_hosts" >/dev/null || true
sudo -u "$NEW_USER" git config --global user.email "$GITHUB_EMAIL" 2>/dev/null || true
sudo -u "$NEW_USER" git config --global user.name "$GIT_NAME" 2>/dev/null || true
echo "bootstrap done"
REMOTE
  } >"$BOOT"
  run_remote init "$BOOT"
  ok "User created and key installed"

  # ---------------------------------------------------------------------------
  # 4) Verify key + sudo for the new user before locking sshd
  # ---------------------------------------------------------------------------
  step "4) Test $NEW_USER login with SSH key (before locking)"
  ssh_new "echo key-login-ok as \$(whoami)" </dev/null \
    || die "Key login failed — sshd NOT locked yet, root/password login still works"
  printf '%s\n' "$NEW_PASS" | ssh_new "sudo -S -p '' true" \
    || die "sudo for $NEW_USER failed — sshd NOT locked yet"
  ok "Key login + sudo work"

  step "4) Lock SSH: no root, no passwords, only $NEW_USER"
  HARD="$TMP_LOCAL/harden.sh"
  {
    env_header NEW_USER HARDEN_FILE
    cat <<'REMOTE'
D="$(dirname "$HARDEN_FILE")"
mkdir -p "$D"
cp -a /etc/ssh/sshd_config "/etc/ssh/sshd_config.bak.$(date +%Y%m%d%H%M%S)"
# make sure sshd_config includes sshd_config.d (already true on Ubuntu 22.04+)
grep -qE '^\s*Include\s+/etc/ssh/sshd_config.d/\*\.conf' /etc/ssh/sshd_config \
  || sed -i '1i Include /etc/ssh/sshd_config.d/*.conf' /etc/ssh/sshd_config
# "00-" so it is read before 50-cloud-init.conf (sshd uses the first value it finds)
cat > "$HARDEN_FILE" <<EOF
# created by Install_server.sh
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
ChallengeResponseAuthentication no
PermitEmptyPasswords no
PubkeyAuthentication yes
AuthenticationMethods publickey
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
AllowUsers $NEW_USER
EOF
chmod 644 "$HARDEN_FILE"
if ! sshd -t; then
  echo "sshd config invalid — reverting"; rm -f "$HARDEN_FILE"; exit 1
fi
systemctl reload ssh 2>/dev/null || systemctl reload sshd 2>/dev/null || systemctl restart ssh
echo "sshd hardened:"; sshd -T 2>/dev/null | grep -Ei '^(permitrootlogin|passwordauthentication|allowusers|pubkeyauthentication) ' || true
REMOTE
  } >"$HARD"
  run_remote new "$HARD"

  ssh_new "echo still-ok" </dev/null >/dev/null || die "Key login no longer works after locking! Use your provider's console to delete $HARDEN_FILE"
  ok "After lock: $NEW_USER can log in with key"
  if [ "$INIT_AUTH" = password ]; then
    if ssh_init "true" </dev/null >/dev/null 2>&1; then
      warn "$INIT_USER can still log in with a password — check /etc/ssh/sshd_config.d/ on the server"
    else
      ok "$INIT_USER password login is now rejected"
    fi
  fi
fi

# =============================================================================
# 5) Install the stack for Next.js production
# =============================================================================
step "5) Install Nginx, PostgreSQL, pgAdmin, Node.js, PM2, ... (takes several minutes)"
STACK="$TMP_LOCAL/stack.sh"
{
  env_header NEW_USER SSH_PORT DOMAIN APP_NAME APP_PORT APP_DIR NODE_MAJOR PG_VERSION \
             DB_NAME DB_USER DB_PASS PGADMIN_EMAIL PGADMIN_PASS TIMEZONE ENABLE_SSL SSL_EMAIL
  cat <<'REMOTE'
log() { printf '\n--- %s\n' "$*"; }
H="$(getent passwd "$NEW_USER" | cut -d: -f6)"

log "apt update / upgrade"
apt-get update -y
apt-get -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold upgrade -y
apt-get install -y curl ca-certificates gnupg lsb-release git build-essential unzip jq htop \
  ufw fail2ban unattended-upgrades postgresql-common

log "timezone $TIMEZONE"
timedatectl set-timezone "$TIMEZONE" || true

log "swap (if RAM < 4GB and no swap yet)"
MEM_MB=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)
if [ "$MEM_MB" -lt 4096 ] && ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile; mkswap /swapfile; swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  sysctl -w vm.swappiness=10; echo 'vm.swappiness=10' > /etc/sysctl.d/99-swappiness.conf
fi

log "unattended-upgrades (automatic security updates)"
dpkg-reconfigure -f noninteractive unattended-upgrades || true

log "Node.js $NODE_MAJOR (NodeSource) + PM2"
if ! command -v node >/dev/null || [ "$(node -v | sed -E 's/^v([0-9]+).*/\1/')" != "$NODE_MAJOR" ]; then
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | bash -
  apt-get install -y nodejs
fi
node -v; npm -v
npm install -g pm2
env PATH="$PATH:/usr/bin" pm2 startup systemd -u "$NEW_USER" --hp "$H" >/dev/null
systemctl enable "pm2-$NEW_USER" >/dev/null 2>&1 || true

log "PostgreSQL $PG_VERSION (PGDG)"
if ! dpkg -s "postgresql-$PG_VERSION" >/dev/null 2>&1; then
  /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
  apt-get update -y
  apt-get install -y "postgresql-$PG_VERSION" "postgresql-client-$PG_VERSION"
fi
systemctl enable --now postgresql
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${DB_USER}') THEN
    CREATE ROLE "${DB_USER}" LOGIN PASSWORD '${DB_PASS}';
  ELSE
    ALTER ROLE "${DB_USER}" WITH LOGIN PASSWORD '${DB_PASS}';
  END IF;
END
\$\$;
SQL
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1 \
  || sudo -u postgres createdb -O "$DB_USER" "$DB_NAME"
# Production uses "prisma migrate deploy" (no shadow DB), so CREATEDB is not needed
echo "PostgreSQL listens on localhost only (default) — not exposed to the internet"

log "Docker + pgAdmin 4 (127.0.0.1:5050, reachable only through an SSH tunnel)"
apt-get install -y docker.io
systemctl enable --now docker
usermod -aG docker "$NEW_USER"
if ! docker ps -a --format '{{.Names}}' | grep -qx pgadmin; then
  docker run -d --name pgadmin --restart unless-stopped --network host \
    -e PGADMIN_DEFAULT_EMAIL="$PGADMIN_EMAIL" \
    -e PGADMIN_DEFAULT_PASSWORD="$PGADMIN_PASS" \
    -e PGADMIN_LISTEN_ADDRESS=127.0.0.1 \
    -e PGADMIN_LISTEN_PORT=5050 \
    -e PGADMIN_CONFIG_SERVER_MODE=True \
    -v pgadmin-data:/var/lib/pgadmin \
    dpage/pgadmin4:latest
else
  echo "pgadmin container already exists (its original password stays — the new one in the summary has no effect)"
  docker start pgadmin >/dev/null || true
fi

log "Nginx reverse proxy -> 127.0.0.1:$APP_PORT"
apt-get install -y nginx certbot python3-certbot-nginx
SERVER_NAMES="_"
[ -n "$DOMAIN" ] && SERVER_NAMES="$DOMAIN www.$DOMAIN"
cat > "/etc/nginx/sites-available/$APP_NAME" <<EOF
upstream ${APP_NAME}_next {
    server 127.0.0.1:${APP_PORT};
    keepalive 64;
}

server {
    listen 80;
    listen [::]:80;
    server_name ${SERVER_NAMES};

    client_max_body_size 20m;
    server_tokens off;

    gzip on;
    gzip_proxied any;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;

    location /_next/static/ {
        proxy_pass http://${APP_NAME}_next;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location / {
        proxy_pass http://${APP_NAME}_next;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 60s;
    }
}
EOF
ln -sf "/etc/nginx/sites-available/$APP_NAME" "/etc/nginx/sites-enabled/$APP_NAME"
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable --now nginx
systemctl reload nginx

log "Firewall (UFW): SSH port $SSH_PORT + HTTP/HTTPS only"
ufw allow "${SSH_PORT}/tcp"
ufw allow 'Nginx Full'
ufw --force enable
ufw status verbose || true

log "Fail2ban for sshd"
cat > /etc/fail2ban/jail.d/sshd.local <<EOF
[sshd]
enabled = true
port = ${SSH_PORT}
maxretry = 5
findtime = 10m
bantime = 1h
EOF
systemctl enable --now fail2ban
systemctl restart fail2ban

log "App folder $APP_DIR"
install -d -o "$NEW_USER" -g "$NEW_USER" -m 755 "$APP_DIR"

if [ "$ENABLE_SSL" = y ] && [ -n "$DOMAIN" ]; then
  log "Issue SSL for $DOMAIN"
  certbot --nginx --non-interactive --agree-tos -m "$SSL_EMAIL" -d "$DOMAIN" -d "www.$DOMAIN" --redirect \
    || certbot --nginx --non-interactive --agree-tos -m "$SSL_EMAIL" -d "$DOMAIN" --redirect \
    || echo "!! SSL issuance failed — check DNS, then run certbot manually later"
fi

log "Installed versions"
echo "node:   $(node -v)"
echo "npm:    $(npm -v)"
echo "pm2:    $(pm2 -v 2>/dev/null | tail -1)"
echo "nginx:  $(nginx -v 2>&1)"
echo "psql:   $(psql --version)"
echo "docker: $(docker --version)"
echo "STACK_DONE"
REMOTE
} >"$STACK"
run_remote new "$STACK"
ok "Stack installed"

# GitHub public key + versions
GITHUB_PUB="$(ssh_new 'cat ~/.ssh/id_ed25519_github.pub 2>/dev/null' </dev/null || true)"
VERSIONS="$(ssh_new 'echo "Node $(node -v) / npm $(npm -v) / $(psql --version) / $(nginx -v 2>&1)"' </dev/null || true)"

# =============================================================================
# 6) ~/.ssh/config alias + save everything
# =============================================================================
HOST_ALIAS="${APP_NAME}-server"
if confirm "Add Host '$HOST_ALIAS' to ~/.ssh/config so you can just type 'ssh $HOST_ALIAS'?" y; then
  touch "$HOME/.ssh/config"; chmod 600 "$HOME/.ssh/config"
  if grep -qE "^Host[[:space:]]+$HOST_ALIAS\$" "$HOME/.ssh/config"; then
    HOST_ALIAS="${HOST_ALIAS}-${TS}"
  fi
  cp "$HOME/.ssh/config" "$HOME/.ssh/config.bak.$TS"
  cat >>"$HOME/.ssh/config" <<EOF

# added by Install_server.sh ($TS)
Host $HOST_ALIAS
  HostName $SERVER
  Port $SSH_PORT
  User $NEW_USER
  IdentityFile $LOCAL_KEY
  IdentitiesOnly yes
EOF
  ok "Added Host $HOST_ALIAS (backup: ~/.ssh/config.bak.$TS)"
  SSH_SHORT="ssh $HOST_ALIAS"
else
  SSH_SHORT="(alias not added)"
fi

# If SSL failed (e.g. DNS not pointing here yet), record it as no SSL
if [ "$ENABLE_SSL" = y ] && grep -q 'SSL issuance failed' "$LOG" 2>/dev/null; then
  ENABLE_SSL="n"
  warn "SSL issuance failed — point DNS for $DOMAIN to $SERVER, then run the certbot command in SERVER_INFO.md"
fi

PORT_FLAG=""; [ "$SSH_PORT" != 22 ] && PORT_FLAG="-p $SSH_PORT "
SSH_FULL="ssh ${PORT_FLAG}-i $LOCAL_KEY $NEW_USER@$SERVER"
TUNNEL="ssh ${PORT_FLAG}-i $LOCAL_KEY -N -L 5050:127.0.0.1:5050 $NEW_USER@$SERVER"
DATABASE_URL="postgresql://${DB_USER}:${DB_PASS}@127.0.0.1:5432/${DB_NAME}"
SITE_URL="http://${DOMAIN:-$SERVER}"; [ -n "$DOMAIN" ] && SITE_URL="https://$DOMAIN"
[ -n "$GITHUB_PUB" ] && printf '%s\n' "$GITHUB_PUB" >"$OUT_DIR/github_key_on_server.pub"

# env.production -> uploaded as $APP_DIR/shared/.env on the first deploy
{
  echo "# Production environment — created by Install_server.sh ($TS)"
  echo "# Uploaded to $APP_DIR/shared/.env on the first deploy. Later edits: change the file on the server."
  printf 'NODE_ENV="production"\n'
  printf 'DATABASE_URL="%s"\n' "$DATABASE_URL"
  printf 'DIRECT_URL="%s"\n' "$DATABASE_URL"
  printf 'SITE_URL="%s"\n' "$SITE_URL"
  printf 'ADMIN_EMAIL="%s"\n' "$ADMIN_EMAIL"
  printf 'ADMIN_PASSWORD="%s"\n' "$ADMIN_PASSWORD"
  # any other keys listed in .env.example (empty — fill them in before deploying)
  if [ -f "$PROJECT_DIR/.env.example" ]; then
    grep -E '^[[:space:]]*(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*=' "$PROJECT_DIR/.env.example" \
      | sed -E 's/^[[:space:]]*(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)=.*/\2/' | sort -u \
      | while read -r k; do
          case " NODE_ENV DATABASE_URL DIRECT_URL SITE_URL ADMIN_EMAIL ADMIN_PASSWORD " in *" $k "*) continue ;; esac
          printf '%s=""\n' "$k"
        done
  fi
} >"$OUT_DIR/env.production"

# Values for first_deploy.sh (sourced by bash)
{
  echo "# Created by Install_server.sh ($TS) — used by first_deploy.sh / deploy.sh"
  for v in SERVER SSH_PORT NEW_USER LOCAL_KEY APP_NAME APP_DIR APP_PORT DOMAIN ENABLE_SSL DB_NAME DB_USER HEALTH_PATHS; do
    printf '%s=%q\n' "$v" "${!v-}"
  done
} >"$OUT_DIR/server.conf"
chmod 600 "$OUT_DIR/server.conf"

REL_SCRIPT="${SCRIPT_DIR#"$PROJECT_DIR"/}"
SUMMARY="$OUT_DIR/SERVER_INFO.md"
cat >"$SUMMARY" <<EOF
# Server: $SERVER  (installed $TS)

> ⚠️ This file contains real passwords — keep it on your machine only. Never commit or share it.

## 1. Access

| Item | Value |
|---|---|
| Server | \`$SERVER\` port \`$SSH_PORT\` |
| User | \`$NEW_USER\` |
| Password (sudo only — SSH password login is disabled) | \`$NEW_PASS\` |
| Private key (local) | \`$LOCAL_KEY\` |
| Public key (local) | \`$LOCAL_KEY.pub\` |
| root / password login | **disabled** (only \`$NEW_USER\` with an SSH key) |
| Website | $SITE_URL |
| Versions | $VERSIONS |

## 2. SSH into the server

\`\`\`bash
$SSH_FULL
\`\`\`

Short form (if the alias was added):

\`\`\`bash
$SSH_SHORT
\`\`\`

Moving to a new computer: copy \`$LOCAL_KEY\` into \`~/.ssh/\` on the new machine and \`chmod 600\` it.

### Allow another machine / person to log in

\`\`\`bash
# Option 1: from a machine that already has access, push the new public key
cat ~/.ssh/<new_key>.pub | $SSH_FULL 'cat >> ~/.ssh/authorized_keys'

# Option 2: on the server
nano ~/.ssh/authorized_keys      # one public key per line
chmod 600 ~/.ssh/authorized_keys
\`\`\`

> To let another server user log in, add it to \`AllowUsers\` in \`$HARDEN_FILE\`
> then run \`sudo sshd -t && sudo systemctl reload ssh\`

## 3. GitHub SSH key (on the server)

- Private: \`~/.ssh/id_ed25519_github\` (on the server)
- Email: \`${GITHUB_EMAIL:-(not set)}\`
- Public key (paste into GitHub):

\`\`\`
${GITHUB_PUB:-(could not read it — run: cat ~/.ssh/id_ed25519_github.pub on the server)}
\`\`\`

Add it at GitHub → Settings → **SSH and GPG keys** → New SSH key,
or as a read-only **Deploy key** in the repo → Settings → Deploy keys.
Not needed for normal deploys (the app is built locally and uploaded).

Test on the server:

\`\`\`bash
ssh -T git@github.com     # should print "Hi <username>! You've successfully authenticated"
\`\`\`

## 4. PostgreSQL

| Item | Value |
|---|---|
| Version | $PG_VERSION (localhost only) |
| Database | \`$DB_NAME\` |
| User | \`$DB_USER\` |
| Password | \`$DB_PASS\` |
| DATABASE_URL | \`$DATABASE_URL\` |

\`\`\`bash
psql "$DATABASE_URL"          # on the server
sudo -u postgres psql          # as superuser
\`\`\`

## 5. pgAdmin 4

pgAdmin runs in Docker on \`127.0.0.1:5050\` (not exposed to the internet). Open an SSH tunnel:

\`\`\`bash
$TUNNEL
\`\`\`

then browse to http://localhost:5050

| Item | Value |
|---|---|
| Email | \`$PGADMIN_EMAIL\` |
| Password | \`$PGADMIN_PASS\` |

Register the server in pgAdmin: Host \`127.0.0.1\`, Port \`5432\`, DB \`$DB_NAME\`, User \`$DB_USER\`, Password from section 4.

## 6. Deploy (zero-downtime)

Use \`$REL_SCRIPT/first_deploy.sh\` on your machine — it backs up every database, migrates, builds locally,
switches versions without downtime, and rolls back automatically if the new version fails.
It reads \`$(basename "$OUT_DIR")/server.conf\` and, the first time, uploads \`env.production\` as \`$APP_DIR/shared/.env\`.

\`\`\`bash
bash $REL_SCRIPT/first_deploy.sh              # deploy the current project
bash $REL_SCRIPT/deploy.sh --status           # running release / releases / backups
bash $REL_SCRIPT/deploy.sh --rollback         # back to the previous release
\`\`\`

First admin account (created by the seed on the first deploy):

| Item | Value |
|---|---|
| ADMIN_EMAIL | \`$ADMIN_EMAIL\` |
| ADMIN_PASSWORD | \`$ADMIN_PASSWORD\` |

Change these in \`env.production\` before the first deploy if you like, and change the password in the admin after logging in.

## 7. Common commands

\`\`\`bash
pm2 status
pm2 logs
sudo nginx -t && sudo systemctl reload nginx
sudo tail -f /var/log/nginx/error.log
sudo systemctl status postgresql
docker ps                              # pgAdmin
sudo ufw status
sudo fail2ban-client status sshd
\`\`\`

### SSL (if not issued yet)

\`\`\`bash
sudo certbot --nginx -d ${DOMAIN:-<domain>} -d www.${DOMAIN:-<domain>} --redirect -m ${SSL_EMAIL:-<email>} --agree-tos
\`\`\`

## 8. Files on the server

| File | Purpose |
|---|---|
| \`$HARDEN_FILE\` | SSH lockdown (no root, no passwords) |
| \`/etc/nginx/sites-available/$APP_NAME\` | reverse proxy → 127.0.0.1:$APP_PORT |
| \`$APP_DIR\` | app releases, shared/.env, backups |
| \`/etc/fail2ban/jail.d/sshd.local\` | SSH brute-force protection |
| \`~/.ssh/id_ed25519_github\` | GitHub key |

## 9. If you cannot log in

- \`Permission denied (publickey)\` → make sure you use \`-i $LOCAL_KEY\` and the file is chmod 600
- \`REMOTE HOST IDENTIFICATION HAS CHANGED\` (OS reinstalled) → \`ssh-keygen -R $SERVER\`
- Banned by fail2ban → wait 1 hour, or use the provider console: \`sudo fail2ban-client unban <ip>\`
- Lost the key → use the provider's web/VNC console, log in as \`$NEW_USER\` + password, add a new key
EOF
chmod 600 "$SUMMARY" "$OUT_DIR/env.production"
[ -f "$OUT_DIR/github_key_on_server.pub" ] && chmod 644 "$OUT_DIR/github_key_on_server.pub"

step "Done 🎉"
cat "$SUMMARY"
echo
ok "All values saved to: $SUMMARY"
ok "Production .env: $OUT_DIR/env.production"
ok "Next: bash $REL_SCRIPT/first_deploy.sh"
