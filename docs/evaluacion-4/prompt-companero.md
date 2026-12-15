# Prompt de traspaso para continuar FarmaGestión

Este texto está dirigido a tu compañero para que continúe los cambios del
proyecto. Compártelo completo junto con el acceso al repositorio:

````text
Hola. Necesito que continúes implementando y cerrando el proyecto académico
FarmaGestión en el repositorio indicado abajo. Asume la responsabilidad de
revisar el estado actual, realizar los cambios locales seguros que falten y
validarlos, además de comparar honestamente lo prometido en el informe técnico
con lo que realmente implementa el código. El objetivo es dejarlo estable,
demostrable y documentado para la rúbrica de Evaluación 4. No declares el
proyecto "100% terminado" mientras haya requisitos pendientes o sin evidencia.

## 1. Ubicación y objetivo

Repositorio local:
C:\Users\Maxi\Desktop\farmacia-inacap-main

El producto es un sistema comercial web para farmacia privada. La exposición
la realizaremos ambos integrantes. Necesito que la solución, la documentación
y la demostración permitan explicar claramente el trabajo del equipo y las
contribuciones de cada uno, sin atribuir tareas ajenas ni ocultar que fue un
proyecto académico de equipo.

Objetivos, en este orden:
1. Proteger y comprender el estado actual antes de modificarlo.
2. Dejar funcional, seguro para una demo y reproducible el alcance realmente
   implementado.
3. Identificar con evidencia cada promesa del informe original que falta,
   está parcial o requiere un proveedor/revisión externa.
4. Cerrar documentación, plan de mantenimiento, presentación, demo y defensa
   de la Evaluación 4.
5. Preparar una ruta realista para completar las brechas y desplegar en AWS,
   sin crear infraestructura ni costos hasta recibir mi aprobación explícita.

No confundas "completo para la entrega académica" con "cumplimiento normativo"
o "listo para producción". Si las integraciones oficiales requeridas exceden
el tiempo, la información o las autorizaciones disponibles, déjalas como
brechas explícitas, prioriza una demo local verificable y no las simules.

## 2. Estado conocido del repositorio al preparar este traspaso

Confirma de nuevo estos datos: pueden haber cambiado desde que se redactó el
prompt.

- Git estaba en la rama `main`, alineada con `origin/main`, pero `backend/`,
  `frontend/`, `docs/`, `docker-compose.yml`, `.gitignore` y varios scripts
  aparecían como archivos/directorios no rastreados (`??`). No asumas que son
  basura ni que el remoto contiene el trabajo actual.
- Conserva todos los archivos rastreados y no rastreados. No ejecutes `git
  clean`, `reset`, `checkout`, restauraciones ni commits automáticos. Antes de
  cambiar archivos, explica cualquier conflicto o riesgo para datos/código.
- No se encontró `AGENTS.md` en la exploración previa; vuelve a verificar las
  instrucciones del workspace y del repositorio.
- El PDF de referencia está en `docs/evaluacion-4/informe tecnico.pdf`.
- Documentos de entrega existentes:
  `documentacion-final.md`, `matriz-rubrica.md`, `guion-presentacion.md`,
  `presentacion.html` y `plan-mantencion.md`, todos dentro de
  `docs/evaluacion-4/`. Léelos antes de editarlos y mantenlos sincronizados.
- Hay scripts auxiliares que requieren revisión antes de ejecutarse:
  `start-farmagestion.ps1` inicia el backend y expone el puerto mediante un
  túnel ngrok público; no usarlo ni publicar el backend sin autorización y
  evaluación de seguridad. `restablecer_punto_guardado.ps1` y el `.bat`
  restauran un volcado SQL en la base `farmacia_db`; nunca ejecutarlos sin
  revisar el archivo, confirmar el destino y obtener aprobación. No usar
  scripts de restauración para preparar una demo.
- La raíz tiene `docker-compose.yml` con PostgreSQL expuesto localmente en
  puerto 5433 y volumen persistente. No supongas que ese volumen es una base
  aislada ni lo reutilices para pruebas sin inspeccionar su destino y obtener
  aprobación. El seed del backend carga datos DEMO, pero no repone las
  existencias alteradas al volver a ejecutarse.

## 3. Arquitectura y funcionalidad existente que debes verificar en código

Tecnologías:
- Frontend: React 19, TypeScript, Vite, React Router v7, Axios y Vitest.
- Backend: Node.js >=20, Express 5, TypeScript/ESM, Prisma 7, PostgreSQL >=15,
  Zod, JWT, bcryptjs, PDFKit, ExcelJS y Vitest.
- Comunicación mediante API REST. Desarrollo local previsto: frontend en
  `http://localhost:5173`, backend en `http://localhost:3000`, PostgreSQL en
  el puerto local 5433.

Módulos actuales descritos en el README del backend:
- Autenticación: login, refresh, logout y perfil.
- Usuarios, roles y permisos; catálogo de categorías y productos; proveedores
  y compras; inventario; caja; ventas/POS; registro interno de controlados;
  reportes, exportaciones, auditoría y configuración.
- Roles sembrados: `ADMIN`, `VENDEDOR`, `BODEGUERO`,
  `TECNICO_FARMACIA`, `QUIMICO_FARMACEUTICO` y `AUDITOR`. El auditor debe
  permanecer estrictamente de solo lectura, incluyendo el bloqueo de escrituras
  en backend.
- Rutas frontend principales: dashboard, POS, caja, ventas, inventario,
  compras, productos, controlados, auditoría, reportes, usuarios/configuración.
  Comprueba que coincidan con el código actual.

Capacidades que la documentación y validaciones anteriores atribuyen al MVP;
verifica cada una antes de afirmarla:
- Catálogo con tipo de producto, categoría, precio, condición de venta y
  estado. Tipos descritos: medicamento, dispositivo médico, higiene, cuidado
  personal, suplemento, dermocosmético u otro. El SKU se genera en backend.
  El tipo aparece en las pantallas comerciales.
- Compras y recepción con proveedor, lote, vencimiento, cantidad y ubicación.
- Inventario por lotes y ubicaciones bodega/vitrina; ajustes y transferencias
  trazables.
- POS, caja, medios de pago, descuentos manuales fijos por línea y comprobante
  interno. Los descuentos no representan convenios ni copagos.
- Ventas FEFO desde ubicaciones activas, incluida bodega, con verificación de
  condición de venta y stock. Anulaciones registran movimientos compensatorios;
  no se deben borrar ventas para "limpiar" una demo.
- Vencimientos: amarillo para lotes con stock que vencen dentro de 30 días;
  rojo para vencidos. Los vencidos se bloquean, quedan con cantidades y reservas
  en cero, generan movimiento de baja y auditoría. El procesamiento se ejecuta
  al iniciar el servidor, cada seis horas y antes de operaciones pertinentes
  (incluye consulta de inventario y cierre de venta, sujeto a throttle).
- Seguridad actual descrita: JWT con renovación, bcryptjs, permisos por rol,
  validación Zod, bitácora append-only protegida por trigger PostgreSQL y
  middleware de autorización. Confirma los límites y pruebas en código; no
  atribuyas a esto cumplimiento legal.
- La autorización para condición "Con Receta Retenida" solicita la contraseña
  de sesión y acepta una cuenta del rol QF o ADMIN. Es solo control interno: no
  registra ni valida receta, paciente, médico/prescriptor, vigencia o saldo.
  Las ventas de mostrador no solicitan RUT ni datos personales.
- Registro de productos controlados y comprobante son internos. No son el libro
  oficial ISP ni un DTE; no existe conexión oficial con ISP o SII.
- Reportes actuales descritos: Excel y PDF de ventas, inventario, compras, caja,
  controlados y bajas por vencimiento. Ventas requiere rango y filtros. Confirma
  todos los formatos y filtros en implementación.

Evidencia histórica, no garantía para el estado actual:
- Backend: 33/33 pruebas y 5/5 verificaciones (pruebas, build, Prisma y probes).
- Frontend: 12/12 pruebas y 4/4 verificaciones (pruebas, build, lint y probe).
- Doce rutas autenticadas cargaron sin errores visibles.
- Health API respondió HTTP 200 con PostgreSQL conectado.
- La venta y la anulación se probaron en Chromium con Playwright (1/1), no con
  una demo manual ni en otros navegadores.
Repite las verificaciones relevantes. Reporta resultados nuevos y salidas
reproducibles; no conserves números históricos como si fueran actuales.

Actualización 15-12-2026: las verificaciones nuevas dieron backend 37/37,
frontend 12/12, 62/62 comprobaciones E2E de API y 1/1 flujo de navegador en una
base DEMO aislada. También se ejecutó un ensayo de respaldo/restauración. Ver
[documentacion-final.md](./documentacion-final.md) y
[demo-aislada.md](./demo-aislada.md).

## 4. Informe original: alcance que hay que cotejar

El informe técnico es una propuesta por fases, no evidencia de implementación:

Fase 1:
- Usuarios, perfiles y control de acceso.
- Catálogo y operación comercial; inventario por lotes y ubicaciones
  bodega/vitrina; recepción de compras; FEFO; POS.
- DTE e integración tributaria con SII.
- Libro Digital ISP oficial/inmutable para productos regulados.

Fase 2:
- Recetas con validación y saldos de dispensación.
- Convenios Isapre/seguros y cálculo aplicable.
- Precio/tope Cenabast.
- Reportes PDF/Excel y exportación de información requerida.

Requisitos transversales planteados incluyen control por roles, sanitización y
protección de archivos, auditoría inmutable, seguridad de datos, rendimiento
objetivo menor a 3 segundos y disponibilidad 24/7. El documento también
menciona requisitos de cifrado/datos sensibles. Comprueba el texto exacto del
PDF y clasifica cada requisito: implementado con evidencia, parcial, no
implementado, no medido, o bloqueado por proveedor/regulación.

No afirmes cumplimiento normativo, certificación, seguridad clínica, SLA,
cifrado AES-256, latencia menor a 3 s, disponibilidad 24/7 ni impacto
comercial sin controles, medición y evidencia adecuados. No conviertas una
pantalla, mock, exportación interna, túnel o comprobante local en una
"integración oficial".

## 5. Qué debe llegar a tener el proyecto

Usa estos grupos como objetivo y crea criterios de aceptación observables:

A. Operación comercial demostrable
- Inicio de sesión, roles/permisos, productos clasificados, compras/recepción,
  existencias por lote y ubicación, caja, POS, ventas/anulación y reportes.
- Consistencia transaccional, validación de entradas, errores visibles,
  autorización en backend, trazabilidad y protección contra stock negativo.
- Venta FEFO desde bodega y vitrina y bloqueo de lotes vencidos.
- Demo con datos sintéticos en base aislada, repetible y con mecanismo de
  limpieza/restauración previamente revisado; nunca usar la base compartida.

B. Requisitos oficiales, solo con especificación y aprobación
- DTE/SII: proveedor y mecanismo autorizado, sandbox, certificación,
  folios/estados, XML/representación, rechazo, reintento, idempotencia,
  conciliación, auditoría y requisitos tributarios.
- ISP: obligaciones vigentes, formato/libro oficial, firma o integraciones
  requeridas, conservación, auditoría y validación con autoridad/proveedor.
- Recetas: requisitos normativos, paciente/prescriptor, prescripción,
  vigencia, dispensación parcial/saldos, controles de acceso, minimización,
  privacidad, retención y auditoría.
- Convenios/seguros y Cenabast: reglas verificables de elegibilidad, vigencia,
  coberturas/topes, precios, copago, fuente de datos y tratamiento de errores.
No implementar ni conectar estas funciones con datos reales hasta acordar
proveedores, sandbox, requisitos y revisión profesional. Pide mi decisión antes
de cualquier integración o diseño que implique datos clínicos/regulados.

C. Seguridad y operación
- Revisar autenticación, autorización por recurso, sesiones/tokens, validación
  de API, errores, dependencias, exposición de servicios, auditoría, copias de
  seguridad, restauración y gestión de incidentes.
- Si se agregan archivos: validar tamaño/tipo/contenido, nombre/ruta, malware,
  almacenamiento privado, acceso mínimo, ciclo de vida y auditoría. Hoy no hay
  carga de recetas: no inventar este módulo.
- No añadir pacientes ni datos clínicos innecesarios al MVP comercial.
- Para producción, definir HTTPS, gestión de secretos, cifrado respaldos,
  monitoreo, alertas, recuperación, RPO/RTO, capacidad y disponibilidad con
  valores aprobados. Medir antes de declarar SLA o rendimiento.

D. Despliegue AWS prometido, todavía pendiente
- Primero elaborar arquitectura, matriz de servicios, flujo de despliegue,
  seguridad, región, DNS/TLS, base de datos, backups, logs/alertas, rollback,
  estimación mensual y riesgos. Comparar opciones solo si aporta valor.
- No ejecutar `aws`, crear cuentas/roles/recursos, publicar datos, abrir puertos
  ni incurrir en costos sin mi aprobación explícita de arquitectura, región y
  presupuesto. No asumir costo cero por Free Tier. No usar ngrok como
  despliegue productivo.
- `start-farmagestion.ps1` ahora inicia solo el backend local; la exposición con
  ngrok requiere el parámetro `-Public`. Si se usa, es una exposición pública
  temporal, no despliegue AWS; no iniciarlo sin autorización.

E. Evaluación 4 y presentación en equipo
- Documentación final precisa y alineada con problema, propuesta de valor,
  diseño, tecnologías, alcance, evidencia y límites.
- Demostración fluida de funciones reales, con entorno preparado y prueba
  integral en DEMO aislada.
- Adherencia normativa descrita sin exagerar; claridad para explicar qué está
  implementado versus pendiente.
- Plan de mantenimiento con responsables reales por asignar/confirmar,
  dedicaciones, frecuencias, herramientas, respaldos, restauración, gestión de
  incidentes y evidencia. El plan existente es una propuesta, no una rutina ya
  ejecutada.
- Presentación que conecte diagnóstico, mejora propuesta, diseño, resultados
  medibles y evolución. Preparar una exposición compartida de 8–10 minutos,
  distribuir las partes entre ambos integrantes según sus contribuciones reales
  y preparar preguntas de defensa sobre arquitectura, decisiones, limitaciones,
  contribuciones personales, pruebas y riesgos.
- Mostrar solo métricas comprobadas. Si se busca medir tiempos, errores o
  mermas, definir método y datos autorizados antes/después; no inventar cifras.

## 6. Seguridad, datos y cambios: límites obligatorios

- Nunca leer en pantalla, copiar, imprimir, registrar ni responder con valores
  de `.env`, tokens, claves, contraseñas o credenciales. Usa `.env.example`
  solo para conocer nombres de variables. No guardes secretos en Git.
- No usar datos de pacientes ni información personal real. Utiliza datos DEMO
  sintéticos sin identificadores reales.
- No ejecutar `prisma migrate reset`, `docker compose down -v`, scripts de
  restauración, borrado de bases, seed sobre base compartida, limpieza Git ni
  acciones destructivas. Primero inspecciona el destino y pide permiso.
- Ejecuta migraciones, seed y pruebas de flujo solamente en una base DEMO
  aislada que no comparta volumen/URL con la base del usuario. Asegura respaldo
  reversible y confirma qué datos se alterarán.
- No afirmar cumplimiento legal o sanitario ni reemplazar asesoría de
  profesionales/autoridades.
- No crear recursos externos, publicar API, generar gastos o cambiar permisos
  cloud sin mi aprobación explícita.
- No inventar entrevistas, BPMN, certificaciones, resultados de negocio,
  contribuciones personales o pruebas.
- No ocultar fallos. Distingue bug de aplicación, prueba defectuosa, ambiente
  faltante y requisito ambiguo; documenta el bloqueo con evidencia.

## 7. Forma de trabajo requerida

1. Lee los README del backend y frontend, instrucciones del repositorio,
   `docs/evaluacion-4/*`, el PDF y el estado de Git. Inspecciona la estructura
   real, scripts y pruebas relevantes; no asumas que este resumen sigue vigente.
2. Antes de editar, envíame un mapa breve: qué existe, qué funciona con
   evidencia, qué está parcial, qué falta y qué decisiones necesito tomar.
   Señala riesgos de datos, integraciones oficiales o costos. Conserva todos
   los cambios actuales, incluidos archivos no rastreados.
3. Prioriza el trabajo en este orden: (a) seguridad y reproducibilidad de la
   DEMO, (b) corregir fallos locales comprobables, (c) verificación integral,
   (d) documentación/demostración/rúbrica, (e) plan para integraciones oficiales
   y AWS. Después de compartir el mapa, continúa con los cambios locales seguros
   y no ambiguos; pídeme una decisión solo cuando el trabajo requiera elegir
   entre alternativas de alcance, implique datos compartidos o requiera
   proveedor, revisión normativa, publicación o costos. No empieces estas
   acciones externas sin mi aprobación.
4. Implementa de forma incremental, con cambios quirúrgicos, pruebas enfocadas,
   manejo de errores explícito y actualización de documentación directamente
   afectada. Reutiliza patrones existentes. No agregues complejidad por
   adelantado.
5. Si un requisito de negocio o legal admite distintas interpretaciones,
   detente y pregúntame antes de elegir. Si no puedo responder o no existe
   proveedor/sandbox, deja la integración en estado bloqueado y prepara una
   especificación, no una falsa implementación.
6. Valida en el entorno aislado: backend (`npm test`, `npm run build`,
   `npm run prisma:validate`), frontend (`npm test`, `npm run build`,
   `npm run lint`) y pruebas de integración/demo que existan. Ejecuta los
   comandos necesarios desde sus carpetas correctas. No presentes pruebas
   saltadas como aprobadas.
7. Para checkout, inventario o vencimientos, crea/usa una base DEMO aislada.
   Verifica compra/recepción → lote/ubicación → venta FEFO desde bodega/vitrina
   → comprobante interno → movimiento/auditoría → reporte; verifica también
   alertas amarillas, baja roja y rechazo de venta vencida. No uses la base
   compartida; anota datos sintéticos y limpieza segura.
8. Revisa que presentación, guion, documentación final, matriz de rúbrica y
   plan de mantenimiento coincidan con la versión final del código. No cambies
   cifras históricas sin regenerar evidencia.
9. AWS e integraciones oficiales siguen siendo fases separadas. Si las solicito,
   prepara diseño y estimación; espera aprobación antes de conectarte, desplegar
   o escribir credenciales.
10. Al finalizar, entrégame: resumen de cambios, lista de archivos, comandos y
    resultados exactos, pasos para iniciar la demo, recorrido de presentación,
    límites aún pendientes, decisiones que necesito tomar y cualquier riesgo.
    No hagas commit ni publiques nada sin pedírtelo.

## 8. Instrucciones locales de referencia

Consulta los README y `.env.example` actuales antes de ejecutar. A grandes
rasgos, el flujo documentado usa PostgreSQL local; luego instala dependencias,
genera cliente Prisma y aplica migraciones/seed únicamente a una base DEMO que
se haya confirmado aislada. El `docker compose up -d postgres` de la raíz
reutiliza un volumen persistente: antes de ejecutarlo confirma contenedor,
volumen y URL de conexión; si hay duda, detente y pídeme confirmación. Inicia
backend y frontend por separado. Puertos previstos: PostgreSQL 5433, API 3000,
frontend 5173. No copies valores del `.env` al chat. No ejecutes migraciones ni
seed sobre la base compartida.

El health check documentado es `GET /api/health`. El frontend usa
`VITE_API_URL` para apuntar a la API. Revisa configuración real y estado de
servicios antes de afirmar que la aplicación está en funcionamiento.

## 9. Documentos que deben mantenerse coherentes

- `docs/evaluacion-4/documentacion-final.md`: arquitectura, alcance, requisitos,
  flujos, pruebas y límites.
- `docs/evaluacion-4/matriz-rubrica.md`: evidencia y brechas por criterio.
- `docs/evaluacion-4/guion-presentacion.md`: presentación y defensa compartida
  por ambos integrantes.
- `docs/evaluacion-4/presentacion.html`: material visual, consistente con el
  guion y el estado real.
- `docs/evaluacion-4/plan-mantencion.md`: roles, frecuencias, costos/recursos,
  respaldos y respuesta a incidentes, distinguiendo propuesta de operación real.

La prioridad es una entrega honesta, segura y demostrable. Si una capacidad
oficial no puede completarse de manera real y verificable, explica el motivo,
deja criterios y dependencias para una fase futura y no la marques como
terminada.
````
