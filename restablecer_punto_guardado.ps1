$ErrorActionPreference = "Stop"

$root = $PSScriptRoot
$backupFile = Join-Path $root "backup_punto_restablecer.sql"
$container = if ($env:FARMAGESTION_DB_CONTAINER) { $env:FARMAGESTION_DB_CONTAINER } else { "farmacia_postgres" }
$dbUser = if ($env:FARMAGESTION_DB_USER) { $env:FARMAGESTION_DB_USER } else { "farmacia_user" }
$dbName = if ($env:FARMAGESTION_DB_NAME) { $env:FARMAGESTION_DB_NAME } else { "farmacia_db" }

if (-not (Test-Path $backupFile)) {
    Write-Host "[ERROR] No se encontró el archivo de respaldo: $backupFile" -ForegroundColor Red
    exit 1
}

$running = docker inspect --format '{{.State.Running}}' $container 2>$null

if ($LASTEXITCODE -ne 0 -or $running.Trim() -ne "true") {
    Write-Host "[ERROR] El contenedor '$container' no existe o no está en ejecución." -ForegroundColor Red
    Write-Host "Define FARMAGESTION_DB_CONTAINER, FARMAGESTION_DB_USER y FARMAGESTION_DB_NAME si usas otro entorno." -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Warning "Esta operación sobrescribe la base '$dbName' del contenedor '$container' con '$backupFile'."
Write-Warning "No la ejecutes sobre la base compartida ni sobre datos reales sin un respaldo verificado."
$answer = Read-Host "Escribe RESTABLECER para continuar"

if ($answer -ne "RESTABLECER") {
    Write-Host "Operación cancelada." -ForegroundColor Yellow
    exit 0
}

Write-Host ""
Write-Host "Restableciendo base de datos al punto guardado..." -ForegroundColor Cyan
Get-Content $backupFile -Raw | docker exec -i $container psql -U $dbUser -d $dbName

if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "[ERROR] La restauración terminó con errores. Revisa la salida anterior." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "[OK] Base de datos restablecida correctamente al punto guardado." -ForegroundColor Green
