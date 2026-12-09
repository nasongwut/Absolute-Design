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
#       UFW, Fail2ban, swap, unattended-upgrades, nightly encrypted DB backup (systemd timer)
#    6) Save every value + how-to as Markdown in scripts/servers/<ip>-<time>/
#       (this folder is git-ignored — it contains passwords, never commit it)
#
#  Security notes
#    - First SSH connection: the server's host key fingerprint is shown and must be confirmed
#      against the provider console (or pinned: SSH_HOST_FINGERPRINT=SHA256:... bash ...)
#    - Node.js from the NodeSource apt repo with a pinned signing key (no curl | bash),
#      PM2 / pgAdmin pinned to exact versions (PM2_VERSION, PGADMIN_IMAGE)
#    - The deploy user is NOT in the docker group (docker = root); use "sudo docker ..."
#    - SECRET_BOX_KEY is generated into env.production — keep a copy outside the server backups
#    - Nightly DB backups are encrypted when BACKUP_AGE_RECIPIENT (age public key) or
#      BACKUP_GPG_RECIPIENT is given; otherwise plain (600) with a loud warning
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
# pinned versions (supply chain) — bump deliberately after checking release notes
PM2_VERSION="${PM2_VERSION:-7.1.2}"
PGADMIN_IMAGE="${PGADMIN_IMAGE:-dpage/pgadmin4:9.8}"          # a specific tag (or tag@sha256:<digest>)
# NodeSource apt signing key (https://github.com/nodesource/distributions) — the install stops if it differs
NODESOURCE_KEY_FPR="${NODESOURCE_KEY_FPR:-6F71F525282841EEDAF851B42F59B5F99B1BE0B4}"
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

# verify_host_key HOST PORT — first connection: show the server's SSH host key fingerprints and require
# confirmation against the provider console (or SSH_HOST_FINGERPRINT=SHA256:...), then save to known_hosts.
# Prevents a man-in-the-middle from capturing the initial root password (no blind "accept-new").
verify_host_key() {
  local host="$1" port="$2" kh="$HOME/.ssh/known_hosts" entry scan fps
  entry="$host"; [ "$port" != 22 ] && entry="[$host]:$port"
  mkdir -p "$HOME/.ssh"; chmod 700 "$HOME/.ssh"; touch "$kh"; chmod 600 "$kh"
  ssh-keygen -F "$entry" -f "$kh" >/dev/null 2>&1 && { ok "Host key of $entry already known"; return 0; }
  scan="$(ssh-keyscan -p "$port" -T 10 -t ed25519,ecdsa,rsa "$host" 2>/dev/null || true)"
  [ -n "$scan" ] || die "Cannot read the SSH host key of $entry — check IP / port"
  fps="$(printf '%s\n' "$scan" | ssh-keygen -lf - -E sha256)"
  warn "First connection to $entry. Host key fingerprints reported by the server:"
  printf '%s\n' "$fps" | sed 's/^/    /' >&2
  if [ -n "${SSH_HOST_FINGERPRINT:-}" ]; then
    printf '%s\n' "$fps" | grep -qF -- "$SSH_HOST_FINGERPRINT" \
      || die "Host key does not match SSH_HOST_FINGERPRINT=$SSH_HOST_FINGERPRINT — possible MITM, stopping"
    ok "Host key matches SSH_HOST_FINGERPRINT"
  else
    warn "Compare them with the provider's web console (run there: ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub)"
    confirm "Do the fingerprints match exactly?" n || die "Host key not confirmed — nothing was sent to the server"
  fi
  printf '%s\n' "$scan" >>"$kh"
  ok "Saved host key of $entry to $kh"
}
slugify() { printf '%s' "$1" | tr -c 'A-Za-z0-9' '_' | sed 's/__*/_/g; s/^_//; s/_$//'; }

for c in ssh ssh-keygen ssh-keyscan openssl sed tr; do need "$c"; done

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
# host key must already be in known_hosts (verify_host_key) — never accept an unknown key silently
SSH_COMMON=(-o StrictHostKeyChecking=yes -o ConnectTimeout=15 -o ServerAliveInterval=30)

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
echo
echo "  Nightly database backup (systemd timer, 02:30). Encrypt it with an age public key (age1...)"
echo "  — keep the matching private key OFF the server. Leave empty to use BACKUP_GPG_RECIPIENT or plain files."
ask_optional BACKUP_AGE_RECIPIENT "age recipient for backups (age1..., empty = none)"
BACKUP_AGE_RECIPIENT="${BACKUP_AGE_RECIPIENT:-}"
BACKUP_GPG_RECIPIENT="${BACKUP_GPG_RECIPIENT:-}"   # gpg key id/email (public key must be imported for root on the server)
while :; do ask BACKUP_KEEP_DAYS "Keep nightly backups for how many days" "${BACKUP_KEEP_DAYS:-14}"; [[ "$BACKUP_KEEP_DAYS" =~ ^[0-9]+$ ]] && break; warn "Must be a number"; done
ask_optional RCLONE_REMOTE "Off-host copy: rclone remote:path (empty = none; configure rclone for root on the server)"
RCLONE_REMOTE="${RCLONE_REMOTE:-}"
SECRET_BOX_KEY="$(openssl rand -base64 32)"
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
echo "  PM2 / pgAdmin : $PM2_VERSION / $PGADMIN_IMAGE"
echo "  DB backups    : nightly, keep $BACKUP_KEEP_DAYS days, $( [ -n "$BACKUP_AGE_RECIPIENT$BACKUP_GPG_RECIPIENT" ] && echo encrypted || echo 'NOT encrypted (no recipient)' )${RCLONE_REMOTE:+, copy to $RCLONE_REMOTE}"
confirm "Start now?" y || die "Cancelled"

# verify the server's SSH host key before sending any password / key to it
verify_host_key "$SERVER" "$SSH_PORT"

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
# never in the docker group (docker group = root without password) — use "sudo docker ..."
gpasswd -d "$NEW_USER" docker >/dev/null 2>&1 || true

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
             DB_NAME DB_USER DB_PASS PGADMIN_EMAIL PGADMIN_PASS TIMEZONE ENABLE_SSL SSL_EMAIL \
             PM2_VERSION PGADMIN_IMAGE NODESOURCE_KEY_FPR \
             BACKUP_AGE_RECIPIENT BACKUP_GPG_RECIPIENT BACKUP_KEEP_DAYS RCLONE_REMOTE
  cat <<'REMOTE'
log() { printf '\n--- %s\n' "$*"; }
H="$(getent passwd "$NEW_USER" | cut -d: -f6)"

log "apt update / upgrade"
apt-get update -y
apt-get -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold upgrade -y
apt-get install -y curl ca-certificates gnupg lsb-release git build-essential unzip jq htop \
  ufw fail2ban unattended-upgrades postgresql-common
apt-get install -y age || echo "!! package 'age' not available — encrypted backups need age (or use BACKUP_GPG_RECIPIENT)"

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

log "Node.js $NODE_MAJOR (NodeSource signed apt repo) + PM2 $PM2_VERSION"
if ! command -v node >/dev/null || [ "$(node -v | sed -E 's/^v([0-9]+).*/\1/')" != "$NODE_MAJOR" ]; then
  # no "curl | bash": fetch the repo signing key, check its fingerprint, and pin it with signed-by
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key -o /tmp/nodesource-repo.asc
  fpr="$(gpg --show-keys --with-colons /tmp/nodesource-repo.asc 2>/dev/null | awk -F: '/^fpr:/{print $10; exit}')"
  if [ "$fpr" != "$NODESOURCE_KEY_FPR" ]; then
    echo "NodeSource signing key fingerprint is '$fpr', expected '$NODESOURCE_KEY_FPR' — stopping"; exit 1
  fi
  gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg /tmp/nodesource-repo.asc
  chmod 644 /etc/apt/keyrings/nodesource.gpg; rm -f /tmp/nodesource-repo.asc
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  printf 'Package: nodejs\nPin: origin deb.nodesource.com\nPin-Priority: 600\n' > /etc/apt/preferences.d/nodesource
  apt-get update -y
  apt-get install -y nodejs
fi
node -v; npm -v
npm install -g "pm2@${PM2_VERSION}"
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

log "Docker + pgAdmin 4 $PGADMIN_IMAGE (127.0.0.1:5050, reachable only through an SSH tunnel)"
apt-get install -y docker.io
systemctl enable --now docker
# the deploy user is NOT added to the docker group (that would be root without a password)
gpasswd -d "$NEW_USER" docker >/dev/null 2>&1 || true
if ! docker ps -a --format '{{.Names}}' | grep -qx pgadmin; then
  # password via an env file (600, root only) — not on the command line (ps / shell history)
  install -d -m 700 /etc/pgadmin
  ( umask 077
    printf 'PGADMIN_DEFAULT_EMAIL=%s\nPGADMIN_DEFAULT_PASSWORD=%s\nPGADMIN_LISTEN_ADDRESS=127.0.0.1\nPGADMIN_LISTEN_PORT=5050\nPGADMIN_CONFIG_SERVER_MODE=True\n' \
      "$PGADMIN_EMAIL" "$PGADMIN_PASS" > /etc/pgadmin/pgadmin.env )
  docker run -d --name pgadmin --restart unless-stopped --network host \
    --env-file /etc/pgadmin/pgadmin.env \
    -v pgadmin-data:/var/lib/pgadmin \
    "$PGADMIN_IMAGE"
  rm -f /etc/pgadmin/pgadmin.env   # only used for the first start
else
  echo "pgadmin container already exists (its original password stays — the new one in the summary has no effect)"
  docker start pgadmin >/dev/null || true
fi

log "Nginx reverse proxy -> 127.0.0.1:$APP_PORT"
apt-get install -y nginx certbot python3-certbot-nginx
SERVER_NAMES="_"
[ -n "$DOMAIN" ] && SERVER_NAMES="$DOMAIN www.$DOMAIN"
# rate limit (http context): login / contact form / tracking / everything else
cat > "/etc/nginx/conf.d/${APP_NAME}-ratelimit.conf" <<EOF
limit_req_zone \$binary_remote_addr zone=${APP_NAME}_login:10m rate=10r/m;
limit_req_zone \$binary_remote_addr zone=${APP_NAME}_form:10m rate=6r/m;
limit_req_zone \$binary_remote_addr zone=${APP_NAME}_track:10m rate=60r/m;
limit_req_zone \$binary_remote_addr zone=${APP_NAME}_all:20m rate=20r/s;
limit_req_status 429;
EOF
# HSTS: certbot copies the server block into the 443 block, so this include goes along (browsers ignore it on plain http)
install -d /etc/nginx/snippets
cat > "/etc/nginx/snippets/${APP_NAME}-security.conf" <<'EOF'
add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
EOF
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
    include /etc/nginx/snippets/${APP_NAME}-security.conf;
    limit_req zone=${APP_NAME}_all burst=60 nodelay;

    gzip on;
    gzip_proxied any;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;

    location /_next/static/ {
        proxy_pass http://${APP_NAME}_next;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location = /api/admin/login {
        limit_req zone=${APP_NAME}_login burst=5 nodelay;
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

    location = /api/contact {
        limit_req zone=${APP_NAME}_form burst=3 nodelay;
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

    location = /api/track {
        limit_req zone=${APP_NAME}_track burst=30 nodelay;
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

log "Nightly PostgreSQL backup ($DB_NAME) — systemd timer ${APP_NAME}-db-backup.timer"
BK_CONF="/etc/${APP_NAME}-backup.conf"
if [ ! -f "$BK_CONF" ]; then
  ( umask 077
    { echo "# ${APP_NAME} nightly DB backup — read as data by /usr/local/sbin/${APP_NAME}-db-backup"
      echo "DB_NAME=$DB_NAME"
      echo "BACKUP_DIR=/var/backups/${APP_NAME}-db"
      echo "KEEP_DAYS=$BACKUP_KEEP_DAYS"
      echo "# age public key (age1...) or gpg recipient (key must be imported for root) — encrypts every backup"
      echo "BACKUP_AGE_RECIPIENT=$BACKUP_AGE_RECIPIENT"
      echo "BACKUP_GPG_RECIPIENT=$BACKUP_GPG_RECIPIENT"
      echo "# off-host copy with rclone (configure: sudo rclone config), e.g. b2:my-bucket/${APP_NAME}"
      echo "RCLONE_REMOTE=$RCLONE_REMOTE"
    } > "$BK_CONF" )
else
  echo "$BK_CONF already exists — kept as is"
fi
cat > "/usr/local/sbin/${APP_NAME}-db-backup" <<'BACKUP_SCRIPT'
#!/usr/bin/env bash
# Nightly PostgreSQL backup (installed by Install_server.sh). Usage: <this> /etc/<app>-backup.conf
#   pg_dump -Fc | age -r <recipient>   (or gpg --encrypt -r <recipient>; plain 600 file + warning if neither)
# Restore test:  age -d -i key.txt <file>.dump.age > /tmp/x.dump && pg_restore -l /tmp/x.dump
set -Eeuo pipefail
umask 077
CONF="${1:?usage: $0 <config file>}"
cfg() {  # value of KEY in the config (parsed as data, never sourced)
  local line v=""
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in "$1="*) v="${line#*=}" ;; esac
  done <"$CONF"
  printf '%s' "$v"
}
DB_NAME="$(cfg DB_NAME)"; BACKUP_DIR="$(cfg BACKUP_DIR)"; KEEP_DAYS="$(cfg KEEP_DAYS)"
AGE_R="$(cfg BACKUP_AGE_RECIPIENT)"; GPG_R="$(cfg BACKUP_GPG_RECIPIENT)"; RCLONE_REMOTE="$(cfg RCLONE_REMOTE)"
[[ "$DB_NAME" =~ ^[A-Za-z0-9_]+$ ]] || { echo "invalid DB_NAME in $CONF"; exit 1; }
[ -n "$BACKUP_DIR" ] || BACKUP_DIR="/var/backups/${DB_NAME}-db"
[[ "$KEEP_DAYS" =~ ^[0-9]+$ ]] || KEEP_DAYS=14
install -d -m 700 "$BACKUP_DIR"
cd /tmp
base="$BACKUP_DIR/$DB_NAME-$(date +%Y%m%d-%H%M%S).dump"
dump() { runuser -u postgres -- pg_dump -Fc "$DB_NAME"; }
if [ -n "$AGE_R" ]; then
  out="$base.age"; dump | age -r "$AGE_R" -o "$out.partial"
elif [ -n "$GPG_R" ]; then
  out="$base.gpg"; dump | gpg --batch --yes --trust-model always --encrypt -r "$GPG_R" -o "$out.partial"
else
  out="$base"
  msg="WARNING: database backup is NOT encrypted — set BACKUP_AGE_RECIPIENT or BACKUP_GPG_RECIPIENT in $CONF"
  echo "$msg" >&2; logger -p user.warning -t "${DB_NAME}-db-backup" "$msg" || true
  dump > "$out.partial"
  pg_restore -l "$out.partial" >/dev/null   # verify the dump is readable
fi
[ -s "$out.partial" ] || { echo "backup is empty"; rm -f "$out.partial"; exit 1; }
mv "$out.partial" "$out"; chmod 600 "$out"
echo "backup OK: $out ($(du -h "$out" | cut -f1))"
find "$BACKUP_DIR" -maxdepth 1 -type f -name "$DB_NAME-*.dump*" -mtime +"$KEEP_DAYS" -delete
if [ -n "$RCLONE_REMOTE" ]; then
  command -v rclone >/dev/null || { echo "RCLONE_REMOTE is set but rclone is not installed"; exit 1; }
  rclone copy "$out" "$RCLONE_REMOTE"
  echo "copied to $RCLONE_REMOTE"
fi
BACKUP_SCRIPT
chmod 700 "/usr/local/sbin/${APP_NAME}-db-backup"
cat > "/etc/systemd/system/${APP_NAME}-db-backup.service" <<UNIT
[Unit]
Description=Nightly PostgreSQL backup of ${DB_NAME}
After=postgresql.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/${APP_NAME}-db-backup ${BK_CONF}
Nice=10
IOSchedulingClass=idle
UNIT
cat > "/etc/systemd/system/${APP_NAME}-db-backup.timer" <<UNIT
[Unit]
Description=Nightly PostgreSQL backup of ${DB_NAME}

[Timer]
OnCalendar=*-*-* 02:30:00
RandomizedDelaySec=20m
Persistent=true

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now "${APP_NAME}-db-backup.timer"
if [ -z "$BACKUP_AGE_RECIPIENT$BACKUP_GPG_RECIPIENT" ]; then
  echo "!! WARNING: nightly backups are NOT encrypted — set BACKUP_AGE_RECIPIENT in $BK_CONF"
fi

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
echo "backup: $(systemctl list-timers "${APP_NAME}-db-backup.timer" --no-pager 2>/dev/null | sed -n 2p)"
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
  # used once by the first deploy's seed, then removed from the server .env by first_deploy.sh
  printf 'ADMIN_PASSWORD="%s"\n' "$ADMIN_PASSWORD"
  # encrypts secrets stored in the database (Microsoft client secret) — keep a copy outside the server backups
  printf 'SECRET_BOX_KEY="%s"\n' "$SECRET_BOX_KEY"
  # any other keys listed in .env.example (empty — fill them in before deploying)
  if [ -f "$PROJECT_DIR/.env.example" ]; then
    grep -E '^[[:space:]]*(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*=' "$PROJECT_DIR/.env.example" \
      | sed -E 's/^[[:space:]]*(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)=.*/\2/' | sort -u \
      | while read -r k; do
          case " NODE_ENV DATABASE_URL DIRECT_URL SITE_URL ADMIN_EMAIL ADMIN_PASSWORD SECRET_BOX_KEY " in *" $k "*) continue ;; esac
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
# on the server — keep the password out of the command line / shell history:
sudo -u postgres psql -d $DB_NAME                     # as superuser (peer auth, no password)
# or as $DB_USER with a ~/.pgpass file (chmod 600):  127.0.0.1:5432:$DB_NAME:$DB_USER:<password>
psql -h 127.0.0.1 -U $DB_USER -d $DB_NAME
\`\`\`

### Backups

- Nightly (02:30): \`/usr/local/sbin/${APP_NAME}-db-backup\` via \`${APP_NAME}-db-backup.timer\`,
  settings in \`/etc/${APP_NAME}-backup.conf\` (files in \`/var/backups/${APP_NAME}-db\`, kept $BACKUP_KEEP_DAYS days)
- Encryption: $( if [ -n "$BACKUP_AGE_RECIPIENT" ]; then echo "age → \`$BACKUP_AGE_RECIPIENT\`"; elif [ -n "$BACKUP_GPG_RECIPIENT" ]; then echo "gpg → \`$BACKUP_GPG_RECIPIENT\`"; else echo "**NONE — set BACKUP_AGE_RECIPIENT in the config**"; fi )
- Off-host copy: ${RCLONE_REMOTE:-none (set RCLONE_REMOTE + \`sudo apt install rclone && sudo rclone config\`)}
- Run now / check: \`sudo systemctl start ${APP_NAME}-db-backup.service && sudo journalctl -u ${APP_NAME}-db-backup -n 20\`
- Test a restore regularly: \`age -d -i key.txt <file>.dump.age > /tmp/x.dump && pg_restore -l /tmp/x.dump\`
- Deploy-time backups (\`$APP_DIR/backups/<id>\`) contain only database dumps + nginx config — **no .env**.

## 5. pgAdmin 4

pgAdmin (\`$PGADMIN_IMAGE\`) runs in Docker on \`127.0.0.1:5050\` (not exposed to the internet). Open an SSH tunnel:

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

First admin account (created by the seed on the first deploy — owner account only, no demo data):

| Item | Value |
|---|---|
| ADMIN_EMAIL | \`$ADMIN_EMAIL\` |
| ADMIN_PASSWORD | not stored here — see \`ADMIN_PASSWORD\` in \`env.production\` (same folder) |

After the first successful seed, first_deploy.sh removes ADMIN_PASSWORD from the server .env.
Log in, change the password in the admin, then delete the ADMIN_PASSWORD line from \`env.production\`.

### SECRET_BOX_KEY

\`env.production\` contains \`SECRET_BOX_KEY\` (encrypts the Microsoft client secret stored in the database).
**Keep a copy outside the server and outside the server backup set** (e.g. a password manager).
Losing it = re-enter the Microsoft client secret in the admin. Never store it next to the database backups.

## 7. Common commands

\`\`\`bash
pm2 status
pm2 logs
sudo nginx -t && sudo systemctl reload nginx
sudo tail -f /var/log/nginx/error.log
sudo systemctl status postgresql
sudo docker ps                         # pgAdmin (the deploy user is not in the docker group)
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
# the summary contains passwords — do not print it (stdout is also written to install.log)
echo "  Server  : $SERVER:$SSH_PORT  user $NEW_USER"
echo "  SSH     : $SSH_FULL"
echo "  Website : $SITE_URL"
echo "  Open $SUMMARY for passwords and how-tos (keep it private)."
[ -z "$BACKUP_AGE_RECIPIENT$BACKUP_GPG_RECIPIENT" ] && warn "Nightly DB backups are NOT encrypted — set BACKUP_AGE_RECIPIENT in /etc/${APP_NAME}-backup.conf on the server"
warn "Copy SECRET_BOX_KEY from $OUT_DIR/env.production to a password manager (outside the server backups)"
echo
ok "All values saved to: $SUMMARY"
ok "Production .env: $OUT_DIR/env.production"
ok "Next: bash $REL_SCRIPT/first_deploy.sh"
