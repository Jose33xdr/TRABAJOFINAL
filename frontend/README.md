# Frontend - Sistema de Farmacia Privada Comercial

SPA responsiva para la operación comercial de una farmacia privada. **No incluye
gestión clínica**: no hay pacientes, médicos, laboratorios, recetas médicas ni
fichas clínicas. Incluye un catálogo referencial de instituciones de previsión
y seguros de Chile. Los descuentos se administran por producto o categoría,
con requisito de RUT y topes opcionales. La configuración inicial solicitada
no acredita acuerdos comerciales reales: la farmacia debe verificar las
condiciones antes de activar cada institución. El POS valida el formato del
RUT, pero no verifica afiliación ni calcula copagos o integra proveedores
externos.

## Stack

- **React 19** + **TypeScript**
- **Vite**
- **React Router v7**
- **Vitest** para pruebas

---

## 1. Configuración

Crea `frontend/.env` o `.env.local`:

```env
VITE_API_URL=http://localhost:3000/api
```

Instalación y desarrollo:

```powershell
cd frontend
npm install
npm run dev
```

Disponible en `http://localhost:5173`.

Comandos:

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compilación de producción (`tsc -b && vite build`) |
| `npm run preview` | Previsualiza el build |
| `npm test` | Ejecuta la suite de Vitest |
| `npm run test:coverage` | Vitest con cobertura de `src/lib` |
| `npm run test:e2e` | Playwright; requiere API y base DEMO en ejecución |

La prueba de navegador (`e2e/venta-pos.spec.ts`) usa Chromium y recorre login,
venta en el POS, comprobante, historial y anulación. Con la API DEMO en el puerto
`3100`:

```powershell
$env:E2E_ADMIN_PASSWORD = "clave-del-admin-demo"
$env:E2E_API_URL = "http://127.0.0.1:3100/api"
$env:E2E_BASE_URL = "http://127.0.0.1:5173"
npm run test:e2e
```

Playwright inicia el frontend; la API y la base DEMO deben estar levantadas. Si
falta `E2E_ADMIN_PASSWORD`, la prueba se omite. No se probaron otros navegadores
ni se grabó una demostración manual.

---

## 2. Autenticación y permisos

- **`src/context/AuthContext.tsx`**: administra el token JWT, la renovación
transparente con `refreshToken` y los permisos del usuario.
- **`src/lib/access.ts`** y **`src/components/auth/ProtectedRoute.tsx`**:
  filtran rutas y navegación según permisos (`products.read`, `sales.create`,
  `inventory.read`, `audit.read`, `reports.export`, etc.).

### Rutas principales

| Ruta | Módulo | Permiso |
| --- | --- | --- |
| `/` | Dashboard | `reports.read` |
| `/pos` | Punto de venta | `sales.create` |
| `/cash` | Caja | `cash.read` |
| `/sales` | Historial de ventas | `sales.read` |
| `/inventory` | Inventario y lotes | `inventory.read` |
| `/purchases` | Compras | `purchases.read` |
| `/products` | Productos | `products.read` |
| `/agreements` | Convenios internos | `agreements.read` |
| `/controlled` | Registro interno de controlados | `controlled.read` |
| `/audit` | Bitácora de auditoría | `audit.read` |
| `/reports` | Reportes y exportaciones | `reports.read` |
| `/users` | Usuarios y roles | `users.read` |
| `/settings` | Configuración | `settings.manage` |

El rol **`AUDITOR`** solo ve las vistas de lectura (auditoría, ventas,
inventario, controlados, reportes). El backend además rechaza cualquier intento
de crear, editar, vender o eliminar.

---

## 3. Punto de venta (POS)

Archivos principales: `src/pages/PosPage.tsx` y `src/components/pos/`.

Flujo:

1. Se busca el producto y se agrega al carrito.
2. Se abre el **modal obligatorio de condición de venta**:
   **"Sin Receta / Con Receta Simple / Con Receta Retenida"**.
3. Si la condición elegida no coincide con la registrada en el producto, la
   operación se rechaza.
4. Para **Con Receta Retenida** se solicita la contraseña de sesión del usuario
   actual. Solo se acepta si inició sesión como **Químico Farmacéutico** o
   **Administrador**; esa identidad queda registrada automáticamente como
   validadora.
5. En el carrito se puede ingresar un descuento fijo en pesos por línea.
   También se puede seleccionar un convenio: el POS cotiza las reglas que
   coinciden con la categoría o producto, después de los descuentos manuales.
   El RUT se valida por formato; en seguros, el saldo mensual de $20.000 por
   RUT se vuelve a comprobar de forma transaccional al cobrar.
6. Al cerrar la venta se descuenta stock por lote con **FEFO** desde las
   ubicaciones activas, incluida bodega, y se registra la operación en la
   bitácora interna de productos controlados; no es una
   integración con el ISP ni almacena datos de pacientes.
7. Se genera un comprobante de uso interno con el tipo de documento elegido.
   La emisión tributaria ante el SII no está integrada.

Las ventas de mostrador no solicitan RUT ni datos personales.

---

## 4. Productos: mantenedor simplificado

`src/pages/ProductsPage.tsx` permite crear y editar:

- **Nombre del producto**
- **Tipo de producto** (medicamento, dispositivo médico, higiene, cuidado
  personal, suplemento, dermocosmético u otro)
- **Categoría**
- **Precio de venta**
- **Condición de venta** (obligatoria)
- **Producto activo**

El catálogo, inventario, POS, compras, ventas, comprobantes y registro interno muestran
el tipo de producto junto a sus datos. El SKU se genera automáticamente. El
lote, vencimiento y stock se gestionan en **Inventario**.

---

## 5. Inventario y vencimientos

`src/pages/InventoryPage.tsx` y `src/components/inventory/` muestran:

- Stock por ubicación y lote.
- Lotes bloqueados o vencidos (stock en cero, no vendibles).
- Alertas amarillas para lotes que vencerán en 30 días y rojas para lotes
  vencidos, además de alertas de stock crítico.
- Transferencias entre bodega y vitrina, y ajustes trazables.

Los lotes con `fecha_vencimiento <= hoy` se bloquean automáticamente en el
backend (tarea programada + validación en tiempo real) y dejan de estar
disponibles en el POS.

---

## 6. Auditoría

`src/pages/AuditPage.tsx` consulta `GET /api/reports/audit` con filtros por:

- Usuario
- Fecha (desde/hasta)
- Módulo
- Tipo de acción (`CREATE`, `UPDATE`, `DELETE`, `LOGIN`, `LOGIN_FAILED`,
  `LOGOUT`, `EXPORT`, etc.)

La bitácora es inmutable y de solo lectura.

---

## 7. Reportes y exportaciones

`src/pages/ReportsPage.tsx` exige filtros antes de descargar:

- **Rango de fechas** con accesos rápidos **Hoy**, **Últimos 7 días**,
  **Mes actual**, **Últimos 30 días** y **rango personalizado** con calendario.
- **Condición de venta**: Sin Receta, Con Receta Simple, Con Receta Retenida.
- **Vendedor**.
- **Tipo de documento**: Boleta o Factura.

Las exportaciones PDF y Excel incluyen únicamente los registros filtrados y
muestran el rango de fechas aplicado en el encabezado.

---

## 8. Despliegue

Actualmente **no hay un despliegue activo**. Esta sección describe cómo
configurarlo si se aprueba más adelante.

El proyecto incluye `vercel.json` con la reescritura SPA:

- **Framework Preset**: Vite
- **Root Directory**: `frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Variable requerida**: `VITE_API_URL=https://TU-BACKEND/api`

Sin `VITE_API_URL`, el build usa `http://localhost:3000/api` y emite una
advertencia; no hay una URL de backend fija en el código. El backend debe
incluir el origen del frontend en `CORS_ORIGIN`.

---

## 9. Pruebas

```powershell
npm test
npm run build
```
