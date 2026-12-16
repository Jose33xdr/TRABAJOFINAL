# Guion para presentación y defensa individual

**Duración sugerida:** 8–10 minutos de exposición y 3–5 minutos de preguntas.  
**Formato:** individual. Expón en primera persona solo las contribuciones que
puedas demostrar; no atribuyas a tu compañero tareas que no confirmó ni ocultes
que el proyecto fue académico y de equipo.

## Diapositivas

1. **Título y propósito**  
   “FarmaGestión: MVP web local para apoyar la operación comercial de una
   farmacia privada.” Aclarar que el informe original especifica una solución
   integral por fases; esta demo presenta el alcance implementado.

2. **Problema del informe**  
   El informe plantea integrar POS, inventario bodega/vitrina, compras,
   productos regulados, recetas y saldos, convenios/Cenabast, DTE y reportes.
   Preséntalo como diagnóstico formulado en el informe, no como medición
   cuantitativa de una farmacia real.

3. **Propuesta de valor realizada**  
   El MVP da visibilidad de productos y stock por lote/ubicación, ayuda a aplicar
   FEFO y alerta sobre vencimientos; también integra ventas, caja y auditoría
   interna. Son capacidades de apoyo: no se ha medido reducción de mermas ni
   tiempos de atención.

4. **Usuarios y arquitectura**  
   Mostrar autenticación y permisos por rol con un ejemplo comprobable. Presentar
   React, API REST en Express/Node.js y PostgreSQL/Prisma; indicar que la
   arquitectura actual es modular y se ejecuta localmente, no en AWS.

5. **Flujo de inventario**  
   Recepción de compra → lote y vencimiento → ubicación → stock FEFO. Explicar
   la alerta amarilla (hasta 30 días) y la roja (vencido y dado de baja).

6. **Demostración POS**  
   Iniciar sesión, abrir caja (si está cerrada), buscar un producto preparado
   para prueba, revisar condición de venta, ingresar descuento manual si
   corresponde, seleccionar medio de pago y confirmar una venta en una base
   aislada. Mostrar el comprobante interno y el movimiento de stock. No llamar
   DTE oficial a este comprobante.

7. **Reportes y trazabilidad**  
   Mostrar un reporte PDF de ventas y exportaciones Excel disponibles. Mostrar
   también la bitácora/registro interno de productos controlados y explicar que
   no se conecta con el ISP ni sustituye su libro oficial.

8. **Resultados verificables**  
   Backend 37/37 pruebas, frontend 12/12, 62/62 verificaciones E2E de API y
   1/1 venta/anulación automatizada en Chromium (Playwright) sobre una base DEMO
   aislada. Separar evidencia técnica de impacto de negocio: no se ha medido
   mejora de tiempo o reducción de errores.

9. **Brecha frente al informe inicial**  
   DTE/SII, ISP oficial, recetas con saldo, integración con Isapre/Cenabast y AWS
   están pendientes. El sistema incluye un catálogo referencial de convenios y
   aplica la tasa configurada al total de venta; las tasas parten en 0% y no se
   valida afiliación ni copago. El informe proponía DTE e ISP en la Fase 1;
   convenios, saldos, Cenabast y exportaciones en la Fase 2. Reconocer esta
   diferencia sin presentar lo pendiente como función disponible.

10. **Mantenimiento**  
    Resumir responsables, control diario de alertas, revisión semanal, pruebas
    por versión, respaldos y restauración trimestral. Presentarlo como plan
    propuesto, no como rutina ya ejecutada.

11. **Cierre y evolución**  
    “El MVP valida localmente flujos comerciales e inventario; la integración
    normativa y el despliegue cloud requieren una fase separada, proveedores y
    revisión competente.” Cerrar con el principal aprendizaje y una pregunta
    para el evaluador.

## Recorrido de demo

1. Abrir la aplicación en `http://localhost:5173` y autenticar con la cuenta
   local habilitada.
2. Mostrar el dashboard y cifras como foto del entorno DEMO, no como métricas
   universales.
3. Entrar a Productos y mostrar tipo/categoría.
4. Entrar a Inventario y mostrar stock por lote, Bodega/Vitrina y alertas rojas
   y amarillas.
5. Entrar a POS, añadir un producto de prueba en una base aislada y explicar
   FEFO, condición de venta y descuento manual.
6. Confirmar una venta solo en esa base aislada. La venta y una eventual
   anulación quedan como historial y auditoría; no hacerlo en la base local
   compartida sin autorización. La venta y la anulación ya están cubiertas por
   una prueba automatizada de Chromium (Playwright, 1/1); no se grabó una demo
   manual ni se probaron otros navegadores.
7. Mostrar un PDF de ventas, una exportación Excel y el registro interno de
   controlados. Cerrar explicando límites SII/ISP/AWS.

Antes de una exposición, comprobar salud de API y base de datos, sesión de caja,
datos de prueba y disponibilidad de las pantallas. No ejecutar el flujo contra
datos reales ni en la base local compartida.

## Preguntas probables y respuestas honestas

**¿El comprobante sirve ante el SII?**  
No. El comprobante es de uso interno; el sistema no emite DTE ni está conectado
al SII.

**¿El libro de controlados es el registro oficial ISP?**  
No. Es trazabilidad interna, sin datos de paciente ni receta. No debe
presentarse como envío, validación o integración oficial. El detalle de brechas
y de lo que falta para un libro oficial está en
[libro-isp.md](./libro-isp.md).

**¿Qué parte de la propuesta inicial está implementada?**  
El MVP local cubre catálogo, compras, inventario por lote/ubicación, POS, caja,
FEFO, alertas y reportes internos. El informe también proponía DTE/SII e ISP
oficial en la Fase 1; esas integraciones siguen pendientes.

**¿El sistema valida una receta y su saldo?**  
No. Para una condición de receta retenida pide una autorización interna; no
registra paciente/prescriptor ni valida vigencia o saldo. Esa capacidad requiere
un diseño y una revisión normativa aparte.

**¿Los descuentos corresponden a convenios Isapre o Cenabast?**  
El catálogo permite administrar reglas por producto o categoría y topes
mensuales por RUT. Las tasas iniciales son configuración interna solicitada,
no una confirmación de acuerdos vigentes. No valida afiliación, copago ni
precio máximo, y no se conecta con Isapre, seguros o Cenabast; no debe
presentarse como liquidación de beneficios externos.

**¿Cómo evita vender un producto vencido?**  
El backend procesa lotes vencidos, los bloquea y deja el stock en cero antes de
consultar inventario o cerrar una venta. La asignación FEFO considera lotes
vigentes.

**¿Qué pasa si se anula una venta cuyo lote ya venció?**  
La venta se anula, pero las unidades no reingresan al stock vendible: se registra
la baja con movimiento `EXPIRED` y el lote bloqueado permanece en cero. Esa
regresión está cubierta por una prueba unitaria y por el flujo E2E aislado.

**¿Se puede vender stock que está en Bodega?**  
Sí, desde ubicaciones activas incluidas en la asignación FEFO. La prueba de
servicio comprueba que la venta descuenta y registra el movimiento en Bodega.

**¿Qué resultados se lograron?**  
Se verificaron 37/37 pruebas backend, 12/12 frontend, 62/62 verificaciones E2E
de API y 1/1 venta/anulación automatizada en Chromium (Playwright) sobre base
aislada, además de compilación y lint. No se levantó una medición antes/después
del proceso comercial; no se afirmará una reducción porcentual sin medirla.

**¿Está en AWS o listo para producción?**  
No. La demostración es local. AWS se pospuso hasta definir arquitectura,
presupuesto y región. Para producción faltan pruebas, operación, respaldos y
revisiones adicionales.

## Nota de preparación

Ensayar la transición entre el alcance amplio del informe y el MVP local.
Separar con claridad lo implementado, lo parcialmente cubierto y lo pendiente.
No afirmar cumplimiento legal, resultados comerciales, entrevistas o trabajo
individual que no se puedan respaldar con evidencia.
