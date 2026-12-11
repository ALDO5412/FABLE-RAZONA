# PAICP: relaciones probatorias y revisión selectiva

Extensión interna y sintética, en el mismo MEMORY_V2. Captura nodos por identificadores de prueba, tipo, huella y vínculos tipificados dentro de una revisión de un caso. Los enlaces indican fuente, apoyo, refutación, calificación, derivación o base jurídica. No almacenan texto probatorio ni certifican que la fuente sea verdadera. Un hecho, indicio, hipótesis y conclusión conservan su tipo para el mismo identificador; cambiarlo exige un registro nuevo y revisión, no una reclasificación silenciosa. No se añaden rutas, tablas, motores ni despliegues.

Al cambiar una huella o un vínculo, el alcance afectado se obtiene en las relaciones de la versión anterior **y** de la nueva. Retirar un descargo del conjunto nuevo no impide detectar qué conclusiones dependían de él. Se informa por separado el impacto nuevo y las revisiones pendientes arrastradas. No se borra la versión histórica, no se reusa un identificador retirado, ni se dan por resueltas revisiones previas. Pendiente de revisión no significa falso ni culpable.

El grafo usa la misma persistencia cifrada, permisos, CAS, recibos y recuperación de revisiones. Duplicados, ciclos, dependencias faltantes, enlaces con tipo incompatible y cambios de caso se rechazan. Límite 80 nodos, 12 vínculos por nodo y límite por registro de MEMORY_V2. Este no es un índice integral ni una implementación operativa para las 1.130 fojas; faltan vinculación probatoria auténtica al original, consolidación de gran escala, análisis aprobados, D06 independiente y aceptación. Ninguna bandera cambia.

## Reproducir

    npx tsc --noEmit false --outDir .test-build
    node --test tests/paicp-*.test.mjs tests/memory-v2-facturas*.test.mjs tests/memory-v2-evidence-reconciliation.test.mjs

14 pruebas nuevas (13 de contrato y una integrada con D1 local/workerd); 266 pruebas Node en conjunto con Facturas, todas aprobadas localmente. La prueba de integración conserva la hipótesis sin promoverla a hecho, relee dos revisiones tras reiniciar, verifica reintento y prueba denegación para quien no tiene permiso. SHA-256 del registro: 52d4435142c408b7ae082a6d6a9f099b139df49e9486fcf99a917fff1aa777e1.

Antes de implementar se verificó que [CI de custodia](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/48444905691) y [CI de Facturas](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/48445856660) concluyeron con éxito. Se mantuvo intacto PR39, D06 remoto y producción. No se abrió ni trasladó el expediente reservado durante esta reanudación.
