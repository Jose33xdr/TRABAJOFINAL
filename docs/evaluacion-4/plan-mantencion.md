# Plan de mantenimiento propuesto

Este plan es una propuesta para sostener el MVP. Las tareas marcadas no están
automatizadas ni se consideran ya operativas hasta que el responsable las
implemente y registre.

## Roles y dedicación sugerida

| Rol | Responsabilidad | Dedicación de referencia |
| --- | --- | ---: |
| Responsable funcional de farmacia | Revisar productos, condiciones de venta, stock, vencimientos y cambios operativos. | 1 h semanal |
| Responsable técnico | Revisar errores, dependencias, cambios de aplicación y despliegues. | 4 h semanal |
| QA / usuario de prueba | Ejecutar regresión de compras, inventario, caja y venta antes de cada versión. | 2 h por versión |
| Responsable de datos/infraestructura | Verificar respaldos, acceso, capacidad y restauraciones. Puede ser el responsable técnico en el MVP. | 2 h mensual |

En un equipo pequeño, una persona puede asumir más de un rol; no debe omitirse la
separación entre aprobación funcional y cambio técnico para modificaciones
críticas.

## Línea base verificada (diciembre de 2026)

- Backend: 37/37 pruebas, compilación y `prisma validate` correctos.
- Frontend: 12/12 pruebas, compilación y lint correctos.
- Flujo E2E de API en base DEMO aislada: 62/62 verificaciones.
- Venta y anulación en Chromium (Playwright): 1/1.
- Ensayo de respaldo y restauración: 8 tablas coincidentes y 4 triggers.
- La regresión de anulación con lote vencido debe mantenerse en la suite.
- Los umbrales de cobertura son un piso de regresión, no una meta de calidad:
  backend 20/13/16/20 y frontend 31/26/34/34 sobre `src/lib`.

Estos valores son una foto del repositorio, no una garantía permanente: deben
repetirse antes de cada entrega o cambio. El procedimiento está en
[demo-aislada.md](./demo-aislada.md).

## Calendario preventivo

| Frecuencia | Actividad | Evidencia |
| --- | --- | --- |
| Diaria, durante operación | Comprobar `/api/health`, conectividad con PostgreSQL y errores de inicio. | Registro de disponibilidad/incidentes. |
| Diaria | Revisar alertas rojas y bajas automáticas; escalar diferencias de stock. | Alertas revisadas y movimientos de baja. |
| Semanal | Revisar alertas amarillas, stock crítico y lotes; revisar usuarios activos y cambios de acceso. | Lista de revisión firmada por responsable funcional. |
| Antes de cada versión | Ejecutar pruebas backend/frontend, build, lint y revisión de cambios. | Salida del pipeline o reporte fechado. |
| Mensual | Revisar versiones de dependencias, vulnerabilidades, logs, espacio y configuración. | Registro de hallazgos y decisiones de actualización. |
| Mensual | Generar respaldo cifrado de la base y comprobar que el archivo se pueda leer. | Fecha, responsable y resultado del respaldo. |
| Trimestral | Restaurar un respaldo en un entorno separado y verificar login, catálogo, inventario y reportes. | Acta de prueba de restauración. |
| Trimestral | Revisar permisos y cuentas; retirar accesos que ya no se necesitan. | Matriz de usuarios/permisos aprobada. |
| Anual o ante cambio normativo | Revisar alcance y requisitos con responsable de farmacia y asesoría competente. | Registro de revisión; no reemplaza certificación legal. |

## Respaldo y recuperación

Para una futura operación alojada:

1. Programar respaldos cifrados de PostgreSQL, como mínimo diarios.
2. Mantener retención de 30 días y una copia separada de la cuenta/instancia
   primaria.
3. Restringir acceso a respaldos y nunca incluir secretos en el repositorio.
4. Probar restauración trimestralmente en un entorno aislado.
5. Documentar RPO/RTO, responsables y comunicación de incidentes antes de
   producción; esos valores deben ser aprobados por el dueño del servicio.

En el MVP local, el respaldo y la restauración deben ejecutarse manualmente hasta
que se diseñe y valide una automatización. No asumir que Docker por sí solo es
un respaldo.

## Gestión de cambios y errores

- Toda modificación debe indicar objetivo, archivos afectados, pruebas y
  posibilidad de reversa.
- Antes de liberar: respaldo verificado, pruebas automatizadas aprobadas y
  smoke test de login, productos, inventario, POS y reportes.
- Liberar primero en DEMO/staging. No probar cambios directamente sobre datos
  de operación real.
- Ante un fallo: detener cambios, registrar síntoma/alcance/hora, proteger la
  evidencia, restaurar la versión anterior o el respaldo aprobado y verificar
  el servicio.
- Los errores de baja de vencimientos, inventario o autenticación son prioridad
  alta y requieren confirmación funcional antes de reabrir la operación.

## Herramientas y costos

- Git para versionado y revisión de cambios.
- npm scripts del proyecto para pruebas, compilación y lint.
- PostgreSQL/Prisma para consultas y migraciones controladas.
- Registro de tareas/incidentes aprobado por el equipo.
- Si se despliega a AWS: presupuesto y arquitectura aprobados, monitorización,
  respaldos y alertas de costo antes de crear recursos.

El despliegue AWS está pendiente; este plan no afirma que exista monitorización
cloud, backup gestionado ni alta disponibilidad.
