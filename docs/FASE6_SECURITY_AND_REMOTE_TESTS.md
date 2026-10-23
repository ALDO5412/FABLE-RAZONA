# FASE 6 — Secretos y ensayos D01/D02/D13

Fecha: 2026-10-23. Rama: `integration/staging-deploy`. Base: `e7e53c60506a1b5ac7c1d43331bd4cf894794d96`.

Estado: **IMPLEMENTADO LOCALMENTE / PENDIENTE VALIDACIÓN REMOTA**. No se han cargado claves, ejecutado Actions, desplegado Workers ni borrado/restaurado datos remotos en esta fase. La eliminación de Codex-Deploy y CLOUDFLARE_API_TOKEN fue confirmada por Aldo anteriormente; no se reutiliza esa credencial.

## 1. Corrección de secretos

El workflow ya no contiene claves literales. Los tres secretos expuestos se obtienen mediante `secrets.D06_BRIDGE_TOKEN`, `secrets.D07_STORAGE_TOKEN` y `secrets.D07_RECEIPT_KEY`. Se añade `secrets.D06_TRANSPORT_TOKEN` para el transporte Python. Los valores se pasan mediante variables de entorno y stdin de Wrangler, sin argumentos con claves, `echo`, trazas ni impresión de valores.

El despliegue pasa a **workflow_dispatch manual**, limitado a la rama de integración, con exclusión de ejecuciones concurrentes y validación previa. Esto evita que una publicación documental vuelva a desplegar y sobrescriba claves. El job exige `maintenance=STAGING_ONLY`, cinco secretos disponibles y credencial administrativa autorizada; ejecuta check y tests antes de desplegar.

Se generan cinco claves independientes de 32 bytes aleatorios (64 caracteres hexadecimales, 256 bits) con un generador criptográfico. Se entregan al administrador fuera del commit. No se guardan valores nuevos en código, documentación versionada, pruebas ni artifacts del workflow. Los valores antiguos permanecen en el historial Git: eliminarlos del archivo actual no los revoca; la defensa necesaria es rotarlos en sus destinos.

| Secreto GitHub | Destino efectivo | Observación |
|---|---|---|
| D06_BRIDGE_TOKEN | Frontal y D06 Bridge | Mismo valor en ambos; discordancia debe cerrar D06. |
| D07_STORAGE_TOKEN | Frontal y D07 Storage | Mismo valor en ambos; discordancia bloquea memoria. |
| D07_RECEIPT_KEY | Solo frontal | Firma/verifica sobres y recibos D07 existentes. |
| D06_TRANSPORT_TOKEN | Host Python como D06_TRANSPORT_TOKEN; Bridge como PYTHON_VERIFIER_TOKEN | El workflow carga únicamente el destino Bridge. Configurar el host por su gestor de secretos. |
| D06_SIGNING_KEY | Host Python y emisor administrativo | NO se carga en ningún Worker. Configurar ambos extremos desde su gestor. |

No se confunde D06_TRANSPORT_TOKEN con el token API administrativo de Cloudflare. PYTHON_VERIFIER_URL, D07_CASE_ACL, Access y D06_REVIEWER_KEY conservan gestión separada.

## 2. Carga en GitHub y aplicación a Cloudflare

Con GitHub CLI autenticado, estos comandos solicitan cada valor interactivamente; pegar las claves entregadas. No añadir `--body <clave>` al historial:

```powershell
gh secret set D06_BRIDGE_TOKEN --repo ALDO5412/FABLE-RAZONA
gh secret set D07_STORAGE_TOKEN --repo ALDO5412/FABLE-RAZONA
gh secret set D07_RECEIPT_KEY --repo ALDO5412/FABLE-RAZONA
gh secret set D06_TRANSPORT_TOKEN --repo ALDO5412/FABLE-RAZONA
gh secret set D06_SIGNING_KEY --repo ALDO5412/FABLE-RAZONA
```

Alternativa: `scripts/upload-staging-secrets.js` lee las cinco variables del proceso y llama `gh secret set` por stdin. Valida 64 caracteres hexadecimales y valores distintos, sin imprimirlos. Se pueden cargar con prompts ocultos en PowerShell:

```powershell
$names = @('D06_BRIDGE_TOKEN','D07_STORAGE_TOKEN','D07_RECEIPT_KEY','D06_TRANSPORT_TOKEN','D06_SIGNING_KEY')
foreach ($name in $names) {
    $secure = Read-Host "Valor nuevo de $name" -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        [Environment]::SetEnvironmentVariable($name, [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr), 'Process')
    } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
node scripts/upload-staging-secrets.js
if ($LASTEXITCODE -ne 0) { throw 'Carga incompleta; revisar los nombres, sin imprimir claves' }
```

Para desplegar/rotar mediante Action hace falta una **nueva credencial temporal** con permisos adecuados sobre esta cuenta de staging. Guardarla mediante `gh secret set CLOUDFLARE_API_TOKEN --repo ALDO5412/FABLE-RAZONA`. No reactivar el token revocado. D1/KV requieren permisos específicos adicionales para sus ensayos; Workers Edit solo no basta. Revocar la nueva credencial administrativa y eliminar su secreto cuando termine su uso.

Antes de ejecutar el workflow: pausar clientes de staging; preparar las claves del host/emisor Python; archivar en el gestor la antigua clave de recibos y sus evidencias. Las actualizaciones de secretos entre servicios no son atómicas y puede haber una ventana de denegación; no se ofrece un bypass.

**D07_RECEIPT_KEY requiere especial cuidado:** el runtime actual solo admite una clave. Cambiarla invalida sobres y recibos antiguos. El workflow no la rota por defecto. Para aplicar la nueva clave, disponer primero de una migración verificada o de nuevos casos/estados/file_id TEST con ACL preparada, conservando datos y clave anteriores para recuperación. No borrar el ledger ni el Durable Object para fingir continuidad.

Solo después de preparar ese plan, ejecutar:

```powershell
gh workflow run staging-deploy.yml --repo ALDO5412/FABLE-RAZONA `
  --ref integration/staging-deploy `
  -f maintenance=STAGING_ONLY `
  -f rotate_receipt_key=true `
  -f receipt_plan=D07_RECEIPTS_PLAN_CONFIRMED
```

Si se omite la rotación de recibos, pasar `rotate_receipt_key=false`: la nueva clave estará guardada en GitHub, pero no aplicada al frontal. No declarar las cinco claves rotadas solo por completar el upload.

Equivalentes Wrangler, con valores nuevos ya en variables del proceso y credencial API autorizada:

```powershell
$env:D06_BRIDGE_TOKEN | npx.cmd wrangler secret put D06_BRIDGE_TOKEN --config wrangler.staging.toml --env d06_bridge
$env:D07_STORAGE_TOKEN | npx.cmd wrangler secret put D07_STORAGE_TOKEN --config wrangler.staging.toml --env d07_storage
$env:D06_TRANSPORT_TOKEN | npx.cmd wrangler secret put PYTHON_VERIFIER_TOKEN --config wrangler.staging.toml --env d06_bridge
$env:D06_BRIDGE_TOKEN | npx.cmd wrangler secret put D06_BRIDGE_TOKEN --config wrangler.staging.toml
$env:D07_STORAGE_TOKEN | npx.cmd wrangler secret put D07_STORAGE_TOKEN --config wrangler.staging.toml
# SOLO después del plan de compatibilidad de recibos:
$env:D07_RECEIPT_KEY | npx.cmd wrangler secret put D07_RECEIPT_KEY --config wrangler.staging.toml
```

Comprobar el exit code después de cada comando si se ejecutan manualmente. El host Python sigue sin desplegar según el último estado confirmado; cargar D06_SIGNING_KEY/D06_TRANSPORT_TOKEN en GitHub no crea un host ni su emisor. La deuda de contexto HTTP/HMAC de FASE 4 continúa pendiente.

## 3. D01 y D02 — test-remote-d1.js

`src/d07-worker.ts` enruta `/api/d07/memory` a Durable Object, no a D1. Las migraciones D1 y el handler `src/synthetic-memory.ts` corresponden al circuito sintético heredado. El nuevo script prueba su capa de almacenamiento administrativa y **no acredita Access, D06 ni memoria D07 remota**.

El script compila/importa el handler real `syntheticMemory`, le proporciona un binding D1 que usa la API REST y verifica:

- Identidad exacta de cuenta, UUID y nombre `fable-razona-staging-db`; doce triggers efectivos y columnas requeridas. No aplica migraciones faltantes de forma silenciosa.
- Fixture única `TEST-PHASE6-*`; recibo estable y una sola operación/estado/auditoría tras repetir operation_id.
- Reutilización de operation_id con contenido distinto rechazada.
- INSERT duplicado, versión fraccional, REPLACE y UPDATE con revisión repetida rechazados, sin cambio de estado ni auditoría adicional.
- Dos operaciones contra la misma revisión: una acepta y una devuelve conflicto; revisión final y conteos coinciden.
- Batch de migración con CREATE TABLE, INSERT válido y fallo de CHECK posterior; exige ausencia de la tabla al terminar. No basta una denegación de permisos o un error de conexión para declarar rollback.
- `foreign_key_check` vacío. Conserva fixtures y recibos inmutables para auditoría; no los elimina al finalizar.

Uso con Node 22+, `npm ci` y un token API autorizado disponible como variable, sin incluirlo en el comando:

```powershell
node scripts/test-remote-d1.js
# Muestra el plan, sin red ni credenciales.
node scripts/test-remote-d1.js --execute
```

Cuenta fija: `3543787b81dd7a1931a127706f3b1848`; D1 fijo: `879cea9f-e821-4128-a248-e40ca24512e6`. No admite otro destino. El actor del harness es `TEST-PHASE6-ADMIN`, no una identidad Access acreditada. Un resultado exitoso escribe un JSON de evidencia con `status=PASS`; cualquier fallo produce exit distinto de cero y no emite certificado PASS.

## 4. D13 — backup-restore-remote.js

La base tiene triggers de inmutabilidad que impiden borrar estados, operaciones y auditoría. Quitarlos del origen para hacer una demostración dañaría la garantía que se pretende verificar. Por eso el script exporta staging y realiza el ensayo destructivo **solo en una base remota nueva, sin binding a Workers**, registrada en memoria por el mismo proceso.

Recorrido:

1. Verifica origen y esquema. Solo acepta casos TEST con estado synthetic y las cuatro tablas de aplicación conocidas, más d1_migrations opcional; rechaza tablas desconocidas y vistas que requieran otro plan de recuperación. Requiere `integrity_check=ok`, FK activas y `foreign_key_check` vacío.
2. Exporta D1 mediante la API oficial, descarga SQL sin reenviar el Bearer al URL firmado y guarda `staging-source.sql` con SHA-256. Contrasta snapshots antes/después para detectar cambios observados.
3. Crea `fable-phase6-recovery-<aleatorio>`, importa la exportación y exige igualdad de filas/esquema/triggers. Ejecuta allí las pruebas D01/D02 con una nueva fixture y exporta un checkpoint SQL de recuperación.
4. Relee y verifica el hash del archivo de disco. En el clon quita guards, borra su fixture sintética y comprueba la ausencia. Vacía el esquema conocido del clon para importar el dump completo. Nunca ejecuta estos pasos sobre el UUID origen.
5. Importa el checkpoint por init/upload/ingest/poll, valida el MD5 de transferencia (protocolo Cloudflare) y el SHA-256 del respaldo. Exige igualdad de filas, esquema y doce triggers, integridad y claves foráneas tras restaurar.
6. KV: exporta exclusivamente `FABLE-TEST-PHASE6:` del namespace staging `bb0e86b3f1044f049c3adf2bf158de5e`, con paginación, bytes base64, metadata y expiración absoluta. No lee claves OAuth/autenticación.
7. Crea un namespace nuevo, copia esas entradas y añade una fixture nueva con TTL/metadata. Guarda checkpoint, borra esa fixture solo en el clon, observa su ausencia y restaura el checkpoint de disco. Comprueba bytes/hash/metadata/expiración por readback con espera acotada por consistencia eventual.
8. Contrasta que el origen no cambió durante el ensayo. Conserva clones y archivos de identidad para revisión; no realiza cleanup remoto automático.

Uso:

```powershell
node scripts/backup-restore-remote.js
# Pausar primero todos los escritores de staging; los snapshots no son un bloqueo.
New-Item -ItemType Directory -Path work -Force | Out-Null
node scripts/backup-restore-remote.js --execute --maintenance-confirmed --out=work/phase6-private-backup
```

El directorio de salida debe ser nuevo. Los archivos se crean con modo privado donde la plataforma lo aplica; en Windows usar además una carpeta con ACL del administrador. SQL y valores KV son respaldos privados: no subirlos al repositorio ni a artifacts públicos.

Permisos: D1 Read/Edit y capacidad de crear una base de ensayo; Workers KV Read/Edit y creación de namespace dentro de la cuenta. Los recursos creados pueden consumir cuota/coste. No necesita el endpoint frontal ni superar el bloqueo D06. No se ejecuta restauración sobre la base de origen.

Límites explícitos: hasta 50 MiB de dump, 10.000 filas por tabla, 1.000 claves KV del prefijo y 1 MiB por valor. Entradas cerca de expirar se rechazan sin extender su vida útil. Polling D1 acotado a 180 s y readback KV a 90 s. Una pausa incompleta o un resultado que no converge produce fallo; no se certifica un snapshot atómico entre D1 y KV.

El resultado no acredita restauración integral del KV de autenticación ni del Durable Object D07. Tras revisar `resources.json` y `kv-resource.json`, el administrador puede eliminar **solo** los clones identificados; guardar antes la evidencia y mantener intocados los IDs origen. Si un paso falla, conservar clones/checkpoints para diagnóstico.

## 5. Pruebas y estado de cierre

`tests/phase6-remote-tools.test.mjs` usa SQLite real local y el handler original para probar D01/D02, exportación SQL, pérdida/restauración, integridad/FK/triggers, datos binarios KV/metadata/TTL, protección de destinos, fallos de autorización y transporte de secretos. El protocolo REST de URLs firmadas se prueba con respuestas simuladas que comprueban ausencia de Bearer fuera de la API. Estas pruebas no sustituyen un ensayo Cloudflare.

Validación local de entrega: `npm ci` desde lock **PASS**, `npm run check` **PASS**, suite completa **83/83 PASS**; las seis pruebas FASE 6 se repitieron tras añadir validación de declaraciones FK y pasaron **6/6**. Parser YAML y controles de ejecución manual/rama/recibos **PASS**; tres `wrangler --dry-run` **PASS**; planes CLI sin credenciales/red **PASS**. Se comprobaron sintaxis de los bloques PowerShell y ausencia de claves nuevas o antiguas en los nueve archivos publicados. La suite histórica POSIX del plugin Python no se vuelve a declarar aprobada en Windows; los nuevos tests utilizan SQLite local para comprobar los scripts.

`DEFECT_REGISTER.md` deja D01, D02 y D13 como **Implementado localmente / Pendiente validación remota**. La limpieza del workflow está implementada; la rotación efectiva y la validación remota siguen pendientes. No se cambian `main`, el esquema productivo ni el contrato HMAC D06.

## Referencias técnicas consultadas

- [D1 Query API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/).
- [D1 Export API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/export/).
- [D1 Import API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/import/).
- [Workers KV API](https://developers.cloudflare.com/api/resources/kv/).
- Implementación de export/import de Wrangler 4.151.3 incluida en el lockfile.
