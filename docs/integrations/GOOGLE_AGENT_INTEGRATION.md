# Integración de agente Google: decisión técnica (2026-11-14)

Estado: VALIDATION_PENDING / READY_FOR_CASES=false

## Hallazgo de disponibilidad
Según https://jules.google/docs/changelog/ (29-10-2026), Jules pasa a solo lectura después del 11-11-2026 y termina el 31-12-2026. No se debe crear una integración nueva basada en Jules.

## Alternativa propuesta
Evaluar Google Antigravity como agente de programación en un entorno aislado. La selección del producto no acredita instalación, acceso a cuenta, ejecución ni integración. EGM permanece como evaluación independiente: docs/integrations/EGM_EVALUATION.md.

## Procedimiento de habilitación
1. Verificar documentación oficial vigente, distribución, versión y método de autenticación de Antigravity.
2. Solicitar al titular la conexión/autenticación necesaria en el entorno elegido; no almacenar tokens en GitHub.
3. Limitar acceso exclusivamente a ALDO5412/FABLE-RAZONA y la rama feature/egm-isolated-evaluation; denegar otros repositorios y entornos productivos.
4. Preparar entorno efímero con copia sintética y sin secretos; auditar permisos, herramientas, acciones de terminal y acceso de red.
5. Ejecutar pruebas no destructivas: npm ci, npm run check, npm test y dry-run si procede; registrar resultados.
6. Evaluar EGM con versión fijada y revisión de subagentes independientes; conservar logs, hashes y trazabilidad.
7. Proponer cambios únicamente mediante rama de trabajo aislada y PR Draft; exigir Human Gate para cualquier paso adicional.

## Prohibiciones
Sin merge, deploy, cambios en main, migraciones, credenciales de producción, expedientes reales o modificaciones a otros proyectos FABLE. Mantener VALIDATION_PENDING y READY_FOR_CASES=false.

## Evidencia
[V] Cambio de estado de Jules documentado por Google.
[V] Documento de preparación agregado al repositorio.
[ND] Antigravity conectado, instalado o ejecutado.
[ND] Pruebas EGM y pruebas E2E ejecutadas.
