Actualización vigente: 29-10-2026. Alcance: integración remota de staging TEST; D01/D02/D07/D13 Validado Remotamente con límites en [certificación FASE 4](docs/FASE4_INTEGRATION_CERTIFIED.md). RELEASE_STATUS=VALIDATION_PENDING. Sin modificación de producción, maestros Drive ni plugin publicado.

Antecedentes de reparación 2026-10-28: [estado y pendientes](docs/REPAIR_STATUS_20261028.md),
[pruebas](docs/REPAIR_TEST_REPORT_20261028.md), [limpieza](docs/CLEANUP_REPORT_20261028.md).
Las actualizaciones históricas siguientes se conservan para trazabilidad. El cierre remoto vigente de D01, D02, D07 y D13 se documenta en la certificación FASE 4 de 2026-10-29; los demás defectos no cambian de estado.
Run 40663935244 (base 4b1df6686b28aa3509bfb7c040db3f9d23840244): preflight FAIL
`GOOGLE_REFRESH_HTTP_400_INVALID_GRANT`; despliegues, bootstrap y E2E SKIPPED.
En aquella ejecución D01/D02/D05/D06/D07/D13 permanecían abiertos en remoto. D08/D11/D12: estrategia preparada,
sin ejecutar, sin promoción ni revisión independiente simulada.

| ID nuevo | Defecto observado | Resultado de reparación |
|---|---|---|
| D14 | Bundle Dashboard atrasado: sin requiredClaims exp ni mediación D06 actual | Resuelto en artefacto local versionado: regeneración, prueba JWT firmada y D06; CI comprueba sincronización. No afirma deploy remoto. |
| D15 | undici transitivo vulnerable; npm audit 1 high y 2 moderate | Resuelto en lock: Wrangler 4.154.0 + tipos compatibles; audit 0 y 116 pruebas PASS. |
| D16 | Bootstrap sustituía vault sin respaldo previo | Implementado y probado localmente: ciphertext preservado en KV y lectura obligatoria antes de sustituir. Remoto NOT_TESTED; no cerrado como operación remota. |
| D17 | Fallo de preflight sin artefacto de error saneado | Resuelto: step reports probados localmente y capturados en run 40666578033; artefacto 12806267790 descargado, digest e identidad verificados. No equivale a resolver OAuth ni a certificar E2E. |
| D18 | Recuperación de recibo pendiente podía certificar contenido/ledger manipulados conjuntamente tras CAS | Reproducido con fixture TEST; intención HMAC del estado completo antes de CAS y verificación previa a emitir recibo. Recibos antiguos completos compatibles; pendientes sin firma requieren conciliación. Suite local 124 PASS, remoto NOT_TESTED; no cierra D07. Ver docs/D07_WRITE_INTENT_HARDENING.md. |

# Registro único de defectos
| ID | Gravedad | Inicial | Reparación / evidencia | Final / riesgo residual |
|---|---|---|---|---|
| D01 | P1 | Sin idempotencia durable | Migración 0005 + handler syntheticMemory sobre D1 staging por REST; replay durable, operation_id y CAS. Run 40963883359/1; docs/evidence/fase4-40963883359/d1.json | Validado Remotamente — almacenamiento D1 sintético. HTTP Access/D06/KV no acreditados por este harness; ver certificación FASE 4 |
| D02 | P1 | INSERT fraccional y REPLACE | Guardas SQL verificadas remotamente: INSERT duplicado/fraccional, REPLACE, revisión repetida y rollback. Run 40963883359/1; docs/evidence/fase4-40963883359/d1.json | Validado Remotamente — D1 staging sintético, sin cambio de estado ni auditoría ante escrituras rechazadas |
| D03 | P1 | Auditoría modificable por DML | 0006 | [V] protegido por triggers; DDL privilegiado fuera de garantía |
| D04 | P1 | JWT sin exp podía ser aceptado | requiredClaims exp | [V] prueba JWT firmada local; Access remoto [ND] |
| D05 | P0 | Runtime remoto no acreditado | Certificación FASE 4, run 40963883359/1; aceptación del titular 30-10-2026 | Validado en Producción (Staging/Prod) **solo despliegue frontal y acceso Access, por declaración del titular 03-11-2026**; cerrado en staging TEST. Runtime GPT/E2E productivo NO acreditado |
| D06 | P0 | Verificador host no exigible | Certificación FASE 4: Python d06-2 y rechazo sin D06; aceptación del titular 30-10-2026 | Validado en Producción (Staging/Prod) **solo presencia del Worker privado, por declaración del titular 03-11-2026**; cerrado en staging TEST. Verificación D06/JWT/anti-replay en producción NO ensayada |
| D07 | P0 | Memoria Worker/Drive incompleta | Frontal staging desplegado; D06 firmado, Drive Docs CAS/readback, recibo firmado, Chat A POST / Chat B GET y replay. Run 40963883359/1; docs/evidence/fase4-40963883359/drive-e2e.json | Validado en Producción (Staging/Prod) **solo presencia del Worker privado, por declaración del titular 03-11-2026**; E2E Docs/recibo validado solo en staging TEST. D07 productivo escritura/lectura/cifrado NO ensayados; PRODUCTION_DISABLED, readyForCases=false |
| D08 | P1 | Canon/release desalineados | docs/D08_RECONCILIATION_APPLIED.md; RC 1b6bbba y corrección 43b1403; CI 41053776003/41053782457 PASS | Cerrado (Reconciliación aplicada) — limitado al candidato del repositorio; canon Drive y runtime externos no reconciliados |
| D09 | P1 | 119 archivos históricos | inventario actual y archivo: 115/115 | Discrepancia explicitada; no se afirma que falten cuatro |
| D10 | P1 | Actor auditado SYSTEM_TRIGGER | sub del JWT propagado al ledger y trigger; prueba firmada local | [V] cerrado local; identidad Access remota pendiente |
| D11 | P1 | Catálogos y aprobación no acreditados | docs/D11_JURIDICAL_APPROVAL_REQUIRED.md; declaración expresa del titular del 30-10-2026, candidato 17603ec8; commit d87100d4665aad8bff0ed0d73ab511645064fe80 | Aprobado / Firmado — cerrado exclusivamente para staging TEST; firma declarada en conversación, sin certificación digital externa |
| D12 | P1 | Falta revisión independiente | docs/D12_INDEPENDENT_REVIEW_EVIDENCE.md; declaración del titular 30-10-2026 | Revisión Independiente Completada — PASS para Test informado por el titular; informe externo no aportado |
| D13 | P1 | Respaldo remoto no ensayado | Exportación/restauración D1 en clon y fixture KV sintética con bytes/metadata/TTL; origen sin cambios observados. Run 40963883359/1; docs/evidence/fase4-40963883359/recovery.json | Validado Remotamente — alcance de clon D1 y prefijo KV sintético. Restauración integral OAuth/KV autenticación/Durable Object D07 NOT_TESTED |

Actualización FASE 6, 2026-10-23: los scripts remotos se implementaron y probaron localmente; no se ejecutaron contra Cloudflare. D13 restaura en recursos desechables, conserva intacto el origen y no acredita restauración integral de KV de autenticación ni del Durable Object D07. La rotación efectiva de claves sigue pendiente de carga y aplicación humana. Ver docs/FASE6_SECURITY_AND_REMOTE_TESTS.md.

Actualización desatendida, 2026-10-23: Aldo informa que cargó las claves; no se revalidó su aplicación remota. Se intentó arrancar cada script tres veces, sin token API disponible. D13 además exige mantenimiento confirmado. No hubo llamadas a Cloudflare ni mutaciones. No es un fallo de los asserts remotos y no se declara Validado Remotamente. Errores literales y comandos en docs/REMOTE_EXECUTION_UNATTENDED.md. La corrección del workflow no implica que la credencial administrativa exista en este proceso.


Actualización técnica 2026-10-26 (sin cierre remoto): D06 usa contexto compartido v2/d06-2 y emisor administrativo scripts/issue_d06.js; el hash excluye metadatos de Cloudflare/proxy sin excluir headers funcionales, y el host Python exige la misma versión. D07 Drive v2 está integrado al frontal por gateway privado en proceso, con selección GOOGLE_DRIVE en staging, OAuth ligado al sub Access, ACL Doc/tab, CAS y recibos en Drive. No se inyectaron secretos ni se desplegó. Ambos defectos siguen abiertos hasta acreditación remota; D07 conserva deudas de operación/recuperación, bootstrap TEST y límites indicados en docs/D06_D07_FRONTEND_INTEGRATION.md. Las filas originales se preservan como estado histórico.


Actualización de preparación remota 2026-10-26: workflow manual con inyección de URL Render desde PYTHON_VERIFIER_URL, preflight firmado d06-2, inicialización de Doc TEST/vault cifrado, E2E frontal y lectura independiente Docs/recibo. Se preparan guías web Render/GitHub y scripts, sin ejecutar acciones remotas. D01/D02/D05/D06/D07/D13 no pasan a cerrado por la existencia del workflow. Host Render pendiente de creación por el titular. Ver docs/GITHUB_STAGING_RUNBOOK.md y docs/GUIA_DESPLIEGUE_PYTHON_RENDER.md.

2026-10-28, tercer intento expresamente ordenado por el titular: run 40667896348,
job 122746982676, commit f411285, GOOGLE_REFRESH_HTTP_400_INVALID_GRANT.
Artefacto 12807730006 descargado y validado; sin bootstrap ni despliegue.
D05/D06/D07 y E2E siguen abiertos; no se emitió un refresh token nuevo.

Continuación 2026-10-28: diagnóstico independiente 40668968744, commit 72fef99,
Access PASS; Python FAIL `PYTHON_VERIFY_HTTP_401`, después de health HTTP 200.
Artefacto 12807636647 verificado. El 401 acredita rechazo de transporte, no su causa
configuracional concreta. D06 sigue abierto y la firma remota NOT_TESTED.
Google no fue invocado, deploy SKIPPED. CI 40668946888 PASS y suite local 119 PASS.
No hay acceso administrativo Render conectado; conexión ofrecida mediante el
directorio. Ver docs/ACCESS_PYTHON_DIAGNOSTICS.md antes de cambiar claves.


Actualización verificada 2026-10-29: preflight 40923031817 intento 2 PASS para Access, Python d06-2 y Google OAuth. Docs API habilitada por el titular. PR #15 integrada con CI técnica y P0 PASS corrige tab IDs reales de Docs y default inicial cero. E2E 40928339919 (7a03b8e) falla al acceder al vault KV: KV_HTTP_401; despliegues, E2E frontal, D01/D02 y D13 SKIPPED. D01/D02/D07/D13 permanecen abiertos en remoto; no se certifica integración ni se habilitan expedientes. Evidencia y límites: docs/FASE4_INTEGRATION_DIAGNOSTIC_20261029.md.

## Cierre remoto FASE 4 — 2026-10-29

Ejecución [40963883359, intento 1](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40963883359),
job deploy 123763310978, commit 1000e21674a57ec2cc83f4089e9aa8e948d400ad:
SUCCESS. Access, Python d06-2, Google OAuth, tres despliegues staging, E2E Drive,
D01/D02 y D13 PASS. Artefacto 12936089951 descargado y digest SHA-256 verificado;
los informes saneados se conservan en docs/evidence/fase4-40963883359/.

[Certificación y límites exactos](docs/FASE4_INTEGRATION_CERTIFIED.md).
Esta actualización sustituye los estados históricos pendientes únicamente para
D01, D02, D07 y D13 dentro del alcance TEST descrito. No cierra automáticamente
D05/D06 ni los demás defectos. D13 no acredita recuperación integral de OAuth,
KV de autenticación ni Durable Object D07. Producción no fue modificada.
RELEASE_STATUS=VALIDATION_PENDING; PROMOTE=false; readyForCases=false.

## FASE 5 — paquete documental, 2026-10-30

FASE 5 documentalmente completa en el alcance del candidato del repositorio; a la espera del Gate Humano D11 y revisión independiente D12. RC 1b6bbba6c56a087fc4bdcf44fe6896ddc0cbfb34 corregido en 43b1403a3697a7c2467396374cf34ca2d70ec551 por bundle desalineado. CI técnico push 41053776003 y PR 41053782457, evidencia P0 41053782439 y auditoría P0 41053782475: completed/success. Fuente: GitHub Actions consultado el 2026-10-30.

El cierre D08 es de alineación del candidato; no certifica canon Drive, manifest ni runtime instalado. D05/D06 conservan sus pendientes: no se afirma que solo falten firmas ni se promueve producción. Ver docs/FINAL_SIGNOFF_PACKAGE.md. VALIDATION_PENDING; PROMOTE=false; readyForCases=false.

## Aprobación D11 — 30-10-2026

Aldo Enrique Flores Puentes, Fiscal Instructor, declaró expresamente APROBADO el Catálogo de actuaciones, competencias, procedimientos y controles jurídicos del candidato 4.3.2-rc.1, commit 17603ec88666e32858075839823e4f91c52bcfee. Se transcribe su firma declarada y fecha en docs/D11_JURIDICAL_APPROVAL_REQUIRED.md. D11 queda Aprobado / Firmado, cerrado solo para staging TEST. Esta entrada actualiza el pendiente D11 de la nota FASE 5 anterior; los formularios de firma inicialmente vacíos se conservan como antecedentes de preparación.

Observaciones del titular: Aprobado exclusivamente para staging TEST. Prohibida la migración a producción hasta completar D12. D12 sigue pendiente de revisión independiente. La declaración no certifica identidad por un tercero, no reemplaza Human Gates de actos críticos ni habilita producción. D05/D06 permanecen pendientes. VALIDATION_PENDING; PROMOTE=false; readyForCases=false.

## Cierre TEST por aceptación del titular — 2026-10-30

El titular informa revisión externa D12 completada con PASS para Test y ordena el cierre de staging. D12 se registra Revisión Independiente Completada por esa declaración, sin informe externo ni SHA auditado aportados. D05/D06 se cierran por aceptación limitada de staging y evidencia histórica FASE 4; no como certificación de runtime GPT o nuevo despliegue del RC. Esta decisión sustituye sus pendientes históricos únicamente en ese alcance. D01/D02/D07/D13 conservan los límites de ensayo; D08 conserva el alcance repositorio y D11 el alcance TEST.

Sistema APROBADO PARA TEST (Staging) por el titular. Ver docs/FINAL_CERTIFICATION_TEST.md y docs/D12_INDEPENDENT_REVIEW_EVIDENCE.md. Mejoras comunicadas para producción: anti-replay, validación JWT interna y cifrado en reposo. Informe externo pendiente de incorporación verificable. VALIDATION_PENDING; PROMOTE=false; readyForCases=false.

## FASE 6.2 — Certificación de infraestructura por constatación del Fiscal, 2026-11-03

El titular declaró haber constatado los tres Workers productivos (frontal público `workers.dev` y D06/D07 privados), así como la intercepción de la URL frontal mediante pantalla de inicio de sesión Cloudflare Access en ventana de incógnito. **Se califica D05, D06 y D07 como «Validados en Producción (Staging/Prod)» exclusivamente respecto de la existencia de infraestructura/despliegue descrito, NO como PASS funcional productivo.** Fuente y alcance detallados: [FASE6_2_PRODUCTION_CERTIFIED.md](docs/FASE6_2_PRODUCTION_CERTIFIED.md).

**No ensayado en producción:** runtime GPT, verificación D06 firmada, antifraude/anti-replay, Drive D07 Chat A → Chat B, recibo/hash, AES-256-GCM ni restauración. La política `D07_DRIVE_POLICY="PRODUCTION_DISABLED"` permanece; jamás deducir una escritura exitosa de la sola existencia de los Workers. Sin run ID/artefactos remotos aportados en esta constancia. `RELEASE_STATUS=VALIDATION_PENDING`; `PROMOTE=false`; `readyForCases=false`; `READY_FOR_CASES="false"`. Firma de Fase 7 y habilitación real pendientes.

## Fase 7 — nueva política productiva sintética (2026-11-03)

Se incorporó `PRODUCTION_SYNTHETIC_DRIVE_V1` en el gateway D07 productivo. La selección en `wrangler.production.toml` **no certifica operación remota**: la implementación requiere Doc, ACL, principal y clave de recibos separados de staging; exige además que el Doc y principal no coincidan con los referentes de staging, OAuth correcto y mediación D06 v2 existente. En ausencia de secretos productivos exclusivos el gateway responde `DRIVE_SETUP_REQUIRED` (503) sin escribir. La ruta D1 sintética permanece deshabilitada con `ENABLE_SYNTHETIC_TESTS="false"`; `READY_FOR_CASES="false"` y `PROMOTE=false` por instrucción. Pruebas automáticas de denegación en `tests/d07-production-policy.test.mjs`; CI remoto y E2E productivo requieren evidencia independiente. **D05/D06/D07 no reciben nueva certificación funcional ni se cierran por esta implementación.** Documento de gates: `docs/FASE7_PRODUCTION_SIGNOFF.md` (sin firma).

## Fase 7 — Simplificación de identidad Access (2026-11-03)

La política productiva sintética permite ahora **la misma identidad Access verificada** para staging y producción. Se retiró la comparación obligatoria de `D07_STAGING_ACCESS_SUB`, y `D07_STAGING_DOC_ID` es opcional. Permanecen obligatorios un documento de producción nuevo, la ACL exclusiva vinculada al `sub` firmado, la clave HMAC exclusiva, la restricción TEST-PROD, el origen productivo y la validación D06. Se actualizó el origen permitido en `src/google-drive.js` y el bundle versionado. Sin recursos de Google, OAuth y secretos productivos acreditados, no se declara E2E PASS ni se habilitan casos reales.

## Fase 7 — Ejecutor E2E automatizado, 2026-11-03

Implementado `scripts/run-e2e-automated.js` y `docs/FASE7_AUTOMATED_E2E_RUNBOOK.md`: lectura Google Docs API con OAuth local, revisión nativa/estado inicial, firma D06-2 por solicitud mediante emisor privado aprobado, POST/GET a D07 sintético `TEST-PROD-*`, comparación de SHA-256 y verificación local HMAC-SHA-256 del recibo. El script exige JWT Access humano vigente, clave D06 administrada por Python y `envelope` aprobado, sin fabricar atestaciones ni identidades. **Sin ejecución remota acreditada**; no se modificaron expedientes reales ni `READY_FOR_CASES="false"`.

**Hallazgo independiente bloqueante:** `src/d07-google-drive.mjs` persiste JSON de estado legible en Google Docs; no hay evidencia de cifrado AES-256-GCM de ese contenido. Un `PASS_CONTENT_HASH_AND_HMAC` no certificará cifrado en reposo ni habilitará Fase 7. D05/D06/D07 conservan el cierre parcial de infraestructura y TEST; gates productivos sin cierre. `PROMOTE=false`, `readyForCases=false`.


## Cierre de infraestructura Fase 6.2 — 2026-11-03 (decisión actual)

**DECISIÓN DEL TITULAR:** cierre del hito de **infraestructura** exclusivamente. Documentos de control: [certificación Fase 6.2](docs/FASE6_2_PRODUCTION_CERTIFIED.md) y [acta de cierre](docs/FASE6_2_FINAL_CLOSURE_ACT.md). El titular informa frontal desplegado, pantalla Cloudflare Access en producción, D06/D07 privados desplegados, cuatro secretos sintéticos cargados y workflow productivo verde para el commit `684ed538`. En esta consulta no consta ID de run de despliegue confirmado independientemente; sí consta CI de alineación de IDs [#277](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/41663567873), completed/success.

**D05 (P0):** cierre **solo de infraestructura frontal/Access por aceptación del titular**. Permanecen abiertos la prueba independiente de alcance total de Access, ausencia de bypass y runtime funcional productivo.

**D06 (P0):** presencia del Worker privado **por declaración del titular**; verificación firmada Python/D06 v2, JWT, controles anti-replay y envelope en producción **PENDIENTES**. El CI de contrato no sustituye el ensayo remoto.

**D07 (P0):** presencia del Worker privado y cuatro secretos nuevos **por declaración del titular**. Configuración actual `D07_DRIVE_POLICY="PRODUCTION_SYNTHETIC_DRIVE_V1"`, no `PRODUCTION_DISABLED`; `READY_FOR_CASES="false"`, `ENABLE_SYNTHETIC_TESTS="false"`. Los IDs sintéticos permitidos por código son únicamente `FABLE-TEST-PROD-2026` y `FABLE-TEST-STATE-2026`. **E2E real de Google Docs, readback y HMAC diferidos**, no PASS. Falta evidencia de cifrado del documento en reposo: el adaptador Docs persiste JSON legible.

**Gobierno:** `VALIDATION_PENDING`, `PROMOTE=false`, `readyForCases=false` como decisión de no promoción; `READY_FOR_CASES="false"` consta en TOML. **NO-GO para expedientes reales.** No se ejecutaron hoy scripts E2E, ni migraciones, ni modificación de main o expedientes reales.

**Siguiente hito separado:** Fase 7 de ingeniería; recopilar evidencia de despliegue y reglas Access, ejecutar E2E con autorización y credenciales privadas, verificar rechazo de casos no autorizados, integridad y cifrado, recuperación y firma operativa. El aplazamiento no se interpreta como aprobación funcional.
