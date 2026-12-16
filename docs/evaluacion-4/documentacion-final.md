# Documentación final del proyecto

## FarmaGestión: sistema comercial para farmacia privada

**Estado documentado:** MVP académico ejecutable localmente.  
**Fuente de alcance:** informe técnico-académico del sistema de farmacia,
fechado 08/09/2026. El informe formula una especificación y una propuesta por
fases; no demuestra que todas las funciones prometidas estén implementadas ni
que se haya medido su impacto.

## 1. Necesidad y propuesta de valor

El informe inicial plantea la necesidad de integrar POS, inventario por
bodega/vitrina, compras, productos regulados, recetas y saldos, convenios,
precios Cenabast, documentos tributarios y reportes. Su propuesta de valor es
mejorar la eficiencia de caja, reducir mermas por vencimiento mediante FEFO,
reforzar la trazabilidad y apoyar decisiones con información exportable.

El MVP local concreta una parte de esa propuesta: catálogo clasificado,
compras, lotes y ubicaciones, ventas POS, caja, FEFO, alertas, auditoría y
reportes internos. No se dispone de una medición antes/después que demuestre
ahorros, reducción de errores o mejora de tiempos; esos beneficios se presentan
como objetivos, no como resultados obtenidos.

### Alcance comprometido y estado del MVP

| Compromiso del informe | Estado verificable del MVP |
| --- | --- |
| Usuarios, roles, catálogo, compras e inventario por ubicación/lote | Implementado localmente; el POS puede consumir stock de ubicaciones activas, incluida bodega. |
| POS y rotación FEFO | Implementado para ventas; no se ha verificado integración con un lector físico de códigos de barras. |
| Alertas de vencimiento | Próximos a vencer: amarillo dentro de 30 días. Vencidos: rojo, lote bloqueado y stock dado de baja automáticamente. |
| DTE conectado al SII | Pendiente. El comprobante/boleta/factura mostrado es interno; no se genera XML ni se envía al SII. |
| Libro Digital ISP oficial e inmutable | Pendiente como integración oficial. Existe un registro interno de movimientos, sin datos de pacientes ni conexión con ISP. El análisis de brechas está en [libro-isp.md](./libro-isp.md). |
| Recetas físicas/digitales, validación de paciente y prescriptor, vigencia y saldos | Pendiente. La condición de venta y la autorización por contraseña de un usuario autorizado no validan ni descuentan saldos de recetas. |
| Convenios Isapre/seguros y límite Cenabast | Parcial: reglas internas por producto o categoría, cotización por línea y límite mensual configurable por RUT. Las tasas iniciales solicitadas no acreditan contratos vigentes; la farmacia debe verificarlas. No valida afiliación, copago ni precio máximo, y no se integra con Isapre/Cenabast. |
| Reportes PDF y Excel | Parcial: PDF para ventas; Excel para ventas, inventario, compras, caja, controlados y bajas por vencimiento. No todos los reportes están disponibles en ambos formatos. |
| Desempeño menor a 3 segundos y disponibilidad 24/7 | No medidos ni garantizados. |
| AWS/GCP y carga segura de recetas/archivos | Pendiente; el MVP se ejecuta localmente y no gestiona archivos de recetas. |

## 2. Solución y características

| Área | Capacidad implementada |
| --- | --- |
| Catálogo | Productos con tipo, categoría, precio, condición de venta y estado. |
| Compras | Órdenes y recepción con proveedor, lote, vencimiento y cantidad. |
| Inventario | Stock por lote y ubicación; ajustes y transferencias trazables. |
| Ventas | POS con descuentos manuales y reglas de convenio por línea, pagos y consumo FEFO desde ubicaciones activas, incluida bodega. |
| Caja | Apertura, movimientos y cierre de sesiones. |
| Vencimientos | Alertas amarillas hasta 30 días antes; vencidos en rojo, bloqueo y baja automática de existencias. |
| Accesos | Autenticación y permisos por rol. |
| Auditoría | Registro interno de operaciones relevantes y reportes/exportaciones; no equivale al registro oficial ISP. |
| Control de receta retenida | Solicita contraseña de sesión de un rol autorizado y datos mínimos de receta (`folio`, formato, RUT/nombre de quien retira y prescriptor) para el Libro ISP interno (folios y saldos por producto); no valida contra plataforma externa del ISP ni gestiona módulo clínico de pacientes. |
| Convenios | Catálogo de referencia FONASA, Isapres, CAPREDENA/DIPRECA, cajas, seguros y particular; administra reglas por producto/categoría, requisito de RUT y topes. El límite mensual de seguros se cotiza por RUT y se vuelve a validar al cobrar. Las tasas configuradas no validan afiliación ni condiciones de póliza y no se integran con Isapre/Cenabast. |
| Reportes | Exportación Excel y PDF de ventas, inventario, compras, caja, controlados y bajas por vencimiento; filtros de período en los reportes que los admiten. No se probaron todas las combinaciones de filtros y formatos. |

### Flujo de venta

1. El usuario inicia sesión y abre el POS.
2. Busca un producto y confirma la condición de venta registrada.
3. Agrega cantidad y, cuando corresponda, descuento manual por línea o convenio
   configurado por producto/categoría; el POS cotiza el total antes del cobro.
4. El backend valida caja, producto, condición y stock disponible.
5. El stock se asigna por vencimiento FEFO en ubicaciones activas, incluida
   bodega, y se registra el movimiento.
6. La venta genera un comprobante de uso interno.

Los productos con condición de receta retenida solicitan la contraseña de sesión
del usuario autorizado (Químico Farmacéutico o Administrador). Esto es una
autorización interna; el MVP no captura ni valida la receta, al paciente o al
médico, no calcula saldos de dispensación y no se conecta con un organismo
externo.

### Flujo de vencimiento

- Los lotes próximos a vencer dentro de 30 días generan una alerta amarilla.
- Los lotes vencidos se procesan antes de consultar inventario o cerrar una
  venta, al iniciar el servicio y en la tarea programada.
- La baja bloquea el lote, deja cantidad y reservas en cero, registra el
  movimiento y la auditoría y genera una alerta roja.
- El escaneo de alertas corre al iniciar el backend y cada seis horas; también
  puede ejecutarse desde Inventario.

## 3. Arquitectura y tecnologías

- **Frontend:** React, TypeScript, Vite y React Router.
- **API:** Node.js, Express y TypeScript.
- **Persistencia:** PostgreSQL mediante Prisma.
- **Seguridad de sesión:** JWT; contraseñas verificadas mediante bcrypt.
- **Validación y calidad:** Zod, Vitest, compilación TypeScript y ESLint.
- **Comunicación:** API REST bajo `/api`, protegida por autenticación y permisos.

La aplicación se organiza en módulos de catálogo, ventas, caja, inventario,
compras, usuarios, auditoría y reportes. La lógica de negocio se mantiene en el
backend; el frontend consume la API. Aunque el informe propone desplegar en AWS
o GCP, este proyecto no está desplegado en la nube. El frontend ya no contiene una
URL fija de Elastic Beanstalk: en producción debe definir `VITE_API_URL`, y el
backend acepta solo los orígenes declarados en `CORS_ORIGIN`.

## 4. Seguridad, normativa y límites del alcance

La solución implementa autenticación, permisos por rol, bitácora interna y
trazabilidad de movimientos. El backend restringe CORS a los orígenes
configurados, responde `403` ante un origen no declarado, aplica un límite de
solicitudes por IP y corta ráfagas de inicio de sesión; además conserva el
bloqueo por cuenta tras cinco intentos fallidos. El informe inicial también
plantea RBAC, sanitización de archivos, registros ISP inmutables, protección de
datos, rendimiento inferior a 3 segundos y disponibilidad 24/7; esos requisitos
no están todos implementados o medidos. Se documenta como software académico,
no como certificación ni como evaluación legal o sanitaria.

**No están implementadas ni deben presentarse como disponibles:**

- Emisión tributaria o integración oficial con SII/DTE.
- Registro oficial o integración con ISP.
- Gestión clínica de pacientes, prescriptores, vigencia o saldos de recetas. El
  esquema contiene tablas reservadas de pacientes/recetas, pero no tienen API,
  pantalla ni flujo activo.
- Integraciones con Isapres, seguros o Cenabast. El módulo de convenios es un
  registro interno con descuento y tope; no reemplaza una integración ni valida
  elegibilidad o copago.
- Carga/validación de archivos de recetas, cifrado AES-256 de datos clínicos,
  disponibilidad 24/7 o rendimiento menor a 3 segundos verificados.
- Despliegue en AWS/GCP.

El comprobante y el libro de productos controlados son internos. No se debe
utilizar la versión académica para afirmar cumplimiento regulatorio ni como
sistema productivo sin revisión profesional, pruebas y controles adicionales.
El detalle de campos faltantes, tablas de recetas no expuestas y opciones de
alcance está en [libro-isp.md](./libro-isp.md).

## 5. Evidencia de validación

Validaciones automatizadas ejecutadas en el repositorio (diciembre de 2026):

| Evidencia | Resultado |
| --- | ---: |
| Pruebas backend | 39/39 aprobadas |
| Compilación backend y validación Prisma | Correctas |
| Cobertura backend (informativa) | 21,4 % de sentencias, 15,7 % de ramas |
| Pruebas frontend | 12/12 aprobadas |
| Compilación y lint frontend | Correctos |
| Cobertura de `src/lib` (informativa) | 32,9 % de sentencias, 27,9 % de ramas |
| Flujo E2E de API en base DEMO aislada | 62/62 verificaciones aprobadas |
| Venta y anulación desde navegador (Playwright/Chromium) | 1/1 prueba aprobada |
| Ensayo de respaldo y restauración en base DEMO aislada | 8 tablas coinciden y 4 triggers restaurados |
| Navegación autenticada de módulos principales | 12/12 rutas cargaron sin errores visibles |
| Health check API y conexión a PostgreSQL | HTTP 200; base `farmagestion_demo` conectada |
| CORS con origen no declarado | HTTP 403 sin cabecera CORS |
| Ráfaga de login desde una IP | HTTP 429 desde la solicitud 21 |

El flujo E2E se ejecutó contra un contenedor y un volumen PostgreSQL nuevos
(`farmagestion_demo_postgres`, publicado solo en `127.0.0.1:5434`), no contra la
base compartida. Cubre compra y recepción de dos lotes, transferencia
bodega→vitrina, venta POS con FEFO multi-lote, comprobante interno, auditoría,
exportaciones PDF/Excel, bloqueo del rol AUDITOR, venta con receta retenida
autorizada, triggers append-only, alerta amarilla y roja, rechazo de venta
vencida y anulación normal y con lote vencido. El procedimiento reproducible
está en [demo-aislada.md](./demo-aislada.md).

La prueba de API se complementa con una prueba automatizada de navegador en
Chromium (Playwright): inicio de sesión, alta de un producto de venta libre en el
POS, confirmación de condición, cobro, comprobante, revisión en `/sales`,
anulación y verificación por API del estado `CANCELLED` (1/1). No se realizó una
demostración manual ni se probaron otros navegadores; la base compartida no se
tocó.

Durante esta revisión se corrigió un caso de anulación: antes, si el lote vendido
había vencido y ya estaba bloqueado, la anulación reponía stock en ese lote. Ahora
la venta se anula, se registra la baja con movimiento `EXPIRED` y las unidades no
reingresan al stock vendible, manteniendo la invariante de lote vencido en cero.
La regresión está cubierta por una prueba unitaria y por el flujo E2E aislado.

### Endurecimiento aplicado

- Límite general de 600 solicitudes cada 15 minutos por IP en `/api` y de 20 cada
  15 minutos en el login, sin contar los inicios de sesión exitosos.
- Un origen CORS no declarado recibe `403` sin cabecera CORS; un JSON malformado
  recibe `400` en lugar de `500`.
- Umbrales de cobertura como piso de regresión: backend 20/13/16/20 y frontend
  31/26/34/34 sobre `src/lib`.
- Ensayo de respaldo y restauración en la base DEMO: el volcado restaurado
  conservó 8 tablas con los mismos conteos y los 4 triggers append-only.
- Los triggers de auditoría y controlados bloquean actualización y borrado; las
  exportaciones y anulaciones quedan en la bitácora.

Los resultados funcionales y de negocio no deben inventarse. Para demostrar
impacto cuantitativo, levantar una línea base y comparar tareas, tiempos o
errores con datos verificables antes y después de usar el sistema.

## 6. Operación local

Usar las instrucciones de configuración de [backend/README.md](../../backend/README.md)
y [frontend/README.md](../../frontend/README.md). La demostración local requiere
PostgreSQL, configuración de entorno válida y ambos servidores iniciados. Para
ensayar sin tocar la base compartida, seguir [demo-aislada.md](./demo-aislada.md).
No compartir secretos del archivo `.env` en capturas o presentación.

## 7. Próximos hitos antes de declarar cierre

1. Decidir con el docente si la entrega se evaluará como MVP local acotado o si
   debe completar los compromisos de la Fase 1 del informe, que también incluye
   DTE y Libro Digital ISP oficial.
2. La venta integral ya se ensayó por API (62/62) y con una prueba automatizada
   de navegador (Playwright/Chromium, 1/1) en la base DEMO aislada. Si el docente
   exige una demostración manual, repetirla en esa misma base y conservar
   capturas sin datos reales; no se probaron otros navegadores.
3. Si se exige completar brechas, priorizar por separado SII/DTE, ISP, recetas,
   convenios/Cenabast y exportaciones; requieren proveedores, pruebas y revisión
   normativa, no solo cambios de interfaz.
4. Aprobar explícitamente arquitectura, región y presupuesto AWS antes de
   aprovisionar recursos; no asumir que el nivel gratuito cubre todos los
   costos.
5. Si se afirma impacto comercial o cumplimiento legal, obtener mediciones y
   revisión profesional verificables. No presentar el informe académico como
   certificación normativa.
