param(
    [switch]$Public
)

$ErrorActionPreference = "Stop"

$root = $PSScriptRoot
$backend = Join-Path $root "backend"
$ngrokDomain = $env:FARMAGESTION_NGROK_DOMAIN

if (-not (Test-Path $backend)) {
    Write-Host "No existe el backend: $backend" -ForegroundColor Red
    Read-Host "ENTER para salir"
    exit 1
}

Write-Host ""
Write-Host "FarmaGestión" -ForegroundColor Green
Write-Host "Backend:       http://localhost:3000"
Write-Host "Health local:  http://localhost:3000/api/health"

if ($Public) {
    if (-not $ngrokDomain) {
        Write-Host "Define FARMAGESTION_NGROK_DOMAIN antes de usar -Public." -ForegroundColor Red
        exit 1
    }

    if (-not (Get-Command ngrok -ErrorAction SilentlyContinue)) {
        Write-Host "ngrok no está instalado o no está en PATH." -ForegroundColor Red
        Write-Host "Instálalo y autentícalo antes de usar -Public." -ForegroundColor Yellow
        Read-Host "ENTER para salir"
        exit 1
    }

    Write-Host "API pública:   https://$ngrokDomain/api" -ForegroundColor Yellow
    Write-Host "Health público:https://$ngrokDomain/api/health" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "ADVERTENCIA: -Public expone la API a Internet mediante ngrok." -ForegroundColor Yellow
    Write-Host "No lo uses con datos reales ni sin revisar autenticación, CORS y registros." -ForegroundColor Yellow
}
else {
    Write-Host "Modo:          local (la API no se expone a Internet)" -ForegroundColor Cyan
}

Write-Host ""

$backendCommand = "Set-Location '$backend'; npm run dev"

Start-Process powershell.exe -ArgumentList @(
    "-NoExit",
    "-ExecutionPolicy", "Bypass",
    "-Command", $backendCommand
)

if ($Public) {
    Start-Sleep -Seconds 3

    $ngrokCommand = "ngrok http --domain=$ngrokDomain 3000"

    Start-Process powershell.exe -ArgumentList @(
        "-NoExit",
        "-ExecutionPolicy", "Bypass",
        "-Command", $ngrokCommand
    )

    Write-Host "Backend y ngrok iniciados en ventanas separadas." -ForegroundColor Green
}
else {
    Write-Host "Backend iniciado en una ventana separada." -ForegroundColor Green
    Write-Host "Para exponerlo con ngrok: .\start-farmagestion.ps1 -Public" -ForegroundColor Cyan
}
