# Demo aislada y reproducible

Esta guía permite repetir la verificación integral sin tocar la base compartida
ni exponer la API a Internet. Usa un contenedor, un volumen y un puerto propios.

## Garantías de aislamiento

| Elemento | Valor de la demo |
| --- | --- |
| Contenedor | `farmagestion_demo_postgres` |
| Volumen | `farmagestion_demo_pgdata` |
| Base / usuario | `farmagestion_demo` / `demo_user` |
| Puerto publicado | `127.0.0.1:5434` (solo local) |
| API | `http://127.0.0.1:3100/api` |
| Frontend, si se usa | `http://localhost:5173` |

No se usa `farmacia_postgres` (puerto 5433), no se usa el volumen compartido, no
se crean recursos AWS y no se abre ngrok.

## Requisitos

- Docker en ejecución.
- Node.js y dependencias instaladas en `backend/` y `frontend/`.
- Variables locales de demo definidas por quien ejecuta. No guardar valores en el
  repositorio ni en capturas.

En PowerShell, para no escribir secretos en el historial visible:

```powershell
$DemoDbPassword = Read-Host "Clave local para la base DEMO"
$DemoAdminPassword = Read-Host "Clave del usuario admin DEMO"
$DemoJwtSecret = Read-Host "Secreto JWT DEMO (mínimo 32 caracteres)"
```

La contraseña debe ir codificada si contiene caracteres especiales dentro de una
URL. Para una demo local simple, usar solo letras, números y guiones.

## 1. Crear la base aislada

```powershell
docker run -d --name farmagestion_demo_postgres `
  --label project=farmagestion-demo `
  -e POSTGRES_DB=farmagestion_demo `
  -e POSTGRES_USER=demo_user `
  -e POSTGRES_PASSWORD=$DemoDbPassword `
  -p 127.0.0.1:5434:5432 `
  -v farmagestion_demo_pgdata:/var/lib/postgresql/data `
  --health-cmd "pg_isready -U demo_user -d farmagestion_demo" `
  --health-interval 5s `
  --health-timeout 3s `
  --health-retries 20 `
  postgres:16
```

Esperar a que acepte conexiones:

```powershell
do {
  Start-Sleep -Seconds 2
  docker exec farmagestion_demo_postgres pg_isready -U demo_user -d farmagestion_demo | Out-Null
} until ($LASTEXITCODE -eq 0)
```

Si el contenedor o el volumen ya existen de una demo anterior, no ejecutar
`docker run` de nuevo: reutilizarlos o eliminarlos de forma explícita.

## 2. Migrar y sembrar solo la base DEMO

```powershell
cd backend

$env:DATABASE_URL = "postgresql://demo_user:$DemoDbPassword@127.0.0.1:5434/farmagestion_demo"
$env:NODE_ENV = "development"
$env:ADMIN_PASSWORD = $DemoAdminPassword
$env:JWT_ACCESS_SECRET = $DemoJwtSecret

npx prisma migrate deploy
npm run seed
```

El seed crea roles, permisos, usuarios DEMO, proveedor, categorías, ubicaciones,
productos, lotes y ventas ficticias. No usar este procedimiento contra la base
compartida.

## 3. Iniciar la API en el puerto 3100

En una terminal:

```powershell
cd backend

$env:DATABASE_URL = "postgresql://demo_user:$DemoDbPassword@127.0.0.1:5434/farmagestion_demo"
$env:PORT = "3100"
$env:NODE_ENV = "development"
$env:CORS_ORIGIN = "http://localhost:5173"
$env:JWT_ACCESS_SECRET = $DemoJwtSecret

npx tsx src/server.ts
```

Comprobar:

```powershell
Invoke-RestMethod http://127.0.0.1:3100/api/health
```

Debe responder `ok: true` y `database.connected: true` con nombre
`farmagestion_demo`.

## 4. Ejecutar la verificación E2E

En otra terminal:

```powershell
cd backend

$env:DATABASE_URL = "postgresql://demo_user:$DemoDbPassword@127.0.0.1:5434/farmagestion_demo"
$env:JWT_ACCESS_SECRET = $DemoJwtSecret
$env:DEMO_API_URL = "http://127.0.0.1:3100/api"
$env:DEMO_ADMIN_PASSWORD = $DemoAdminPassword
$env:DEMO_STAFF_PASSWORD = $DemoStaffPassword

npx tsx scripts/demo/verificar-flujo-demo.ts
```

El script se niega a ejecutarse si el nombre de la base no contiene `demo`.
Define `DEMO_STAFF_PASSWORD` con una clave segura para los usuarios de prueba.

Resultado esperado en la versión verificada:

```text
RESULTADO: 62 PASS / 0 FAIL
```

### 4.1 Prueba automatizada de navegador (opcional)

Con la API de demo en ejecución en el puerto `3100`:

```powershell
cd frontend
$env:E2E_ADMIN_PASSWORD = $DemoAdminPassword
$env:E2E_API_URL = "http://127.0.0.1:3100/api"
$env:E2E_BASE_URL = "http://127.0.0.1:5173"

npm run test:e2e
```

Playwright levanta el frontend, crea por API un producto de venta libre, una compra,
su recepción y una sesión de caja, y luego ejecuta en Chromium: login, venta en el
POS, comprobante, revisión en `/sales`, anulación y confirmación del estado
`CANCELLED`. Resultado verificado: `1 passed`. Si falta `E2E_ADMIN_PASSWORD`, la
prueba se omite con un mensaje explícito. No se probaron otros navegadores ni se
grabó una demostración manual.

## 5. Demostración visual opcional

Con la API anterior en ejecución:

```powershell
cd frontend
$env:VITE_API_URL = "http://127.0.0.1:3100/api"
npm run dev
```

Abrir `http://localhost:5173`, iniciar sesión con el usuario administrador DEMO y
la clave definida en `DEMO_ADMIN_PASSWORD`. Si Vite usa otro puerto, ajustar
`CORS_ORIGIN` en la API.

La venta y la anulación ya están cubiertas por la prueba automatizada de
Chromium de la sección 4.1. Esta sección sirve solo para una demostración manual
adicional; no se grabó esa demo ni se probaron otros navegadores. No usar datos
reales ni capturar secretos.

## 6. Qué cubre la verificación

1. Health y conexión a PostgreSQL.
2. Login de administrador, auditor y químico farmacéutico.
3. Producto con SKU automático, proveedor y ubicaciones.
4. Dos órdenes de compra, recepción de dos lotes y transferencia bodega→vitrina.
5. Venta POS con FEFO multi-lote, movimientos por ubicación y stock restante.
6. Comprobante interno, auditoría y exportaciones PDF/Excel.
7. Rol AUDITOR: lectura permitida y creación bloqueada.
8. Receta retenida: autorización por contraseña y registro interno de controlados.
9. Triggers append-only de auditoría y controlados.
10. Alerta amarilla, baja roja, stock en cero y rechazo de venta vencida.
11. Anulación normal con movimientos compensatorios.
12. Anulación con lote ya vencido: no repone stock vendible.
13. Venta y anulación en Chromium con Playwright: 1/1.

## 7. Ensayo de respaldo y restauración

El script crea un volcado de la base DEMO, lo restaura en una base temporal,
compara conteos de tablas y triggers, y elimina la base temporal. No toca la base
compartida.

```powershell
cd backend
.\scripts\demo\verificar-respaldo-demo.ps1
```

Resultado verificado: volcado de 185.786 bytes, 8 tablas con conteos coincidentes
(`users`, `products`, `purchase_orders`, `batches`, `inventory_movements`,
`sales`, `controlled_drug_records`, `audit_logs`) y 4 triggers restaurados. La
base temporal se elimina al finalizar. Los conteos cambian al repetir la demo;
lo relevante es que origen y restauración coincidan.

## 8. Limpieza (opcional y destructiva)

Detener y eliminar el contenedor no borra el volumen. Borrar el volumen elimina
todos los datos de la demo:

```powershell
docker stop farmagestion_demo_postgres
docker rm farmagestion_demo_postgres
# Solo si se quiere borrar la evidencia de la demo:
# docker volume rm farmagestion_demo_pgdata
```

No ejecutar la eliminación del volumen si se necesita conservar la evidencia.
Nunca apuntar estos comandos al contenedor o volumen compartido.
