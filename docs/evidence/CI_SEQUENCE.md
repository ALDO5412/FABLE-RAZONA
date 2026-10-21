# CI sequence — ejecuciones fallidas 20-10-2026
Fecha de revisión UTC: 2026-10-21T12:14:19Z; ejecutor: ChatGPT/conector GitHub y capturas del operador.
Orden de revisión: #16, #14, #12, #11. Las ejecuciones son números de workflow, NO databaseId.

| Run | SHA (prefijo) | Fecha/hora Chile de captura | Step fallido | Causa raíz | Relación con #17 | Estado |
|---|---|---|---|---|---|---|
| #16 | 63e4d36 | 20-10 15:03 | [ND] | [ND] Falta log-failed | [I] Introdujo redirect manual en proveedor; requiere log | ABIERTO |
| #14 | fd12747 | 20-10 14:56 | [ND] | [ND] Falta log-failed | [ND] | ABIERTO |
| #12 | 939a133 | 20-10 14:47 | [ND] | [ND] Falta log-failed | [ND] | ABIERTO |
| #11 | fae1743 | 20-10 14:06 | [ND] | [ND] Falta log-failed | [ND] | ABIERTO |

No se obtuvo `databaseId` de ninguno de estos cuatro runs. La API conector accesible exige run_id; no se fabrican IDs ni registros. Para cada ejecución, operador con gh autenticado:
```bash
gh run list --repo ALDO5412/FABLE-RAZONA --limit 100 --json databaseId,runNumber,createdAt,headSha,conclusion --jq '.[] | select(.runNumber==16 or .runNumber==14 or .runNumber==12 or .runNumber==11)'
gh run view RUN_DATABASE_ID --repo ALDO5412/FABLE-RAZONA --json headSha,workflowName,createdAt,conclusion
gh run view RUN_DATABASE_ID --repo ALDO5412/FABLE-RAZONA --log-failed
```

Registrar literal del comando (con secretos redactados), causa y commit de resolución en cada caso. No confundir número de ejecución con ID interno.
