# FASE 4 — Integración remota certificada en staging TEST

Fecha: 2026-10-29. Estado: **Validado Remotamente**, limitado a la integración
sintética descrita aquí. Producción y expedientes reales no están certificados.

## Ejecución y versión verificadas

- Workflow: [Staging Deploy, run 40963883359, intento 1](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40963883359).
- Resultado real: `completed / success`; job `deploy` 123763310978: `success`.
- Commit ejecutado: [1000e21674a57ec2cc83f4089e9aa8e948d400ad](https://github.com/ALDO5412/FABLE-RAZONA/commit/1000e21674a57ec2cc83f4089e9aa8e948d400ad).
- Rama: `integration/staging-deploy`; inicio 22:11:11 UTC, final 22:14:17 UTC.
- No hubo reintentos: una ejecución, `run_attempt=1`.

Entradas: `maintenance=STAGING_ONLY`, `bootstrap_drive_vault=true`,
`run_d1=true`, `run_recovery=true`, `rotate_receipt_key=false`;
`diagnostics_only=false`, `preflight_only=false`, `d1_schema_only=false`,
`d1_repair_only=false`. No se modificaron secretos de GitHub ni producción.

El workflow no define un job separado llamado `e2e_test`: los despliegues y
el paso «Remote Chat A POST, Chat B GET, direct Docs and receipt verification»
se ejecutaron realmente dentro de `deploy`, ambos con resultado satisfactorio.
Los jobs de diagnóstico fueron omitidos porque se seleccionó integración completa.

## Tres pilares y controles remotos

| Control | Resultado y evidencia |
|---|---|
| Cloudflare Access | PASS: JWT humano verificado; el E2E también rechaza acceso sin identidad. |
| Python | PASS: contexto firmado d06-2 y política compartida; el E2E rechaza peticiones sin verificación D06. |
| Google | PASS: renovación OAuth, identidad y scopes; bootstrap Docs con CAS/readback y vault cifrado. |
| Despliegue staging | PASS: D06 Bridge, D07 Storage y frontal; instalación de secretos por stdin. |
| Drive Chat A → Chat B | PASS: POST y GET remotos, lectura independiente de Docs, firma del recibo y replay idempotente. |
| D01 / D02 | PASS: handler syntheticMemory real con adaptador REST a D1 staging; replay durable, reutilización rechazada, INSERT fraccional/duplicado, REPLACE, revisión repetida, carrera CAS, rollback y claves foráneas. |
| D13 | PASS: pérdida/restauración en clon D1 y fixture KV en namespace nuevo; filas/esquema/12 triggers, bytes, metadata y expiración absoluta verificados; origen sin cambios observados. |

El preflight conjunto aprobó a las 22:12:14 UTC; el E2E Drive a las
22:12:43 UTC; D01/D02 a las 22:12:49 UTC y D13 a las 22:14:11 UTC.
La misma ejecución aprobó instalación desde lockfile, TypeScript, bundle,
auditoría de dependencias, 157 pruebas y tres compilaciones de staging.

Versiones de Workers registradas en la ejecución:

| Worker staging | Version ID |
|---|---|
| fable-razona-d06-staging | 4224b09a-8adb-4a43-8ee5-1b35251d75ac |
| fable-razona-d07-storage-staging | e1962a96-79e2-4fad-824e-6a4a4e31d7de |
| fable-razona-staging | 810aa8f3-b192-4ad8-8517-1bae6cf90a28 |

## Evidencia persistida y comprobada

Artefacto GitHub: `fable-staging-results-40963883359-1`, ID `12936089951`.
Se descargó el ZIP y se contrastó su SHA-256 con el digest devuelto por GitHub:

`ad08c10cd8366d83546cfb0ff7881301584e320714a66214ba88b75b715761a5`

Las copias siguientes conservan exactamente los bytes extraídos del ZIP:

- [Recibo de verificación, hashes individuales y resultados del job](evidence/fase4-40963883359/verification.json).
- [Drive E2E](evidence/fase4-40963883359/drive-e2e.json).
- [D01/D02 D1](evidence/fase4-40963883359/d1.json).
- [D13 recuperación](evidence/fase4-40963883359/recovery.json).
- [Preflight](evidence/fase4-40963883359/step-preflight.json),
  [bootstrap](evidence/fase4-40963883359/step-prepare.json),
  [configuración](evidence/fase4-40963883359/step-configure-secrets.json) y
  [ejecución](evidence/fase4-40963883359/step-execute.json).

Fixture Drive: `TEST-ACTIONS-40963883359-1` / `TEST-STATE`.
La identidad del documento y operación está en el informe E2E; el snapshot
verificado tiene SHA-256
`01bcfdeb74932b02f8ef51ab7fc0dc66cfa2ffbdea5614190442cae54cfc5d39`.
El archivo fixture.json del ZIP es un checkpoint de creación, no un certificado;
su estado inicial queda complementado por los informes prepare/execute/E2E PASS.
No se publican SQL de respaldo, valores KV, tokens, claves ni respuestas OAuth.

## Límites de la certificación

- Chat A y Chat B son solicitudes HTTP del harness remoto; no dos sesiones
  humanas independientes ni dos conversaciones reales de un plugin publicado.
- D01/D02 acreditan el almacenamiento D1 sintético mediante REST; sus informes
  no prueban Access/D06/KV. Estos controles se acreditan por sus pruebas separadas.
- D13 acredita clon D1 y prefijo KV sintético. Recuperación integral de OAuth,
  KV de autenticación y Durable Object D07: `NOT_TESTED`. El prefijo KV origen
  tenía cero entradas; se probó una fixture nueva con bytes/metadata/TTL en el clon.
- Los snapshots contrastados prueban ausencia de cambios observados durante
  el ensayo, no un bloqueo distribuido ni una pausa global demostrada.
- Otras identidades, revisión independiente, Human Gates de actos críticos y
  uso de expedientes reales no se certifican con esta ejecución.
- Los clones de D13 y las fixtures se conservan para auditoría; no se borraron
  pilotos antiguos ni se atribuye continuidad a recibos históricos en cuarentena.

Se cierran D01, D02, D07 y D13 como **Validado Remotamente en este alcance**.
El cierre no promueve una release canónica ni cambia los controles de operación:
`RELEASE_STATUS=VALIDATION_PENDING`, `PROMOTE=false`, `readyForCases=false`.
No se fusionó main, no se desplegó producción ni se publicó un plugin.
