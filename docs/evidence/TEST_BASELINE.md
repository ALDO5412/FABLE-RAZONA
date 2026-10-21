# Test baseline — P0-1
Fecha de revisión UTC: 2026-10-21 (hora exacta [ND] no reportada por conector).
Ejecutor: ChatGPT, GitHub fetch_file por referencias inmutables.

## Pruebas de workers-runtime.test.mjs
| Referencia | SHA/archivo | Conteo `^\\s*(it|test)\\(` |
|---|---|---:|
| commit de run #17 | `064862fd4723c2dc03126e578e86507481465d67` | 3 |
| rama `fix/auditoria-p0` revisada | `tests/workers-runtime.test.mjs`, blob `5139fc920b0ce004b08cb02cad01e4a192b35946` | 3 |

Nombres en ambos: 
1. Native Workers reproduces the former unsupported redirect mode failure
2. Native Workers exchanges and refreshes synthetic authorization with manual redirects
3. Native Workers refuses to follow token redirects to another host

[V] No hay pruebas nuevas en ese archivo entre las versiones examinadas; la modificación consiste en la opción `redirect:"manual"` en dos llamadas.
[ND] El total N2 de toda la suite debe establecerse a partir del log TAP ejecutado sobre el SHA fijado de la rama; este documento solo certifica conteo del archivo indicado, no toda la suite.
[ND] No existe todavía `EXIT=0` de una ejecución de la suite de ese SHA.
Criterio: todas las pruebas de HEAD verde (N2/N2, fail 0), no imponer 35/35 histórico.
