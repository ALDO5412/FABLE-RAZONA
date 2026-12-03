# Auditoría OpenJarvis / FABLE RAZONA — 2026-11-14

Estado: VALIDATION_PENDING; READY_FOR_CASES=false. Alcance: revisión estática parcial, sin ejecución de pruebas ni expedientes reales. Esta rama NO integra OpenJarvis.

## Evidencia [V]
- FABLE RAZONA README exige aislamiento por expediente, autorización servidor, mínimo privilegio, Human Gate y auditoría.
- OpenJarvis `src/openjarvis/security/guardrails.py`: `GuardrailsEngine` usa `RedactionMode.WARN` como valor por defecto; `stream()` emite tokens antes del escaneo final.
- OpenJarvis `src/openjarvis/sandbox/runner.py`: `ContainerRunner` configura `--network none` y montajes `:ro`; no equivale a demostrar aislamiento total.
- OpenJarvis `src/openjarvis/sandbox/mount_security.py`: `validate_mount()` normaliza rutas mediante `Path.resolve()`, pero `validate_mounts()` (usada por `ContainerRunner._validate_mounts()`) comprueba cadenas sin la misma normalización visible en el fragmento revisado. Requiere inspección completa y prueba de symlinks.
- OpenJarvis `src/openjarvis/security/audit.py`: auditoría SQLite con hashes encadenados; no se acreditó almacenamiento externo inmutable.
- PR #34 de FABLE RAZONA contiene seis archivos del módulo Administrativo; queda fuera del alcance de cambios.

## Riesgos [I] y gates
1. P0: prevenir filtración de respuestas en streaming. Gate: pruebas de salida con secretos sintéticos sin emisión de tokens sensibles.
2. P0: revisar canonicalización de montajes y enlaces simbólicos. Gate: rutas externas a allowlist rechazadas, incluyendo symlinks y traversal.
3. P0: ejecución de herramientas solo en sandbox aislado y sin red, sin shell anfitrión. Gate: pruebas negativas de permisos.
4. P0: control de acceso por expediente en servidor, denegación por defecto. Gate: E2E multiusuario y multiexpediente.
5. P1: auditoría íntegra y cifrado de persistencia. Gate: integridad, recuperación, rechazo de clave incorrecta, ausencia de texto plano.
6. P1: verificación de fuentes jurídicas y Human Gate. Gate: citas trazables y actos de alto impacto bloqueados sin aprobación humana.

## Estado de verificación
[V] Archivos leídos: README de FABLE, guardrails.py, runner.py, audit.py y fragmentos de mount_security.py.
[ND] No se ejecutaron pruebas, no se inspeccionó exhaustivamente el repositorio ni se verificó runtime.
[ND] Compatibilidad funcional y seguridad integral no acreditadas.
Decisión: NO MERGE, NO DEPLOY, NO EXPEDIENTES REALES.
