# Historial de fallos — registros del 20-10-2026
Ejecutor: ChatGPT mediante GitHub Actions connector (jobs y log real por ID). Fecha de verificación 2026-10-21. Los logs crudos no se incorporaron al repositorio.
| Run | Run ID | SHA | UTC | Step fallido | Causa raíz basada en log | Relación con #17 | Estado |
|---|---|---|---|---|---|---|---|
| #16 | 39471491001 | 63e4d366887b318e8fddd57f5172f49510572ebc | 2026-10-20T18:03:56Z | Run npm test | [V] SyntaxError: Named export 'createFetchMock' not found; import ESM de Miniflare CommonJS | [V] Misma suite native runtime, defecto distinto | Fallo histórico explicado; suite actual verde |
| #14 | 39470384696 | fd127470 (prefijo) | 2026-10-20T17:56:16Z | Run npm test | [V] Test de formulario esperaba /2026-10-20\\.3/ y no coincidió con HTML servido | [V] Anterior a #17; error de release test | Fallo histórico explicado; suite actual verde |
| #12 | 39469149840 | 939a133 (prefijo) | 2026-10-20T17:47:35Z | Check actual browser form submissions | [V] AssertionError false !== true en tests/browser/drive-forms.mjs:49:41 | [ND] Causa semántica subyacente no determinada por stack | Diagnóstico parcial |
| #11 | 39463176577 | fae1743 (prefijo) | 2026-10-20T17:06:37Z | Check actual browser form submissions | [V] page.waitForURL timeout 30s esperando navegación a https://accounts.google.com/** en tests/browser/drive-forms.mjs:41 | [I] Relacionado con navegaciones OAuth, anterior a #17 | Fallo histórico identificado; causa semántica no acreditada |

Jobs IDs: #16 118796414848; #14 118792567924; #12 118788310838; #11 118767561264.
La suite completa en el SHA 0ec3b14 pasó 43/43, pero ello no prueba exhaustivamente que toda causa operativa externa haya desaparecido.
