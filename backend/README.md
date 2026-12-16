# Backend - Sistema de Farmacia Privada Comercial

API REST para la gestión comercial de una farmacia privada. **No incluye
gestión clínica**: no existen pacientes, médicos, laboratorios, recetas médicas,
CESFAM, GES/AUGE ni fichas clínicas. Incluye un catálogo referencial de
instituciones de previsión y seguros de Chile. Los convenios usan reglas por
producto o categoría, con topes por venta y, cuando se configura, un saldo
mensual por RUT. Las tasas iniciales solicitadas son parametrización interna y
no acreditan contratos o beneficios vigentes. El POS valida el formato del RUT,
pero no verifica afiliación ni se integra con Isapres, seguros o Cenabast.

## Stack

- **Node.js** >= 20
- **PostgreSQL** >= 15
- **Express 5** + **TypeScript (ESM)**
- **Prisma ORM v7** con `@prisma/adapter-pg`
- **Zod v4** para validación
- **JWT** para sesiones y **bcryptjs** para contraseñas
- **PDFKit** y **ExcelJS** para exportaciones
- **Vitest** para pruebas

---

## 1. Configuración del entorno

Copia `backend/.env.example` a `backend/.env` y sustituye los valores de
ejemplo. La contraseña PostgreSQL debe coincidir con `POSTGRES_PASSWORD` del
archivo `.env` en la raíz.

```env
DATABASE_URL="postgresql://farmacia_user:REPLACE_WITH_A_STRONG_RANDOM_PASSWORD@localhost:5433/farmacia_db"

PORT=3000
NODE_ENV=development
CORS_ORIGIN="http://localhost:5173"

JWT_ACCESS_SECRET="REPLACE_WITH_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS"
JWT_ACCESS_EXPIRES_IN="8h"
REFRESH_TOKEN_DAYS=7

ADMIN_RUT="11.111.111-1"
ADMIN_FIRST_NAME="Administrador"
ADMIN_LAST_NAME="Sistema"
ADMIN_EMAIL="admin@farmacia.local"
ADMIN_USERNAME="admin"
ADMIN_PASSWORD="REPLACE_WITH_A_UNIQUE_ADMIN_PASSWORD"
DEMO_STAFF_PASSWORD="REPLACE_WITH_A_UNIQUE_DEMO_STAFF_PASSWORD"
```

No reutilices los valores de ejemplo; configura contraseñas seguras y únicas.
El seed requiere `ADMIN_PASSWORD` y `DEMO_STAFF_PASSWORD`.

PostgreSQL con Docker (desde la raíz del proyecto):

```powershell
Copy-Item .env.example .env
# Edita .env y define un POSTGRES_PASSWORD seguro.
docker compose up -d postgres
```

El contenedor publica PostgreSQL en el puerto `5433`.

---

## 2. Instalación y migraciones

```powershell
cd backend
npm install
npm run prisma:generate
npm run prisma:migrate
npm run seed
npm run dev
```

Comandos disponibles:

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor en modo desarrollo (`tsx watch`) |
| `npm run build` | Compilación TypeScript a `dist/` |
| `npm start` | Ejecuta la versión compilada |
| `npm run prisma:validate` | Valida `prisma/schema.prisma` |
| `npm run prisma:generate` | Genera el cliente en `generated/prisma` |
| `npm run prisma:migrate` | Aplica migraciones en desarrollo |
| `npm run prisma:studio` | Explorador visual de datos |
| `npm run seed` | Carga roles, permisos, ubicaciones, usuario administrador y datos DEMO locales |
| `npm test` | Ejecuta la suite de Vitest |

En entornos distintos de producción, el seed también crea productos, lotes,
stock y ventas ficticias identificadas con el prefijo `DEMO-`. Esos registros
sirven para probar Inventario y Ventas; no recuperan datos reales ni reponen
existencias ya modificadas al volver a ejecutar el seed.

> **Migraciones limpias:** el historial anterior fue reemplazado por una única
> migración base en `prisma/migrations/20261123000000_baseline_clean/`. Si tienes
> una base creada con el esquema antiguo (con tablas clínicas), recrea la base o
> ejecuta `npx prisma migrate reset` antes de seguir. La migración base incluye
> el trigger que hace la bitácora de auditoría *append-only*.

---

## 3. Arquitectura

Cada módulo en `src/modules/` sigue cuatro capas:

- `*.routes.ts`: endpoints, autenticación y autorización por permisos.
- `*.controller.ts`: orquestación HTTP, parseo Zod y respuestas.
- `*.service.ts`: reglas de negocio y transacciones Prisma.
- `*.schemas.ts`: validación de payloads y query params.

Middlewares relevantes:

- `authenticate.ts`: valida el JWT, carga permisos y aplica el bloqueo
  transversal del rol **AUDITOR**.
- `authorize.ts`: `requireRole` / `requirePermission`.
- `auditRequest.ts`: registra automáticamente cada operación en `AuditLog`.
- `errorHandler.ts`: respuestas de error uniformes.

---

## 4. Roles y permisos

El seed crea los roles del sistema:

| Rol | Alcance |
| --- | --- |
| `ADMIN` | Acceso total |
| `VENDEDOR` | Ventas de mostrador y consulta de catálogo |
| `BODEGUERO` | Recepción, lotes, vencimientos y stock |
| `TECNICO_FARMACIA` | Ventas, inventario y control de vencimientos |
| `QUIMICO_FARMACEUTICO` | Validación de receta retenida y supervisión |
| `AUDITOR` | **Solo lectura estricta** |

### Rol AUDITOR

El rol `AUDITOR` puede consultar bitácora, historial de ventas, inventario,
libro de controlados, bajas por vencimiento y reportes (incluidas sus
exportaciones). **No puede crear, editar, vender ni eliminar**: además de no
tener esos permisos, el middleware `authenticate` rechaza cualquier
`POST/PUT/PATCH/DELETE` con un `403`, salvo `POST /api/auth/logout`.

---

## 5. Módulos de la API

| Prefijo | Descripción |
| --- | --- |
| `/api/auth` | Login, refresh, logout y perfil (`/me`) |
| `/api/users`, `/api/access` | Usuarios, roles y matriz de permisos |
| `/api/categories`, `/api/products` | Catálogo comercial |
| `/api/suppliers`, `/api/purchases` | Proveedores y órdenes de compra |
| `/api/inventory` | Stock por ubicación, lotes, transferencias y ajustes |
| `/api/cash` | Apertura, cierre y movimientos de caja |
| `/api/sales` | POS, ventas, anulación y comprobantes internos (sin integración SII) |
| `/api/controlled-drugs` | Registro interno de productos controlados (solo lectura; sin integración ISP) |
| `/api/agreements` | Catálogo, reglas de descuento por producto/categoría, vigencia, topes por venta/mes y cotización previa (sin validación de afiliación ni integración externa) |
| `/api/reports` | Reportes, exportaciones y bitácora |
| `/api/settings` | Configuración general |

### Respaldo de recetas en S3

Configura `AWS_REGION` y `S3_PRESCRIPTIONS_BUCKET` en el backend. El entorno de
ejecución necesita un rol IAM con `s3:PutObject` limitado a `prescriptions/*`;
no configures claves AWS en el frontend. El endpoint autenticado
`POST /api/sales/prescription-document` acepta un campo multipart `file`
(máximo 10 MB). En el POS el respaldo es opcional y queda asociado al registro
de receta de la venta. Si S3 no está configurado, la venta sin archivo sigue
funcionando y los intentos de carga reciben un error explícito.

Las imágenes se decodifican y re-encodean a PNG para eliminar metadatos. Los
PDF se parsean y guardan de nuevo sin formularios, anotaciones, acciones
interactivas ni archivos incrustados. Esta limpieza no sustituye un escáner de
malware.

### Productos: campos esenciales

La creación/edición desde el catálogo permite clasificar el producto con:

- **Nombre del producto**
- **Tipo de producto** (medicamento, dispositivo médico, higiene, cuidado
  personal, suplemento, dermocosmético u otro)
- **Categoría**
- **Precio de venta**
- **Condición de venta** (`Sin Receta`, `Con Receta Simple`, `Con Receta Retenida`)

El backend genera automáticamente el **SKU** y mantiene la categoría por
defecto (`MEDICAMENTOS`) cuando no se especifica otra. El tipo se muestra en
catálogo, inventario, POS, compras, ventas, comprobantes y registro interno de controlados. El
**lote**, **fecha de vencimiento** y **stock (vitrina/bodega)** se administran
en inventario.

### Ventas y receta

- Cada ítem enviado desde el POS incluye la condición confirmada por el cajero.
  Si no coincide con la condición registrada del producto, la venta se rechaza.
- **Con Receta Retenida** solicita la contraseña de sesión del usuario actual.
  Solo se acepta si la cuenta activa pertenece al rol
  `QUIMICO_FARMACEUTICO` o `ADMIN`; esa misma cuenta queda registrada como
  validadora.
- La dispensación descuenta stock por lote con criterio **FEFO** desde
  ubicaciones activas, incluida bodega, y registra movimientos internos de
  trazabilidad. No es un libro oficial ni una
  integración con ISP, y no guarda datos ni RUT de pacientes.
- Las anulaciones agregan movimientos compensatorios; las ventas no se pueden
  eliminar físicamente y la base de datos bloquea la modificación/eliminación
  de registros internos de controlados.
- Las ventas de mostrador no piden RUT ni datos personales.

---

## 6. Vencimiento automático de lotes

`src/services/expiration.service.ts` evalúa `fecha_vencimiento <= hoy`:

- Marca el lote como bloqueado con motivo **"Medicamento vencido"**.
- Deja `stock_vitrina = 0` y `stock_bodega = 0` (cantidad y reservas).
- Impide que el lote se seleccione o venda en el POS.
- Registra el movimiento `EXPIRED` y una entrada en `AuditLog` con producto,
  lote, fecha de vencimiento y unidades retiradas.
- Genera una alerta de vencimiento.
- El escaneo marca en amarillo los lotes que vencerán dentro de 30 días y en
  rojo los lotes vencidos.

Las alertas amarillas corresponden a lotes con stock que vencerán dentro de
30 días; las alertas rojas identifican lotes vencidos. El escaneo puede
ejecutarse manualmente y también se actualiza al iniciar el servidor y cada
6 horas. Las alertas que dejan de corresponder se resuelven automáticamente.

La baja automática se ejecuta:

1. Al iniciar el servidor.
2. Cada 6 horas mediante tarea programada.
3. En tiempo real antes de consultar inventario y antes de cerrar una venta
   (con *throttling* de 1 minuto).

---

## 7. Auditoría inmutable (`AuditLog`)

`auditRequest.ts` registra automáticamente:

- **Sesiones**: login exitoso, login fallido y logout, con usuario, rol, fecha y
  hora exacta, IP y estado.
- **Operaciones**: `CREATE`, `UPDATE`, `DELETE`, `CANCEL`, `EXPORT`, entre otras,
  indicando módulo, entidad, detalle del cambio y marca de tiempo.

La tabla `audit_logs` es **append-only**: un trigger de PostgreSQL (`BEFORE
UPDATE OR DELETE`) impide modificar o borrar registros históricos.

Consulta filtrable:

```http
GET /api/reports/audit?module=sales&action=CREATE&userId=<uuid>&from=2026-01-01&to=2026-01-31
GET /api/reports/audit/options
```

---

## 8. Reportes y exportaciones con filtros

Las exportaciones de ventas (`/api/reports/sales.xlsx` y
`/api/reports/sales.pdf`) exigen un rango de fechas y nunca exportan el
histórico completo por defecto.

Parámetros:

- `range`: `today` | `last7` | `currentMonth` | `last30` | `custom`
- `from`, `to`: fechas para el rango personalizado (calendario)
- `condition`: `NONE` | `SIMPLE` | `RETAINED`
- `sellerId`: vendedor
- `documentType`: `RECEIPT` (boleta) | `INVOICE` (factura)

El archivo generado contiene únicamente los registros filtrados y muestra el
rango de fechas aplicado en el encabezado.

Otros reportes exportables: inventario, compras, caja, controlados y bajas por
vencimiento (`.xlsx` y `.pdf`). No se probaron todas las combinaciones de
filtros y formatos. El PDF de controlados se rotula como registro interno y no
como Libro oficial del ISP.

---

## 9. Pruebas

```powershell
npm test              # suite completa
npm run test:coverage # cobertura con umbrales de regresión
npm run test:watch
npm run build         # verificación de tipos
```

El flujo E2E de API y el ensayo de respaldo/restauración se ejecutan solo contra
la base DEMO aislada. Los procedimientos están en
[demo-aislada.md](../docs/evaluacion-4/demo-aislada.md); el verificador de API
rechaza una `DATABASE_URL` cuyo nombre de base no contenga `demo`.

---

## 10. Despliegue

1. Configura las variables de entorno de producción.
2. Ejecuta `npx prisma migrate deploy` (o aplica la migración base).
3. Compila con `npm run build` y arranca con `npm start`.

El servidor expone `GET /api/health` para verificación de disponibilidad.
