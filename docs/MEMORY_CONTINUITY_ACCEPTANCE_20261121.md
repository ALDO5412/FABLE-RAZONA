# FABLE — Puerta de aceptación de continuidad de memoria (2026-11-21)

Estado: VALIDATION_PENDING. READY_FOR_CASES=false. **Solo datos sintéticos.**

## Hallazgo comprobado
- `main` expone `/api/memory` para configuración de proyecto, no para estados reales de expedientes.
- La rama `fix/fr-mem-fix-001` contiene `memory-guard.ts` y pruebas de aislamiento, pero su propio informe declara que no se ejecutaron contra D1 aislada.
- La prueba `fr-mem-fix-001.test.mjs` importaba `../src/memory-guard.js` aunque el código fuente es TypeScript y el script emite JavaScript a `.test-build`. En esta rama se cambia el import a `../.test-build/memory-guard.js`. La corrección requiere verificación de CI; no se declara PASS.
- `fix/d07-memory-adapter` documenta una demostración local Chat A → reinicio → Chat B con almacenamiento sintético, pero no integración operativa con Drive real ni conversación real de ChatGPT.

## Secuencia requerida, sin omitir pasos
1. Instalar dependencias de forma reproducible: `npm ci`.
2. Ejecutar `npm run check`.
3. Ejecutar `npm test`; documentar resultados, commit y logs originales.
4. Probar en D1 **aislada** y con cuentas/principales sintéticos: esquema, escritura, auditoría atómica, lectura posterior y conflicto de versión.
5. Forzar error en el registro de auditoría y comprobar rollback de la escritura, sin estado huérfano.
6. Probar acceso A001 → B001: denegación antes de consultar contenido ajeno, y auditoría de seguridad apropiada.
7. Simular Chat A (escritura) y Chat B (lectura tras reinicio completo), cotejando exactamente bytes, revisión, hash, identidad y permisos.
8. Repetir con dos escritores concurrentes y operación duplicada; comprobar que no exista sobreescritura silenciosa ni doble aplicación.
9. Comprobar el fail-closed ante D1 ausente, esquema incorrecto, credencial inválida, timeout y almacenamiento no disponible.
10. Verificar que la ruta de producción continúa inhabilitada hasta aprobación humana documentada.

## Criterios de rechazo
- Cualquier prueba P0 sin evidencia reproducible.
- Confusión de estado entre expedientes, entrega de datos sin identidad autorizada o recuperación desde caché no persistente.
- Hash válido sin comprobación de identidad, revisión, permisos y cadena de auditoría.
- Declarar recuperación de conversaciones ChatGPT cuando solo se ha probado una API sintética.

## Regla de despliegue
No fusionar esta rama ni las ramas históricas por el mero hecho de tener código o pruebas locales. Sin despliegue productivo, sin expedientes reales y sin cambiar READY_FOR_CASES=false mientras no haya aceptación P0 documentada.

## Próxima intervención
Ejecutar y revisar CI; después construir la suite D1 aislada y su recibo de lectura tras reinicio, sin reutilizar credenciales ni datos reservados.
