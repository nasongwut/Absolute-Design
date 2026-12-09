# =============================================================================
#  install_dev.ps1 - install every tool needed to develop this project (Windows 10/11)
#
#  Run from the project root in PowerShell (it asks for Administrator rights):
#     powershell -ExecutionPolicy Bypass -File scripts\install_dev.ps1
#     ... -WithApps      also VS Code and pgAdmin 4
#     ... -WithWsl       also WSL + Ubuntu (needed to run the server/deploy .sh scripts)
#     ... -SkipDb        do not install/configure PostgreSQL
#     ... -SkipProject   tools only (no .env.dev / npm ci / migrate / seed)
#     ... -Yes           do not ask before installing
#  From Git Bash you can also run:  bash scripts/install_dev.sh
#
#  What it installs / does (via winget)
#    1) Git (includes Git Bash and OpenSSH)
#    2) Node.js (version from .nvmrc) via nvm-windows
#    3) PostgreSQL (Windows service on localhost:5432) + role/database from .env.dev
#    4) Project: create .env.dev if missing -> npm ci -> prisma migrate deploy -> seed
#  Every step is safe to re-run (already-installed tools are skipped).
# =============================================================================
[CmdletBinding()]
param(
  [switch]$WithApps,
  [switch]$WithWsl,
  [switch]$SkipDb,
  [switch]$SkipProject,
  [switch]$Yes
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$ScriptDir  = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectDir = (Resolve-Path (Join-Path $ScriptDir '..')).Path

# -----------------------------------------------------------------------------
# Project defaults
# -----------------------------------------------------------------------------
$NodeMajor = '24'                       # Next.js 16 needs Node >= 20.9; the server runs 24
$nvmrc = Join-Path $ProjectDir '.nvmrc'
if (Test-Path $nvmrc) { $v = ((Get-Content $nvmrc -Raw) -replace '[^0-9.]', '').Split('.')[0]; if ($v) { $NodeMajor = $v } }
$PgVersion = '18'                       # same major as the production server
$EnvFile = Join-Path $ProjectDir '.env.dev'
$DefDatabaseUrl   = 'postgresql://postgres:postgres@localhost:5432/absolute_dev'
$DefAdminEmail    = 'admin@example.com'
$DefAdminPassword = 'dev-admin-1234'

# -----------------------------------------------------------------------------
# helpers
# -----------------------------------------------------------------------------
function Step($m) { Write-Host "`n==> $m" -ForegroundColor Cyan }
function Ok($m)   { Write-Host "  [ok] $m" -ForegroundColor Green }
function Warn($m) { Write-Host "  [!] $m" -ForegroundColor Yellow }
function Die($m)  { Write-Host "  [x] $m" -ForegroundColor Red; exit 1 }
function Has($c)  { [bool](Get-Command $c -ErrorAction SilentlyContinue) }
function Confirm-Step($q) {
  if ($Yes) { return $true }
  $a = Read-Host "$q [Y/n]"
  return ($a -eq '' -or $a -match '^(y|yes)$')
}
# reload PATH and env vars changed by installers
function Update-Env {
  foreach ($scope in 'Machine', 'User') {
    foreach ($k in 'NVM_HOME', 'NVM_SYMLINK') {
      $val = [Environment]::GetEnvironmentVariable($k, $scope); if ($val) { Set-Item "env:$k" $val }
    }
  }
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function Add-UserPath($dir) {
  $p = [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not (($p -split ';') -contains $dir)) { [Environment]::SetEnvironmentVariable('Path', ($p.TrimEnd(';') + ';' + $dir), 'User') }
  if (-not (($env:Path -split ';') -contains $dir)) { $env:Path = "$dir;$env:Path" }
}
function Winget-Has($id) {
  winget list --id $id -e --accept-source-agreements *> $null
  return ($LASTEXITCODE -eq 0)
}
function Winget-Install($id, [string]$override = '') {
  if (Winget-Has $id) { Ok "$id already installed"; return }
  $wargs = @('install', '--id', $id, '-e', '--silent', '--accept-source-agreements', '--accept-package-agreements')
  if ($override) { $wargs += @('--override', $override) }
  & winget @wargs
  if ($LASTEXITCODE -ne 0 -and -not (Winget-Has $id)) { Die "winget could not install $id (exit $LASTEXITCODE)" }
  Update-Env
  Ok "$id installed"
}
function Node-Major { if (Has node) { return ((node -v) -replace '^v(\d+).*', '$1') } return '' }
# Env-Get KEY -> value from .env.dev (quotes removed)
function Env-Get($key) {
  if (-not (Test-Path $EnvFile)) { return '' }
  $line = Get-Content $EnvFile | Where-Object { $_ -match "^\s*$key\s*=" } | Select-Object -Last 1
  if (-not $line) { return '' }
  $val = ($line -replace "^\s*$key\s*=\s*", '').Trim()
  if ($val -match '^"(.*)"') { return $Matches[1] }
  if ($val -match "^'(.*)'") { return $Matches[1] }
  return (($val -split '\s+#')[0]).Trim()
}
# host part of a postgres URL ('' if none) / is it this machine?
function Url-Host($u) { if ($u -match '^[a-z]+://([^@/]*@)?(\[[^\]]*\]|[^:/?]+)') { return $Matches[2] } return '' }
function Url-IsLocal($u) { return (@('localhost', '127.0.0.1', '[::1]') -contains (Url-Host $u)) }
function Run($exe, [string[]]$argv) {
  & $exe @argv
  if ($LASTEXITCODE -ne 0) { Die "'$exe $($argv -join ' ')' failed (exit $LASTEXITCODE)" }
}

# -----------------------------------------------------------------------------
# Administrator rights (winget machine installs, nvm symlinks, PostgreSQL service)
# -----------------------------------------------------------------------------
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
  Write-Host 'Restarting as Administrator...' -ForegroundColor Yellow
  $fwd = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-NoExit', '-File', "`"$($MyInvocation.MyCommand.Path)`"")
  foreach ($s in 'WithApps', 'WithWsl', 'SkipDb', 'SkipProject', 'Yes') { if ((Get-Variable $s).Value) { $fwd += "-$s" } }
  Start-Process powershell -Verb RunAs -ArgumentList $fwd
  exit 0
}

Write-Host "Development setup for $(Split-Path -Leaf $ProjectDir)" -ForegroundColor White
$extra = @(); if ($WithApps) { $extra += 'VS Code, pgAdmin 4' }; if ($WithWsl) { $extra += 'WSL + Ubuntu' }
Write-Host "  Git, Node.js $NodeMajor, PostgreSQL $PgVersion $(if ($extra) { ', ' + ($extra -join ', ') })"
if (-not (Confirm-Step 'Continue?')) { exit 0 }

Step 'winget'
if (-not (Has winget)) { Die 'winget not found - install "App Installer" from the Microsoft Store, then run this again' }
Ok "winget $(winget --version)"

# =============================================================================
# 1) Git
# =============================================================================
Step '1) Git'
if (Has git) { Ok (git --version) } else { Winget-Install 'Git.Git'; Ok (git --version) }
# shell scripts must keep LF line endings on Windows (see .gitattributes)
git config --global core.autocrlf input | Out-Null

# =============================================================================
# 2) Node.js via nvm-windows
# =============================================================================
Step "2) Node.js $NodeMajor"
$cur = Node-Major
if ($cur -eq $NodeMajor) {
  Ok "node $(node -v)"
} else {
  if ($cur -and -not $env:NVM_HOME) {
    Warn "node v$cur is installed without nvm - uninstall it (Settings > Apps > Node.js) if nvm reports a conflict"
  }
  Winget-Install 'CoreyButler.NVMforWindows'
  Update-Env
  $nvm = if ($env:NVM_HOME) { Join-Path $env:NVM_HOME 'nvm.exe' } else { 'nvm' }
  Run $nvm @('install', $NodeMajor)
  Run $nvm @('use', $NodeMajor)
  Update-Env
  if ($env:NVM_SYMLINK) { Add-UserPath $env:NVM_SYMLINK }
  if ((Node-Major) -ne $NodeMajor) { Die "node $NodeMajor is not active - open a new terminal and run: nvm use $NodeMajor" }
  Ok "node $(node -v) via nvm-windows"
}
# Prisma 7 / Next.js 16 need Node 20.19+, 22.12+ or 24+
& node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>=24||(a===22&&b>=12)||(a===20&&b>=19)?0:1)'
if ($LASTEXITCODE -ne 0) { Die "node $(node -v) is too old - Prisma needs Node 20.19+, 22.12+ or 24+" }
Ok "npm $(npm.cmd -v)"

# =============================================================================
# 3) PostgreSQL + role/database from .env.dev
# =============================================================================
$LocalDb = $false
if (-not $SkipDb) {
  Step "3) PostgreSQL $PgVersion"
  $dbUrl = Env-Get 'DATABASE_URL'; if (-not $dbUrl) { $dbUrl = $DefDatabaseUrl }
  if (-not ($dbUrl -match '^postgres(ql)?://([^:@/]+)(:([^@/]*))?@([^:/?]+)(:(\d+))?/([^?]+)')) { Die "Cannot read DATABASE_URL in .env.dev: $dbUrl" }
  $DbUser = $Matches[2]; $DbPass = $Matches[4]; $DbHost = $Matches[5]
  $DbPort = if ($Matches[7]) { $Matches[7] } else { '5432' }; $DbName = $Matches[8]

  if ($DbHost -ne 'localhost' -and $DbHost -ne '127.0.0.1') {
    Warn ".env.dev points to $DbHost (not this machine) - skipping local PostgreSQL"
  } else {
    $LocalDb = $true
    $pgRunning = (Test-NetConnection -ComputerName 'localhost' -Port ([int]$DbPort) -WarningAction SilentlyContinue).TcpTestSucceeded
    if ($pgRunning) {
      Ok "a PostgreSQL server is already running on port $DbPort - using it"
      $SuperPass = $DbPass
    } else {
      # the 'postgres' superuser gets the password from .env.dev when that user is 'postgres'
      $SuperPass = if ($DbUser -eq 'postgres' -and $DbPass) { $DbPass } else { 'postgres' }
      Winget-Install "PostgreSQL.PostgreSQL.$PgVersion" "--mode unattended --unattendedmodeui none --superpassword `"$SuperPass`" --serverport $DbPort"
    }
    $pgBin = Get-ChildItem 'C:\Program Files\PostgreSQL' -Directory -ErrorAction SilentlyContinue |
      Sort-Object { [int]($_.Name -replace '\D', '0') } -Descending |
      ForEach-Object { Join-Path $_.FullName 'bin' } | Where-Object { Test-Path (Join-Path $_ 'psql.exe') } | Select-Object -First 1
    if ($pgBin) { Add-UserPath $pgBin }
    if (-not (Has psql)) { Die 'psql not found - check the PostgreSQL install in C:\Program Files\PostgreSQL' }
    for ($i = 0; $i -lt 30; $i++) { & pg_isready -h localhost -p $DbPort *> $null; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 1 }
    & pg_isready -h localhost -p $DbPort *> $null
    if ($LASTEXITCODE -ne 0) { Die "PostgreSQL is not answering on port $DbPort" }
    Ok (psql --version)

    Step "3) Database role '$DbUser' and database '$DbName'"
    function Admin-Psql($sql) {
      $env:PGPASSWORD = $SuperPass
      $out = & psql -X -h localhost -p $DbPort -U postgres -d postgres -v ON_ERROR_STOP=1 -tAc $sql 2>$null
      if ($LASTEXITCODE -ne 0) {
        $env:PGPASSWORD = $DbPass
        $out = & psql -X -h localhost -p $DbPort -U $DbUser -d postgres -v ON_ERROR_STOP=1 -tAc $sql
        if ($LASTEXITCODE -ne 0) { Remove-Item env:PGPASSWORD; Die "Cannot connect as an admin user - check the passwords (postgres / $DbUser)" }
      }
      Remove-Item env:PGPASSWORD
      return "$out".Trim()
    }
    $lit = { param($s) "'" + ($s -replace "'", "''") + "'" }
    $id  = { param($s) '"' + ($s -replace '"', '""') + '"' }
    if ((Admin-Psql "SELECT 1 FROM pg_roles WHERE rolname=$(& $lit $DbUser)") -eq '1') { Ok "role $DbUser exists" }
    else { Admin-Psql "CREATE ROLE $(& $id $DbUser) LOGIN SUPERUSER PASSWORD $(& $lit $DbPass)" | Out-Null; Ok "role $DbUser created (superuser - local development only)" }
    if ((Admin-Psql "SELECT 1 FROM pg_database WHERE datname=$(& $lit $DbName)") -eq '1') { Ok "database $DbName exists" }
    else { Admin-Psql "CREATE DATABASE $(& $id $DbName) OWNER $(& $id $DbUser)" | Out-Null; Ok "database $DbName created" }
    $env:PGPASSWORD = $DbPass
    & psql -X -h localhost -p $DbPort -U $DbUser -d $DbName -tAc 'SELECT 1' *> $null
    if ($LASTEXITCODE -ne 0) { Warn "Cannot log in as $DbUser with the password in .env.dev - fix DATABASE_URL or the role's password" }
    Remove-Item env:PGPASSWORD
  }
}

# =============================================================================
# 4) Optional apps / WSL
# =============================================================================
if ($WithApps) {
  Step '4) Apps'
  Winget-Install 'Microsoft.VisualStudioCode'
  Winget-Install 'PostgreSQL.pgAdmin'
}
if ($WithWsl) {
  Step '4) WSL + Ubuntu (for Install_server.sh / deploy.sh)'
  & wsl.exe --status *> $null
  if ($LASTEXITCODE -eq 0 -and ((wsl.exe -l -q) -join '' -replace "`0", '') -match 'Ubuntu') { Ok 'WSL with Ubuntu already installed' }
  else { & wsl.exe --install -d Ubuntu; Warn 'Restart Windows if asked, then open "Ubuntu" once to create your Linux user' }
}

# =============================================================================
# 5) Project setup
# =============================================================================
if (-not $SkipProject) {
  Set-Location $ProjectDir
  Step '5) .env.dev'
  # SECRET_BOX_KEY: 32 random bytes (base64) - encrypts secrets stored in the database (see .env.example)
  $boxBytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($boxBytes)
  $boxKey = [Convert]::ToBase64String($boxBytes)
  if (Test-Path $EnvFile) {
    Ok '.env.dev exists (not changed)'
    if (-not (Select-String -Path $EnvFile -Pattern '^(export\s+)?SECRET_BOX_KEY=' -Quiet)) {
      Add-Content -Path $EnvFile -Encoding ascii -Value @('', '# encrypts secrets stored in the database (openssl rand -base64 32)', "SECRET_BOX_KEY=`"$boxKey`"")
      Ok 'Added SECRET_BOX_KEY to .env.dev'
    }
  } else {
    @(
      '# Local development - used by npm run dev / db:migrate / db:seed / db:studio'
      '# all variables: see .env.example'
      "DATABASE_URL=`"$DefDatabaseUrl`""
      "ADMIN_EMAIL=`"$DefAdminEmail`""
      "ADMIN_PASSWORD=`"$DefAdminPassword`""
      'SITE_URL="http://localhost:3000"'
      '# encrypts secrets stored in the database (openssl rand -base64 32)'
      "SECRET_BOX_KEY=`"$boxKey`""
    ) | Set-Content -Path $EnvFile -Encoding ascii
    Ok '.env.dev created'
  }

  # install scripts of dependencies are not run blindly: npm ci --ignore-scripts, then only the
  # allow-listed packages (package.json "allowScripts") are rebuilt, then prisma generate
  Step '5) npm ci --ignore-scripts + rebuild allow-listed packages + prisma generate'
  if (Test-Path 'package-lock.json') { Run 'npm.cmd' @('ci', '--ignore-scripts', '--no-audit', '--no-fund') } else { Run 'npm.cmd' @('install', '--ignore-scripts', '--no-audit', '--no-fund') }
  Run 'npm.cmd' @('rebuild', '@prisma/engines', 'prisma', 'esbuild', 'puppeteer')
  Run 'npx.cmd' @('--no-install', 'prisma', 'generate')

  # Migrate + seed only a database on THIS machine. A remote one (Neon, a shared
  # dev server, production...) is never changed by this script.
  $devUrl = Env-Get 'DATABASE_URL'; $devDirect = Env-Get 'DIRECT_URL'
  if ($LocalDb -and (Url-IsLocal $devUrl) -and (-not $devDirect -or (Url-IsLocal $devDirect))) {
    Step '5) Database migrations + seed'
    Run 'npx.cmd' @('dotenv', 'run', '-q', '-f', '.env.dev', '--', 'prisma', 'migrate', 'deploy')
    Run 'npm.cmd' @('run', 'db:seed')
    Ok 'Database ready'
  } elseif (-not $SkipDb -and $devUrl) {
    $h = if ($devDirect) { Url-Host $devDirect } else { Url-Host $devUrl }
    Warn ".env.dev uses a remote database ($h) - skipped migrate + seed."
    Warn '  Remote database is your dev DB?  run: npm run db:migrate; npm run db:seed'
    Warn "  Want a local database instead?   set DATABASE_URL=`"$DefDatabaseUrl`" in .env.dev (remove DIRECT_URL), then run this script again"
  }
}

# =============================================================================
Step 'Done'
Write-Host "  git  : $(git --version)"
Write-Host "  node : $(node -v)   npm $(npm.cmd -v)"
if (Has psql) { Write-Host "  psql : $(psql --version)" }
Write-Host ''
Write-Host '  Open a new terminal (so PATH changes apply), then:'
Write-Host "    cd `"$ProjectDir`""
Write-Host '    npm run dev            # http://localhost:3000'
Write-Host '    npm run db:studio      # browse the database'
if (-not $SkipProject) { Write-Host "  Admin login: http://localhost:3000/admin-login  ($(Env-Get 'ADMIN_EMAIL') / see ADMIN_PASSWORD in .env.dev)" }
Write-Host '  Server setup / deploy scripts (*.sh) need bash with SSH multiplexing: run them in WSL (-WithWsl) or on macOS.'
