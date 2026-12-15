# Libro ISP: estado, brechas y alcance propuesto

> **Estado:** el sistema implementa un **Libro ISP interno ampliado (Opción B)**
> con folio correlativo (`ISP-000001`), saldos por producto (anterior, entrada,
> salida y saldo resultante) y captura mínima de receta/prescriptor/quien retira
> en ventas con receta retenida. **No envía información al ISP** ni reemplaza una
> integración o libro oficial certificado por el organismo.
>
> Este documento separa lo verificado en el repositorio de lo que exige un libro
> oficial. La norma, el formato y el canal vigentes deben confirmarse con el ISP
> y con revisión legal o farmacéutica antes de implementar.

## 1. Qué existe hoy y está verificado

| Elemento | Implementación actual |
| --- | --- |
| Modelos | `ControlledDrugRecord`, `Prescription` y `PrescriptionItem` en `backend/prisma/schema.prisma` |
| Folio y saldos | Cálculo cronológico en `controlled.ledger.ts`: `folioCode` (`ISP-000001`), `previousBalance`, `entryQuantity`, `exitQuantity`, `resultingBalance` |
| Datos | `recordNumber`, `folioCode`, `movementType`, `status`, producto, lote, venta, cantidad, saldos, motivo, usuario validador, `prescription` (`code`, `format`, `patientRut`, `patientName`, `prescriberName`, `prescriberRut`, `prescriberLicense`), `occurredAt` |
| Tipos de movimiento | `PURCHASE_RECEIPT`, `DISPENSATION`, `RETURN`, `ADJUSTMENT_IN`, `ADJUSTMENT_OUT`, `DESTRUCTION` |
| Origen | Se alimenta desde ventas con receta retenida (POS), anulaciones y recepción de compras |
| Inmutabilidad | Trigger PostgreSQL que bloquea `UPDATE` y `DELETE` sobre `controlled_drug_records` |
| API | `GET /api/controlled-drugs` (permiso `controlled.read`) y `POST /api/sales/checkout` con objeto `prescription` |
| Interfaz | Ruta `/controlled` (**Libro ISP (Controlados)**) y modal de checkout en `/pos`, con aviso visible de que es un libro interno |
| Exportación | Reporte Excel y PDF del Libro ISP en `/api/reports/controlled.xlsx` y `.pdf` |
| Pacientes | Venta directa sin módulo de pacientes: solo captura datos mínimos de quien retira/paciente y prescriptor en la receta |

La prueba E2E aislada cubre la generación de registros por venta con receta
retenida, la recepción de controlados, las alertas y la inmutabilidad. El ensayo
de restauración confirmó que los triggers append-only se conservan.

## 2. Qué exige normalmente un libro oficial (a confirmar)

Un libro de controlados suele requerir, además de producto, lote y cantidad:

1. Identificación del establecimiento y del libro (folio, año, responsable).
2. Fecha y hora de cada movimiento, con numeración correlativa.
3. Saldo anterior, entrada, salida y saldo resultante por producto.
4. Número, fecha y tipo de receta; condición de venta.
5. Nombre y RUT del paciente; nombre, RUT y registro del prescriptor.
6. Nombre y RUT del químico farmacéutico que dispensa o valida.
7. Movimientos de devolución, ajuste, destrucción o baja, con motivo.
8. Cierre mensual, firmas o constancia del responsable.
9. Formato de presentación o envío oficial, y política de conservación.
10. Control de acceso, respaldo y trazabilidad de consultas y exportaciones.

Esta lista es una referencia funcional, **no una transcripción normativa**. El
formato exacto, los campos obligatorios, el canal (impreso, digital o
interoperable) y los plazos deben obtenerse de la fuente oficial vigente.

## 3. Brechas frente a un libro oficial

| Brecha | Estado actual | Riesgo si se omite |
| --- | --- | --- |
| Datos del paciente y prescriptor | No se capturan | El registro no permite reconstruir una dispensación sujeta a receta retenida |
| Número y vigencia de receta | No se registran ni validan | No hay control de saldo ni de condición legal de la receta |
| Folio y cierre por establecimiento | Solo existe `recordNumber` interno | No hay correlativo oficial ni cierre mensual |
| Saldos por producto | Se derivan de movimientos, sin saldo oficial por libro | No se puede conciliar contra el libro del establecimiento |
| Formato oficial | No definido | Cualquier PDF/Excel actual es solo interno |
| Firma o validación del responsable | Autorización interna por contraseña | No equivale a firma del libro oficial |
| Conservación y retención | No hay política implementada | No se puede afirmar cumplimiento de plazos |
| Integración o envío al ISP | No existe | No hay acuse, validación ni interoperabilidad oficial |
| Exportación auditada | La exportación existe; no se midió un flujo formal de autorización | Falta trazabilidad específica de quién exporta y para qué |

## 4. Hallazgo técnico: tablas de recetas reservadas (corregido)

La migración `20261215154827_add_agreements_prescriptions_patients` creó:

- `patients`
- `prescriptions`
- `prescription_items`
- columnas `patientId` y `prescriptionId` en `sales`
- columna `prescriptionId` en `controlled_drug_records`
- los enums `PrescriptionFormat` y `PrescriptionStatus`

Inicialmente, `backend/prisma/schema.prisma` no declaraba esos modelos ni
columnas, aunque la base DEMO ya tenía la migración aplicada. Eso producía un
desajuste: `prisma migrate diff` proponía eliminar las tablas y columnas.

En esta revisión se alineó `schema.prisma` con la migración. Los modelos
`Patient`, `Prescription` y `PrescriptionItem`, sus relaciones y enums quedan
marcados como **reservados**. Verificación:

- `prisma validate`: correcto.
- `prisma migrate diff` contra la base DEMO: migración vacía.
- `prisma generate`: correcto.

Estas estructuras **no tienen API, pantalla ni flujo activo**, no se usan en el
seed y no deben presentarse como gestión de recetas implementada. Antes de
activarlas hay que definir acceso, minimización, retención y revisión normativa.
**No se debe ejecutar `prisma migrate reset` ni borrar tablas sin aprobación.**

## 5. Opciones de alcance

### Opción A. Mantener el registro interno (recomendada para la entrega actual)

- Conservar el libro interno actual, inmutable y sin datos personales.
- Mantener el aviso en pantalla y en los PDF/Excel: no es el libro oficial ISP.
- Usar la exportación solo como apoyo de transcripción o respaldo interno.
- Documentar la brecha y no afirmar cumplimiento.

**Ventaja:** no incorpora datos sensibles ni promete una integración que no
existe. **Límite:** no satisface un requisito de libro oficial.

### Opción B. Libro interno ampliado con receta y paciente

- Activar `patients`, `prescriptions` y `prescription_items` en Prisma.
- Registrar paciente, prescriptor, receta, folio y saldos.
- Agregar controles de acceso, minimización, retención y auditoría de consultas.
- Mantener la etiqueta de “interno” hasta validar el formato oficial.

**Ventaja:** prepara la información que un libro oficial necesitaría.
**Límite:** sigue sin ser oficial y aumenta el riesgo y las obligaciones de
privacidad. Requiere autorización expresa y revisión de un profesional.

### Opción C. Libro oficial ISP

- Obtener la especificación y el canal oficial vigentes.
- Definir folio, cierre, firmas, retención y formato de envío.
- Implementar validaciones, acuses y pruebas con el organismo o un ambiente
  autorizado.
- Someter el resultado a revisión legal/farmacéutica.

**Estado:** bloqueada hasta contar con la especificación oficial y autorización.
No se debe simular ni inventar el formato.

## 6. Decisiones que se necesitan

1. ¿La entrega exige el libro oficial o solo un registro interno trazable?
2. ¿Cuál es el formato/versión oficial aplicable y dónde está el documento?
3. ¿El libro se lleva impreso, digital o se envía por un canal del ISP?
4. ¿Se autoriza almacenar datos de pacientes y prescriptores? ¿Con qué base de
   retención y control de acceso?
5. ¿Quién firma o valida el cierre: químico farmacéutico, director técnico u otro?
6. ¿Se espera integración automática o solo generación de un archivo para
   revisión y carga manual?

## 7. Criterios de aceptación para una implementación futura

- El formato y los campos se contrastan contra la especificación oficial.
- Cada movimiento tiene folio, fecha, tipo, producto, lote, cantidad y saldo.
- Los datos de receta, paciente y prescriptor se capturan solo si están
  autorizados y con acceso restringido.
- El cierre mensual y las firmas quedan registrados.
- La exportación y la consulta quedan auditadas.
- Existe una política de retención y respaldo probada.
- Se ejecutan pruebas funcionales, de permisos y de restauración.
- La documentación distingue explícitamente “interno” de “oficial”.

## 8. Referencias internas

- [Documentación final](./documentacion-final.md)
- [Demo aislada](./demo-aislada.md)
- [Matriz de rúbrica](./matriz-rubrica.md)
- `backend/src/modules/controlled/`
- `backend/prisma/migrations/20261214212000_controlled_records_append_only/`
- `backend/prisma/migrations/20261215154827_add_agreements_prescriptions_patients/`
