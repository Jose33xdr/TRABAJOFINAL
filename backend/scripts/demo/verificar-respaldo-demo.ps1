param(
    [string]$Container = "farmagestion_demo_postgres",
    [string]$DbUser = "demo_user",
    [string]$DbName = "farmagestion_demo",
    [string]$CheckDb = "farmagestion_demo_restore_check"
)

$ErrorActionPreference = "Continue"

# Barrera de seguridad: este ensayo crea y elimina una base temporal. Solo se
# permite sobre nombres que identifiquen un entorno DEMO.
if ($Container -notmatch "demo" -or $DbName -notmatch "demo" -or $CheckDb -notmatch "demo") {
    Write-Host "[ERROR] Este ensayo solo opera sobre contenedor y bases DEMO." -ForegroundColor Red
    exit 1
}

$running = docker inspect --format '{{.State.Running}}' $Container 2>$null

if ($LASTEXITCODE -ne 0 -or $running.Trim() -ne "true") {
    Write-Host "[ERROR] El contenedor '$Container' no existe o no está en ejecución." -ForegroundColor Red
    exit 1
}

$dumpFile = Join-Path ([System.IO.Path]::GetTempPath()) "farmagestion_demo_backup_$([DateTime]::Now.ToString('yyyyMMddHHmmss')).dump"
$containerDump = "/tmp/farmagestion_demo_restore_check.dump"
$failures = 0

# psql por stdin evita problemas de comillas al pasar SQL por la línea de
# comandos de Windows: los nombres de tabla de Prisma son sensibles a mayúsculas.
function Invoke-PsqlScalar {
    param(
        [string]$Database,
        [string]$Sql
    )

    $value = $Sql | docker exec -i $Container psql -U $DbUser -d $Database -tA 2>$null
    return ($value | Out-String).Trim()
}

# Elimina la base temporal solo si existe, para no generar NOTICE ni depender
# de que el DROP ... IF EXISTS tenga éxito con conexiones abiertas.
function Remove-TestDatabase {
    $exists = Invoke-PsqlScalar -Database "postgres" -Sql "SELECT 1 FROM pg_database WHERE datname = '$CheckDb';"

    if ($exists -eq "1") {
        docker exec $Container psql -U $DbUser -d postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE $CheckDb;" | Out-Null
    }
}

try {
    Write-Host "1. Respaldo de '$DbName' con pg_dump -Fc ..." -ForegroundColor Cyan
    docker exec $Container pg_dump -U $DbUser -d $DbName -Fc -f $containerDump
    if ($LASTEXITCODE -ne 0) { throw "pg_dump falló" }

    Write-Host "2. Copia del respaldo fuera del contenedor ..." -ForegroundColor Cyan
    docker cp "${Container}:$containerDump" $dumpFile
    if ($LASTEXITCODE -ne 0) { throw "docker cp falló" }

    $size = (Get-Item $dumpFile).Length
    if ($size -le 0) { throw "El respaldo quedó vacío" }
    Write-Host "   Respaldo: $size bytes" -ForegroundColor Gray

    Write-Host "3. Creación de la base temporal '$CheckDb' ..." -ForegroundColor Cyan
    Remove-TestDatabase
    docker exec $Container psql -U $DbUser -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $CheckDb;" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "No se pudo crear la base temporal" }

    Write-Host "4. Restauración con pg_restore ..." -ForegroundColor Cyan
    docker exec $Container pg_restore -U $DbUser -d $CheckDb --no-owner --no-privileges $containerDump
    if ($LASTEXITCODE -ne 0) { throw "pg_restore falló" }

    Write-Host "5. Comparación de conteos ..." -ForegroundColor Cyan
    $tables = @("users", "products", "purchase_orders", "batches", "inventory_movements", "sales", "controlled_drug_records", "audit_logs")

    foreach ($table in $tables) {
        $source = Invoke-PsqlScalar -Database $DbName -Sql "SELECT COUNT(*) FROM $table;"
        $target = Invoke-PsqlScalar -Database $CheckDb -Sql "SELECT COUNT(*) FROM $table;"

        if ($source -eq $target -and $source -match '^\d+$') {
            Write-Host ("   OK   {0,-24} {1}" -f $table, $source) -ForegroundColor Green
        } else {
            Write-Host ("   FAIL {0,-24} origen={1} restaurada={2}" -f $table, $source, $target) -ForegroundColor Red
            $failures++
        }
    }

    Write-Host "6. Verificación de triggers ..." -ForegroundColor Cyan
    $triggerSql = "SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema = 'public';"
    $sourceTriggers = Invoke-PsqlScalar -Database $DbName -Sql $triggerSql
    $targetTriggers = Invoke-PsqlScalar -Database $CheckDb -Sql $triggerSql

    if ($sourceTriggers -eq $targetTriggers -and $sourceTriggers -match '^\d+$' -and [int]$sourceTriggers -gt 0) {
        Write-Host "   OK   triggers restaurados: $sourceTriggers" -ForegroundColor Green
    } else {
        Write-Host "   FAIL triggers origen=$sourceTriggers restaurada=$targetTriggers" -ForegroundColor Red
        $failures++
    }

    if ($failures -gt 0) {
        Write-Host ""
        Write-Host "[FAIL] La restauración no coincide con el origen." -ForegroundColor Red
        exit 1
    }

    Write-Host ""
    Write-Host "[OK] Respaldo y restauración verificados en una base temporal aislada." -ForegroundColor Green
}
finally {
    Write-Host "7. Limpieza de la base temporal y del respaldo ..." -ForegroundColor Cyan
    Remove-TestDatabase
    docker exec $Container rm -f $containerDump | Out-Null
    if (Test-Path $dumpFile) { Remove-Item $dumpFile -Force }
}
