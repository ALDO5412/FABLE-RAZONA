# Fallo #17 — verificación de cierre sobre SHA inmutable
Ejecutor: ChatGPT, lectura del diff Github y evidencia GitHub Actions.
Fecha UTC del run: 2026-10-21T12:45:15Z
SHA probado: 0ec3b14d7db0d2379d5b57fa9961206f1a5fdb88
Fix de cliente de prueba: f6620bfc2f66709a1566c083acdfdf31ff149f1a.
Fix proveedor OAuth: 63e4d366887b318e8fddd57f5172f49510572ebc.
[V] En SHA auditado, mf.dispatchFetch POST y callback emplean redirect:"manual". La aserción start.status === 303 está vigente.
[V] Log real docs/evidence/test-output.log, pruebas 41–43:
```
ok 41 - Native Workers reproduces the former unsupported redirect mode failure
ok 42 - Native Workers exchanges and refreshes synthetic authorization with manual redirects
ok 43 - Native Workers refuses to follow token redirects to another host
# tests 43
# pass 43
# fail 0
EXIT=0
```
Metadatos reales docs/evidence/run-meta.json: exit "0", node v20.20.2, ref fix/auditoria-p0.
Conclusión: **CERRADO para el SHA probado 0ec3b14**. No extrapolar a otro SHA ni a producción. La firma del auditor y etiqueta inmutable quedan pendientes.

## Resultado reproducible de CI — 21-10-2026
[V] SHA probado `0ec3b14d7db0d2379d5b57fa9961206f1a5fdb88`; Node `v20.20.2`; `run-meta.json` `exit: "0"` y timestamp `2026-10-21T12:45:15Z`.
[V] `test-output.log`: `ok 41` reproducción de fallo antiguo, `ok 42` intercambio/refresh OAuth con `redirect:"manual"`, `ok 43` rechazo de redirección a host externo. Resumen literal: `# tests 43`, `# pass 43`, `# fail 0`, `EXIT=0`.
[V] Fix: `f6620bfc2f66709a1566c083acdfdf31ff149f1a` modifica `mf.dispatchFetch` POST y callback para usar `redirect:"manual"`.
Conclusión limitada: **CERRADO para el código del SHA probado**. No acredita producción Cloudflare ni cualquier SHA futuro de la rama; tag condicionado a fijar referencia auditada.
