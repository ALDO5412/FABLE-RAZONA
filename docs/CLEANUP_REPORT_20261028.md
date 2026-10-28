# Limpieza y recuperación — 2026-10-28

## Criterio y respaldo previo

Se inspeccionaron los 178 archivos versionados de la base, entrypoints, imports,
scripts npm, workflows, configuración, referencias y hashes iguales. No se borró un
archivo por antigüedad o por nombre. El respaldo previo completo se verificó con
`git bundle verify`: `/workspace/fable-recovery-20261028/before-cleanup.bundle`.
SHA-256: `3306685ad0f7642ec0d56d59d18fd1c08d1d6ab7c0c320eb6b1386a422f43035`.
Este respaldo local contiene historial privado y no se publica como artefacto de CI.

## Archivo versionado eliminado

| Archivo | Acreditación | Sustitución / recuperación |
|---|---|---|
| config/wrangler.staging.example.toml | Ningún import, script npm o workflow lo consume; solo referencias documentales. Entry src/index.ts y ausencia de servicios D06/D07 difieren del staging vigente. Typecheck, suite y dry-run usan la configuración real. | wrangler.staging.toml y GITHUB_STAGING_RUNBOOK.md. Original en 4b1df6686b28aa3509bfb7c040db3f9d23840244 y bundle previo. |

Las referencias fijadas a commits históricos en D08 se mantienen como evidencia de
la propuesta original, sin ejecutar su estrategia. STAGING_SETUP identifica el retiro.
Restauración: `git restore --source=4b1df6686b28aa3509bfb7c040db3f9d23840244 -- config/wrangler.staging.example.toml`.

Cachés Python creados por esta ejecución: retirados de `plugin-candidate/runtime/fable_runtime/__pycache__/`
y `plugin-candidate/tests/__pycache__/`; no estaban versionados. Copia recuperable en
`/workspace/fable-recovery-20261028/generated-python-cache.tar.gz`. Se ignoran en adelante.

## Duplicados conservados con justificación

- tsconfig de ambos Workers privados: mismo contenido, ámbitos de compilación distintos.
- Logs/evidencias de typecheck e instalación iguales: recibos históricos de ejecuciones
  distintas, protegidos por el mandato de conservación.
- deploy/worker.js: artefacto requerido por pruebas y editor Dashboard; se regenera y
  se verifica en CI. No se elimina ni edita manualmente.
- issue_d06_v2.js: alias activo en documentación y pruebas, sin segunda implementación.
- Workflows audit-p0/evidence/validate: disparadores y evidencias diferentes; sin información
  sobre checks obligatorios externos no se acredita que retirarlos sea inocuo.
- plugin-candidate y su history: candidato explícitamente aislado; necesario para Python,
  Docker y pruebas. No se confunde con el plugin instalado ni se promueve.
- Todas las migraciones, incluso los dos archivos 0002: forman parte de la secuencia
  histórica; 0003 corrige duplicación de triggers. No se renumeran migraciones aplicadas.

Escaneo por patrones de tokens GitHub, claves privadas, refresh Google y claves AWS:
cero coincidencias en los archivos versionados examinados. No es una auditoría del
historial completo ni prueba de que no existan otros formatos de secreto. No se leen
valores de GitHub Secrets ni se buscan credenciales en archivos privados.
No se encontraron referencias operativas a FABLE ELÉCTRICO en el árbol revisado.

La lista final y hashes por archivo están en `docs/evidence/repair-20261028/inventory.json`.
