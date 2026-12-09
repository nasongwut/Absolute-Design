#!/usr/bin/env bash
# =============================================================================
#  install_dev.sh — install every tool needed to develop this project
#
#  macOS (Apple Silicon / Intel):
#     bash scripts/install_dev.sh                 tools + local database + project setup
#     bash scripts/install_dev.sh --with-apps     also VS Code and pgAdmin 4
#     bash scripts/install_dev.sh --skip-db       do not install/configure PostgreSQL
#     bash scripts/install_dev.sh --skip-project  tools only (no .env.dev / npm ci / migrate / seed)
#     bash scripts/install_dev.sh -y              do not ask before installing
#
#  Windows: run from Git Bash (this script hands over to install_dev.ps1),
#  or from PowerShell directly:
#     powershell -ExecutionPolicy Bypass -File scripts\install_dev.ps1
#
#  What it installs / does
#    1) Xcode Command Line Tools, Homebrew
#    2) Git, Node.js (version from .nvmrc, via nvm if present, else Homebrew)
#    3) PostgreSQL (Homebrew service on localhost:5432) + role/database from .env.dev
#    4) Project: create .env.dev if missing → npm ci → prisma migrate deploy → seed
#  Every step is safe to re-run (already-installed tools are skipped).
# =============================================================================
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

# -----------------------------------------------------------------------------
# Project defaults
# -----------------------------------------------------------------------------
NODE_MAJOR="$(tr -dc '0-9' <"$PROJECT_DIR/.nvmrc" 2>/dev/null | head -c 3 || true)"
NODE_MAJOR="${NODE_MAJOR:-24}"          # Next.js 16 needs Node >= 20.9; the server runs 24
PG_VERSION="${PG_VERSION:-18}"          # same major as the production server
ENV_FILE="$PROJECT_DIR/.env.dev"        # used by npm run dev / db:* scripts
DEF_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/absolute_dev"
DEF_ADMIN_EMAIL="admin@example.com"
DEF_ADMIN_PASSWORD="dev-admin-1234"

WITH_APPS=0; SKIP_DB=0; SKIP_PROJECT=0; YES=0
for a in "$@"; do
  case "$a" in
    --with-apps) WITH_APPS=1 ;;
    --skip-db) SKIP_DB=1 ;;
    --skip-project) SKIP_PROJECT=1 ;;
    -y|--yes) YES=1 ;;
    -h|--help) sed -n '2,24p' "$0"; exit 0 ;;
    *) echo "Unknown option: $a  (see --help)"; exit 1 ;;
  esac
done

# -----------------------------------------------------------------------------
# Windows (Git Bash / MSYS / Cygwin) → hand over to the PowerShell script
# -----------------------------------------------------------------------------
case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    PS_ARGS=()
    [ "$WITH_APPS" = 1 ] && PS_ARGS+=(-WithApps)
    [ "$SKIP_DB" = 1 ] && PS_ARGS+=(-SkipDb)
    [ "$SKIP_PROJECT" = 1 ] && PS_ARGS+=(-SkipProject)
    [ "$YES" = 1 ] && PS_ARGS+=(-Yes)
    exec powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$SCRIPT_DIR/install_dev.ps1")" "${PS_ARGS[@]}"
    ;;
  Darwin) ;;
  *) echo "This script supports macOS and Windows. On Linux/WSL install Node.js $NODE_MAJOR, PostgreSQL $PG_VERSION and Git with your package manager."; exit 1 ;;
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
trap 'die "Stopped at line $LINENO (command: $BASH_COMMAND)"' ERR
has() { command -v "$1" >/dev/null 2>&1; }
confirm() {
  [ "$YES" = 1 ] && return 0
  local a=""; read -r -p "$1 [Y/n]: " a || true
  case "${a:-y}" in y|Y|yes) return 0 ;; *) return 1 ;; esac
}
# add a line to ~/.zprofile once (login shells pick it up)
persist() {
  local line="$1" f="$HOME/.zprofile"
  touch "$f"; grep -qxF "$line" "$f" || printf '%s\n' "$line" >>"$f"
}
node_major() { node -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/'; }
# Prisma 7 / Next.js 16 need Node 20.19+, 22.12+ or 24+
node_supported() {
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>=24||(a===22&&b>=12)||(a===20&&b>=19)?0:1)' 2>/dev/null
}

# env_get KEY → value from .env.dev (quotes removed)
env_get() {
  local line; line="$(grep -E "^[[:space:]]*$1[[:space:]]*=" "$ENV_FILE" 2>/dev/null | tail -1 || true)"
  line="${line#*=}"; line="${line%%[[:space:]]#*}"; line="$(printf '%s' "$line" | sed -E 's/^[[:space:]]+|[[:space:]]+$//g')"
  line="${line%\"}"; line="${line#\"}"; line="${line%\'}"; line="${line#\'}"
  printf '%s' "$line"
}

# url_host URL → host part of a postgres URL ("" if none)
url_host() { printf '%s' "$1" | sed -nE 's#^[a-z]+://([^@/]*@)?(\[[^]]*\]|[^:/?]+).*#\2#p'; }
url_is_local() { case "$(url_host "$1")" in localhost|127.0.0.1|"[::1]") return 0 ;; *) return 1 ;; esac; }

echo "${C_B}Development setup for $(basename "$PROJECT_DIR")${C_0}"
echo "  Node.js $NODE_MAJOR, PostgreSQL $PG_VERSION, Git$( [ "$WITH_APPS" = 1 ] && echo ', VS Code, pgAdmin 4')"
confirm "Continue?" || exit 0

# =============================================================================
# 1) Xcode Command Line Tools + Homebrew
# =============================================================================
step "1) Xcode Command Line Tools"
if xcode-select -p >/dev/null 2>&1; then
  ok "already installed"
else
  xcode-select --install 2>/dev/null || true
  die "A window opened to install the Command Line Tools — finish it, then run this script again"
fi

step "1) Homebrew"
for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)" && break; done
if has brew; then
  ok "brew $(brew --version | head -1 | awk '{print $2}')"
else
  NONINTERACTIVE=1 /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)" && break; done
  has brew || die "Homebrew install failed"
  # shellcheck disable=SC2016
  persist "eval \"\$($(command -v brew) shellenv)\""
  ok "Homebrew installed"
fi
brew_has() { brew list --formula "$1" >/dev/null 2>&1; }
brew_install() { brew_has "$1" && ok "$1 already installed" || brew install "$1"; }

# =============================================================================
# 2) Git + Node.js
# =============================================================================
step "2) Git"
if has git; then ok "$(git --version)"; else brew_install git; hash -r; ok "$(git --version)"; fi

step "2) Node.js $NODE_MAJOR"
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  # shellcheck disable=SC1091
  set +u; . "$NVM_DIR/nvm.sh"; set -u
  if [ "$(node_major)" != "$NODE_MAJOR" ]; then
    set +u; nvm install "$NODE_MAJOR"; nvm alias default "$NODE_MAJOR" >/dev/null; nvm use "$NODE_MAJOR" >/dev/null; set -u
  fi
  ok "node $(node -v) via nvm (default alias → $NODE_MAJOR)"
elif [ "$(node_major)" = "$NODE_MAJOR" ]; then
  ok "node $(node -v)"
else
  if has node; then warn "node $(node -v) found — installing node@$NODE_MAJOR from Homebrew and putting it first in PATH"; fi
  brew_install "node@$NODE_MAJOR"
  NODE_BIN="$(brew --prefix "node@$NODE_MAJOR")/bin"
  export PATH="$NODE_BIN:$PATH"; persist "export PATH=\"$NODE_BIN:\$PATH\""
  hash -r
  ok "node $(node -v)"
fi
node_supported || die "node $(node -v) is too old — Prisma needs Node 20.19+, 22.12+ or 24+"
ok "npm $(npm -v)"

# =============================================================================
# 3) PostgreSQL + role/database from .env.dev
# =============================================================================
if [ "$SKIP_DB" = 0 ]; then
  step "3) PostgreSQL $PG_VERSION"
  DATABASE_URL="$(env_get DATABASE_URL)"; DATABASE_URL="${DATABASE_URL:-$DEF_DATABASE_URL}"
  # postgresql://user:pass@host:port/db?params
  re='^postgres(ql)?://([^:@/]+)(:([^@/]*))?@([^:/?]+)(:([0-9]+))?/([^?]+)'
  if [[ "$DATABASE_URL" =~ $re ]]; then
    DB_USER="${BASH_REMATCH[2]}"; DB_PASS="${BASH_REMATCH[4]}"; DB_HOST="${BASH_REMATCH[5]}"
    DB_PORT="${BASH_REMATCH[7]:-5432}"; DB_NAME="${BASH_REMATCH[8]}"
  else
    die "Cannot read DATABASE_URL in .env.dev: $DATABASE_URL"
  fi

  if [ "$DB_HOST" != localhost ] && [ "$DB_HOST" != 127.0.0.1 ]; then
    warn ".env.dev points to $DB_HOST (not this machine) — skipping local PostgreSQL"
    LOCAL_DB=0
  else
    LOCAL_DB=1
    PG_BIN=""
    if pg_isready -h localhost -p "$DB_PORT" >/dev/null 2>&1 \
       || { has nc && nc -z localhost "$DB_PORT" 2>/dev/null; }; then
      ok "a PostgreSQL server is already running on port $DB_PORT — using it"
      brew_has "postgresql@$PG_VERSION" && PG_BIN="$(brew --prefix "postgresql@$PG_VERSION")/bin"
    else
      brew_install "postgresql@$PG_VERSION"
      PG_BIN="$(brew --prefix "postgresql@$PG_VERSION")/bin"
      brew services start "postgresql@$PG_VERSION"
    fi
    if [ -n "$PG_BIN" ]; then export PATH="$PG_BIN:$PATH"; persist "export PATH=\"$PG_BIN:\$PATH\""; fi
    has psql || brew_install libpq
    if ! has psql; then
      LIBPQ_BIN="$(brew --prefix libpq)/bin"
      export PATH="$LIBPQ_BIN:$PATH"; persist "export PATH=\"$LIBPQ_BIN:\$PATH\""
    fi
    for _ in $(seq 1 30); do pg_isready -h localhost -p "$DB_PORT" >/dev/null 2>&1 && break; sleep 1; done
    pg_isready -h localhost -p "$DB_PORT" >/dev/null 2>&1 || die "PostgreSQL is not answering on port $DB_PORT"
    ok "$(psql --version)"

    # Connect as an admin: the Homebrew superuser (your macOS user) or the .env.dev user
    admin_psql() {
      psql -X -h localhost -p "$DB_PORT" -d postgres -v ON_ERROR_STOP=1 -tA "$@" 2>/dev/null \
        || PGPASSWORD="$DB_PASS" psql -X -h localhost -p "$DB_PORT" -U "$DB_USER" -d postgres -v ON_ERROR_STOP=1 -tA "$@"
    }
    sql_lit() { printf "'%s'" "$(printf '%s' "$1" | sed "s/'/''/g")"; }
    sql_id()  { printf '"%s"' "$(printf '%s' "$1" | sed 's/"/""/g')"; }

    step "3) Database role '$DB_USER' and database '$DB_NAME'"
    if [ "$(admin_psql -c "SELECT 1 FROM pg_roles WHERE rolname=$(sql_lit "$DB_USER")" || true)" = 1 ]; then
      ok "role $DB_USER exists"
    else
      admin_psql -c "CREATE ROLE $(sql_id "$DB_USER") LOGIN SUPERUSER PASSWORD $(sql_lit "$DB_PASS")" >/dev/null
      ok "role $DB_USER created (superuser — local development only)"
    fi
    if [ "$(admin_psql -c "SELECT 1 FROM pg_database WHERE datname=$(sql_lit "$DB_NAME")" || true)" = 1 ]; then
      ok "database $DB_NAME exists"
    else
      admin_psql -c "CREATE DATABASE $(sql_id "$DB_NAME") OWNER $(sql_id "$DB_USER")" >/dev/null
      ok "database $DB_NAME created"
    fi
    PGPASSWORD="$DB_PASS" psql -X -h localhost -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -tAc 'SELECT 1' >/dev/null 2>&1 \
      || warn "Cannot log in as $DB_USER with the password in .env.dev — fix DATABASE_URL or the role's password"
  fi
else
  LOCAL_DB=0
fi

# =============================================================================
# 4) Optional apps
# =============================================================================
if [ "$WITH_APPS" = 1 ]; then
  step "4) Apps"
  for cask in visual-studio-code pgadmin4; do
    if brew list --cask "$cask" >/dev/null 2>&1; then ok "$cask already installed"
    else brew install --cask "$cask" || warn "Could not install $cask (it may already be installed outside Homebrew)"; fi
  done
fi

# =============================================================================
# 5) Project setup
# =============================================================================
if [ "$SKIP_PROJECT" = 0 ]; then
  cd "$PROJECT_DIR"
  step "5) .env.dev"
  # SECRET_BOX_KEY: 32 random bytes (base64) — encrypts secrets stored in the database (see .env.example)
  gen_box_key() { openssl rand -base64 32 2>/dev/null || node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("base64"))'; }
  if [ -f "$ENV_FILE" ]; then
    ok ".env.dev exists (not changed)"
    if ! grep -qE '^(export[[:space:]]+)?SECRET_BOX_KEY=' "$ENV_FILE"; then
      printf '\n# encrypts secrets stored in the database (openssl rand -base64 32)\nSECRET_BOX_KEY="%s"\n' "$(gen_box_key)" >>"$ENV_FILE"
      ok "Added SECRET_BOX_KEY to .env.dev"
    fi
  else
    umask 077
    cat >"$ENV_FILE" <<EOF
# Local development — used by npm run dev / db:migrate / db:seed / db:studio
# all variables: see .env.example
DATABASE_URL="$DEF_DATABASE_URL"
ADMIN_EMAIL="$DEF_ADMIN_EMAIL"
ADMIN_PASSWORD="$DEF_ADMIN_PASSWORD"
SITE_URL="http://localhost:3000"
# encrypts secrets stored in the database (openssl rand -base64 32)
SECRET_BOX_KEY="$(gen_box_key)"
EOF
    umask 022
    ok ".env.dev created"
  fi

  # install scripts of dependencies are not run blindly: npm ci --ignore-scripts, then only the
  # allow-listed packages (package.json "allowScripts") are rebuilt, then prisma generate
  step "5) npm ci --ignore-scripts + rebuild allow-listed packages + prisma generate"
  if [ -f package-lock.json ]; then npm ci --ignore-scripts --no-audit --no-fund; else npm install --ignore-scripts --no-audit --no-fund; fi
  npm rebuild @prisma/engines prisma esbuild puppeteer fsevents
  npx --no-install prisma generate

  # Migrate + seed only a database on THIS machine. A remote one (Neon, a shared
  # dev server, production...) is never changed by this script.
  DEV_URL="$(env_get DATABASE_URL)"; DEV_DIRECT="$(env_get DIRECT_URL)"
  if [ "$LOCAL_DB" = 1 ] && url_is_local "$DEV_URL" && { [ -z "$DEV_DIRECT" ] || url_is_local "$DEV_DIRECT"; }; then
    step "5) Database migrations + seed"
    npx dotenv run -q -f .env.dev -- prisma migrate deploy
    npm run db:seed
    ok "Database ready"
  elif [ "$SKIP_DB" = 0 ] && [ -n "$DEV_URL" ]; then
    warn ".env.dev uses a remote database ($(url_host "${DEV_DIRECT:-$DEV_URL}")) — skipped migrate + seed."
    warn "  Remote database is your dev DB?  run: npm run db:migrate && npm run db:seed"
    warn "  Want a local database instead?   set DATABASE_URL=\"$DEF_DATABASE_URL\" in .env.dev (remove DIRECT_URL), then run this script again"
  fi
fi

# =============================================================================
step "Done 🎉"
echo "  git     : $(git --version | awk '{print $3}')"
echo "  node    : $(node -v)   npm $(npm -v)"
has psql && echo "  psql    : $(psql --version | awk '{print $3}')"
echo
echo "  Open a new terminal (so PATH changes apply), then:"
echo "    cd \"$PROJECT_DIR\""
echo "    npm run dev            # http://localhost:3000"
echo "    npm run db:studio      # browse the database"
if [ "$SKIP_PROJECT" = 0 ]; then
  echo "  Admin login: http://localhost:3000/admin-login  ($(env_get ADMIN_EMAIL) / see ADMIN_PASSWORD in .env.dev)"
fi
