param(
  [string]$DataDir = "C:\ProBillData",
  [int]$ApiPort = 4001,
  [int]$WebPort = 3000,
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
$BackupDir = Join-Path $DataDir "backups"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$SecretFile = Join-Path $DataDir "jwt.secret"
if (-not (Test-Path $SecretFile)) {
  $bytes = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $secret = [System.BitConverter]::ToString($bytes).Replace("-", "").ToLowerInvariant()
  Set-Content -Path $SecretFile -Value $secret -NoNewline
}
$JwtSecret = (Get-Content -Path $SecretFile -Raw).Trim()

$DbPath = Join-Path $DataDir "restaurant-billing.db"
$env:NODE_ENV = "production"
$env:PORT = "$ApiPort"
$env:DB_PATH = $DbPath
$env:BACKUP_DIR = $BackupDir
$env:JWT_SECRET = $JwtSecret
$env:CORS_ORIGIN = "*"

if (-not $SkipBuild) {
  Write-Host "[ProBill] Building @amazon-model/shared, api, and web..." -ForegroundColor Cyan
  npm run build:shared
  npm run build:api
  npm run build:web
}

$lanIp = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object {
  $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown"
} | Select-Object -First 1 -ExpandProperty IPAddress)
if (-not $lanIp) { $lanIp = "localhost" }

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host " BistroPOS Local Windows Server Starting (Zero Data Loss)   " -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host " Database : $DbPath"
Write-Host " Backups  : $BackupDir"
Write-Host " API URL  : http://${lanIp}:${ApiPort}"
Write-Host " Web URL  : http://${lanIp}:${WebPort}"
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""

$apiProc = Start-Process -FilePath "node" -ArgumentList "apps/api/dist/index.js" -NoNewWindow -PassThru
$env:PORT = "$WebPort"
try {
  npx --workspace=@amazon-model/web next start -H 0.0.0.0 -p $WebPort
} finally {
  if ($apiProc -and -not $apiProc.HasExited) {
    Stop-Process -Id $apiProc.Id -Force
  }
}
