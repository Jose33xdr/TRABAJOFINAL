@echo off
setlocal
set "BACKUP=%~dp0backup_punto_restablecer.sql"

if "%FARMAGESTION_DB_CONTAINER%"=="" set "FARMAGESTION_DB_CONTAINER=farmacia_postgres"
if "%FARMAGESTION_DB_USER%"=="" set "FARMAGESTION_DB_USER=farmacia_user"
if "%FARMAGESTION_DB_NAME%"=="" set "FARMAGESTION_DB_NAME=farmacia_db"

if not exist "%BACKUP%" (
    echo [ERROR] No se encontro el archivo de respaldo: %BACKUP%
    pause
    exit /b 1
)

echo.
echo ADVERTENCIA: esta operacion sobrescribe la base "%FARMAGESTION_DB_NAME%" del contenedor "%FARMAGESTION_DB_CONTAINER%".
echo No la ejecutes sobre la base compartida ni sobre datos reales sin un respaldo verificado.
set /p CONFIRM=Escribe RESTABLECER para continuar: 

if /I not "%CONFIRM%"=="RESTABLECER" (
    echo Operacion cancelada.
    pause
    exit /b 0
)

docker inspect "%FARMAGESTION_DB_CONTAINER%" >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] El contenedor "%FARMAGESTION_DB_CONTAINER%" no existe.
    pause
    exit /b 1
)

echo.
echo Restableciendo base de datos al punto guardado...
docker exec -i %FARMAGESTION_DB_CONTAINER% psql -U %FARMAGESTION_DB_USER% -d %FARMAGESTION_DB_NAME% < "%BACKUP%"
if %ERRORLEVEL% EQU 0 (
    echo.
    echo [OK] Base de datos restablecida correctamente al punto guardado.
) else (
    echo.
    echo [ERROR] Hubo un problema al restablecer la base de datos.
)
pause
