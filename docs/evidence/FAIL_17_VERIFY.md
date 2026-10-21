# FAIL #17 — Verificación del fix
Fecha de revisión UTC: 2026-10-21T12:14:19Z
Ejecutor: ChatGPT mediante conector GitHub (lectura) y registro aportado por operador.
Rama: fix/auditoria-p0; el SHA específico de rama se altera al registrar la evidencia. No se ha corrido suite sobre ese SHA.

## Git history / sustitución auditable
Comandos solicitados: `git log --oneline -20 -- tests/workers-runtime.test.mjs`, `git blame -L 30,45 tests/workers-runtime.test.mjs`, `grep -n 'redirect' tests/workers-runtime.test.mjs`, `grep -rn 'redirect' src/ workers/ 2>/dev/null || true`.
[ND] No se obtuvieron las salidas literales de estos comandos: el contenedor no puede resolver github.com para clonar. No se fabrican resultados de git/blame/grep.
[V] Alternativa verificable: API GitHub, commit `f6620bfc2f66709a1566c083acdfdf31ff149f1a`.
URL: https://github.com/ALDO5412/FABLE-RAZONA/commit/f6620bfc2f66709a1566c083acdfdf31ff149f1a

## Diff literal del fix de test (obtenido del commit)
```diff
-  const start=await mf.dispatchFetch(origin+"/oauth/google/start",{method:"POST",headers:{
+  const start=await mf.dispatchFetch(origin+"/oauth/google/start",{method:"POST",redirect:"manual",headers:{
-  return mf.dispatchFetch(origin+"/oauth/google/callback?state="+state+"&code=synthetic-code",{headers:{cookie}});
+  return mf.dispatchFetch(origin+"/oauth/google/callback?state="+state+"&code=synthetic-code",{redirect:"manual",headers:{cookie}});
```
[V] El cliente Miniflare ya no sigue redirecciones en las dos solicitudes; el test compara `start.status === 303`.
[V] Rama auditada contiene el mismo archivo que main (GitHub fetch SHA blob `5139fc920b0ce004b08cb02cad01e4a192b35946`).
[V] Cambio de código proveedor separado: `63e4d366887b318e8fddd57f5172f49510572ebc` incorpora `redirect:"manual"` en la solicitud externa Google.
[V] Log #17 aportado por operador: 35 pruebas, 32 PASS, 3 FAIL, comparación `200 !== 303` en `connect()` línea 36.
[ND] Verificación de reproducción sobre SHA final de rama no realizada; el estado de la prueba de 303 en ejecución auditada requiere salida del test.
Conclusión: **ABIERTO** hasta prueba reproducible y fijación de SHA; no corresponde cherry-pick (el fix YA está en la rama).
