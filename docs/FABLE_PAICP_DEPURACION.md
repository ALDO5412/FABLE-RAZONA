# Depuración de PAICP sin sustituir el núcleo

Base exacta: PR #42, commit `690f02d5ad07a109a001319d177fcb43ad9f7c33`. Esta rama no incorpora experimentos del PR #43 ni altera PR #39 o producción.

## Cambios de arquitectura

- Vocabulario único e inmutable para las filas de evidencia y cronología, compartido por el protocolo de compromisos y custodia. Un solo parser de fecha UTC y de referencias acotadas para evidencia y cronología. Se preservan orden serializado, dominios criptográficos, límites y códigos de error.
- La propagación de revisiones probatorias reutiliza el primer conjunto transitivamente cerrado. Los pendientes anteriores conservan su alcance, pero no fuerzan un segundo recorrido de aristas ya examinadas; se siguen usando vínculos antiguos y nuevos.
- La reconciliación compara una vez cada ficha identificada en la unión de revisiones y mantiene el cotejo de sus páginas. Sigue señalando altas, ausencias, cambios y referencias pendientes; no altera ni elimina revisiones.

No se unificaron controles que parecen similares pero certifican cosas distintas. La validación de custodia, vinculación, cobertura, segregación de expedientes, memoria y revisión independiente D06 conservan sus responsabilidades. No se cambió `service.ts`, SQL, bindings, rutas, configuración de despliegue ni datos.

## Evidencia

Node 24.22.3: 266 pruebas aprobadas en la base local y 271 en el candidato, incluidas las integraciones D1 local. `npm run check` aprobado. Comparación diferencial local: 128 revisiones gráficas (hasta 80 nodos) y 128 conciliaciones documentales (distintas altas, bajas, cambios de página y evidencia exculpatoria), 256/256 resultados completos idénticos. Las cinco pruebas nuevas cubren el contrato de filas, reloj UTC, límites de referencias, propagación de pendientes y deduplicación de fichas.

El cambio elimina trabajo por construcción. No se acredita aceleración global en producción con tiempos de pruebas concurrentes.

## Reversión y límites

No requiere migración. Basta cerrar el PR sin fusionarlo o revertir su commit en la rama. No autoriza borrar otras ramas, evidencias o revisiones históricas. No promueve ningún indicador READY_FOR_CASES ni certifica integraciones remotas.
