# Matriz de cierre de Evaluación 4

La rúbrica evalúa software, documentación y desempeño oral. Un archivo o prueba
preparada no garantiza por sí solo un puntaje; la evaluación final corresponde
al docente. El cotejo con el informe técnico inicial muestra que el MVP actual
es una entrega parcial respecto de la propuesta completa, no una realización
integral de todos sus requisitos.

## Brecha entre el informe y el MVP

| Promesa del informe | Evidencia actual | Estado |
| --- | --- | --- |
| POS, roles, catálogo, compras, lotes, bodega/vitrina y FEFO | Flujos y pruebas locales; venta desde bodega cubierta por prueba de servicio. | Implementado parcialmente según el alcance original. |
| Alertas FEFO/vencimiento | Amarillo dentro de 30 días; vencidos en rojo, bloqueados y dados de baja automáticamente. | Implementado localmente; demostrar con lotes de prueba aislados. |
| SII/DTE y Cenabast | No hay envío al SII ni integración/validación con Cenabast. | Pendiente. |
| Convenios Isapre/seguros | Módulo interno con reglas por producto/categoría, requisito de RUT y topes por venta/mes; no valida elegibilidad, copago, precio máximo ni se integra con Isapre. Las tasas configuradas no acreditan contratos vigentes. | Parcial; no es integración externa. |
| Recetas y saldos | Autorización interna por contraseña para receta retenida; no se valida paciente, prescriptor, vigencia ni saldo. | Pendiente como gestión clínica. |
| Libro ISP inmutable | Registro interno de movimientos, no conectado al ISP y sin datos del paciente. Brechas y opciones en [libro-isp.md](./libro-isp.md). | Parcial; no es el libro oficial. |
| Reportes PDF/Excel | Excel y PDF de ventas, inventario, compras, caja, controlados y bajas; no se probaron todas las combinaciones de filtros y formatos. | Implementado localmente; validar cada formato antes de afirmar cobertura total. |
| AWS/GCP, disponibilidad 24/7, respuesta menor a 3 s y cifrado AES-256 | Entorno local; no hay medición o despliegue que acredite esos requisitos. | Pendiente/no verificado. |

El informe propone una Fase 1 con DTE e ISP oficial y una Fase 2 con convenios,
saldos de recetas, Cenabast y exportaciones. Esas fases describen la propuesta
original; no deben narrarse como capacidades actuales del MVP.

| Criterio | Evidencia actual | Estado honesto | Falta para cerrar |
| --- | --- | --- | --- |
| 4.1.1.1 Documentación final | [Documentación final](./documentacion-final.md) alinea el diagnóstico y la propuesta del informe con el alcance real, brechas y evidencia. | Documentada con límites explícitos; falta aprobación del equipo/docente. | Confirmar alcance de entrega y que la documentación sea consistente con la versión que se presentará. |
| 4.1.2.2 Funcionalidad y características | 37/37 pruebas backend, 12/12 frontend, 62/62 verificaciones E2E de API y 1/1 venta/anulación automatizada en Chromium (Playwright) sobre una base DEMO aislada (compra, recepción, FEFO multi-lote, caja, POS, receta retenida, auditoría, reportes, vencimientos y anulación). 12 rutas cargadas sin error visible. | MVP local funcional en varias áreas, pero parcial frente al alcance original; el checkout se verificó por API y por una prueba automatizada de navegador, no con una demo manual ni en varios navegadores. | Si se exige, repetir la demo manual en Chromium sobre la base aislada; presentar solo funciones reales y separar brechas SII, ISP, recetas, convenios y nube. |
| 4.1.2.3 Normativa, estándares y claridad | Autenticación, permisos, auditoría y trazabilidad interna; el informe inicial especifica requisitos sanitarios y tributarios que no están integrados. | No se puede afirmar cumplimiento regulatorio completo. | Aclarar límites; cualquier implementación oficial requiere revisión profesional y pruebas con servicios autorizados. |
| 4.1.4.4 Plan de mantención | [Plan propuesto](./plan-mantencion.md) define roles, frecuencias, respaldos, pruebas e incidentes. | Plan documentado, aún no operacionalizado. | Asignar responsables reales, aprobar frecuencias/costos y registrar ejecución de al menos una revisión. |
| 4.1.3.5 Presentación | [Presentación visual](./presentacion.html) y [guion](./guion-presentacion.md) distinguen el compromiso inicial del MVP. | Material disponible; el desempeño depende del ensayo. | Revisar en proyector, ensayar exposición individual y preparar una explicación breve de las brechas. |
| 4.1.3.6 Presentación de resultados | Métricas técnicas reproducibles: 37/37 pruebas backend, 12/12 frontend, 62/62 verificaciones E2E de API, 1/1 flujo de navegador, builds, lint, health y ensayo de restauración en base aislada. | Evidencia técnica; no hay impacto de negocio medido. | Si se afirma mejora de tiempos/errores, medir antes/después con datos reales autorizados; no inventar resultados. |
| 4.1.3.7 Exposición oral | Guion individual con secuencia de demo y tiempos sugeridos. | Preparación disponible; desempeño oral no verificable por el repositorio. | Ensayar con cronómetro, verificar audio/pantalla y preparar respuestas a preguntas. |
| 4.1.3.8 Defensa y estructura | Preguntas frecuentes sobre arquitectura, FEFO, permisos, límites e implementación. | Argumentos base; contribución individual debe expresarse con honestidad. | Practicar decisiones técnicas, limitaciones, trabajo individual y respuestas críticas con evidencia. |

## Bloqueos externos o de alcance

- AWS está pospuesto por decisión del usuario hasta cerrar el trabajo local; no
  hay recursos desplegados.
- Integraciones oficiales SII/ISP y gestión clínica de recetas no están
  implementadas. El módulo de convenios es interno (descuento y tope), no una
  integración con Isapre/Cenabast ni un cálculo de copago.
- El PDF original está disponible en esta carpeta y ya se cotejó su contenido
  textual. Una copia editable facilitaría futuras correcciones, pero no es un
  bloqueo para esta revisión.
- No se creó una venta de prueba en la base local compartida. La evidencia E2E
  se generó en un contenedor y volumen PostgreSQL aislados
  (`farmagestion_demo_postgres`, puerto `127.0.0.1:5434`), sin modificar la base
  compartida. El detalle está en [demo-aislada.md](./demo-aislada.md).
