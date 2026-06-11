# Sentinel-X AI — Windows PowerShell Startup Script
param(
    [switch]$InstallDeps,
    [switch]$BackendOnly,
    [switch]$FrontendOnly
)

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "  ███████╗███████╗███╗   ██╗████████╗██╗███╗   ██╗███████╗██╗      ██╗  ██╗" -ForegroundColor Cyan
Write-Host "  ██╔════╝██╔════╝████╗  ██║╚══██╔══╝██║████╗  ██║██╔════╝██║      ╚██╗██╔╝" -ForegroundColor Cyan
Write-Host "  ███████╗█████╗  ██╔██╗ ██║   ██║   ██║██╔██╗ ██║█████╗  ██║       ╚███╔╝ " -ForegroundColor Cyan
Write-Host "  ╚════██║██╔══╝  ██║╚██╗██║   ██║   ██║██║╚██╗██║██╔══╝  ██║       ██╔██╗ " -ForegroundColor Cyan
Write-Host "  ███████║███████╗██║ ╚████║   ██║   ██║██║ ╚████║███████╗███████╗ ██╔╝ ██╗" -ForegroundColor Cyan
Write-Host "  ╚══════╝╚══════╝╚═╝  ╚═══╝   ╚═╝   ╚═╝╚═╝  ╚═══╝╚══════╝╚══════╝╚═╝  ╚═╝" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Autonomous AI QA Platform — Starting..." -ForegroundColor DarkCyan
Write-Host ""

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"

# Check prerequisites
function Check-Command($name) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
        Write-Host "  [ERROR] '$name' not found. Please install it and retry." -ForegroundColor Red
        exit 1
    }
}

Write-Host "  [CHECK] Verifying prerequisites..." -ForegroundColor Yellow
Check-Command "node"
Check-Command "npm"
$nodeVersion = node --version
Write-Host "  [OK] Node.js $nodeVersion" -ForegroundColor Green

# Verify .env
$envFile = Join-Path $backend ".env"
if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $backend ".env.example") $envFile
    Write-Host "  [WARN] Created .env from .env.example — set ANTHROPIC_API_KEY before full AI features work" -ForegroundColor Yellow
}

# Install dependencies
if ($InstallDeps) {
    Write-Host ""
    Write-Host "  [INSTALL] Installing backend dependencies..." -ForegroundColor Cyan
    Set-Location $backend
    npm install

    Write-Host "  [INSTALL] Installing frontend dependencies..." -ForegroundColor Cyan
    Set-Location $frontend
    npm install
    Set-Location $root
}

Write-Host ""
Write-Host "  [START] Launching services..." -ForegroundColor Cyan
Write-Host ""

if (-not $FrontendOnly) {
    Write-Host "  -> Backend  : http://localhost:3001" -ForegroundColor White
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$backend'; Write-Host 'SENTINEL-X BACKEND' -ForegroundColor Cyan; npm run dev" -WindowStyle Normal
    Start-Sleep -Seconds 2
}

if (-not $BackendOnly) {
    Write-Host "  -> Frontend : http://localhost:5173" -ForegroundColor White
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$frontend'; Write-Host 'SENTINEL-X FRONTEND' -ForegroundColor Cyan; npm run dev" -WindowStyle Normal
    Start-Sleep -Seconds 2
}

Write-Host ""
Write-Host "  [READY] Sentinel-X AI is starting up!" -ForegroundColor Green
Write-Host "  Open: http://localhost:5173" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Press Ctrl+C in each terminal window to stop." -ForegroundColor DarkGray
Write-Host ""
