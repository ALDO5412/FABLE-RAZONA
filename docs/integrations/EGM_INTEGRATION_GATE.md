# EGM integration gate — FABLE RAZONA
Fecha: 2026-11-14
Estado: VALIDATION_PENDING / READY_FOR_CASES=false

## Alcance
Integración documental y preflight manual exclusivamente en `feature/egm-isolated-evaluation`.
No es integración al runtime ni acreditación de instalación de Codex.

## Fuente upstream
https://github.com/google/elephant-goldfish-model
Codex CLI: `codex plugin marketplace add google/elephant-goldfish-model` y `codex plugin add egm@egm`.
No ejecutar automáticamente estos comandos en CI antes de inspección y fijación de versión/commit.

## Gates obligatorios
1. Verificar upstream, versión/commit, manifiestos, permisos y dependencias.
2. Inspeccionar cadena de suministro; fijar hash/commit y política de actualización.
3. Instalar en contenedor efímero sin secretos, datos reales ni credenciales de Cloudflare/Drive.
4. Verificar disponibilidad de skills Codex y subagentes de contexto fresco.
5. Ejecutar bootstrap, review y drift-report solo sobre copia sintética.
6. Adjuntar logs, comandos, versiones, hashes, fecha y resultado verificable.
7. Obtener aprobación humana antes de cualquier integración adicional.

## Restricciones
- No merge a main ni cambios en main.
- No deploy ni migraciones; no acceso a expedientes reales.
- Sin permisos de escritura a recursos de producción.
- No compartir secretos con modelos o dependencias.
- Aislamiento de FABLE-Administrativo, FABLE CIA, FABLE CIVIL, CIVIUM y FABLE HIPÓDROMO.
- Conservar VALIDATION_PENDING y READY_FOR_CASES=false.

## Evidencia actual
[V] Rama y documentación en GitHub.
[ND] Instalación EGM, integridad del paquete, subagentes, pruebas E2E.
[S] Workflow de preflight agregado; ejecución aún no acreditada.
