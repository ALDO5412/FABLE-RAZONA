# FASE 6.2 — Preparación de infraestructura de producción

Para Aldo. Estos archivos preparan recursos nuevos; su publicación en GitHub no ejecuta ningún comando remoto. Se mantiene `readyForCases=false`, memoria de expedientes deshabilitada y pruebas sintéticas HTTP deshabilitadas. No se importan expedientes reales.

## 1. Preparar la copia de trabajo

En PowerShell, dentro del repositorio:

```powershell
git switch feature/production-ready
git pull --ff-only
npm ci
npm run check
npm test
npx wrangler login
npx wrangler whoami
```

Comprueba que la cuenta mostrada es la que deseas para producción. Usa credenciales administrativas propias de producción, con permisos D1 Edit, KV Edit y Workers Scripts Edit. El dominio requerirá además los permisos de zona correspondientes. No uses tokens de Access personales como tokens de la API administrativa.

## 2. Crear D1 y KV nuevos

Abre [Cloudflare](https://dash.cloudflare.com/), selecciona tu cuenta y entra en **Storage & databases → D1 → Create database**. Nombre: `fable-razona-prod-db`. Para KV, entra en **Storage & databases → KV → Create namespace**, nombre `fable-razona-prod-auth`.

Alternativa por consola (ejecutar una sola vez):

```powershell
npx wrangler d1 create fable-razona-prod-db
npx wrangler kv namespace create FABLE_AUTH_KV --config wrangler.production.toml
```

En `wrangler.production.toml`, reemplaza:

| Marcador | Valor que debes copiar |
|---|---|
| `REEMPLAZAR_CON_ID_D1_PROD` (dos apariciones) | UUID de la D1 recién creada |
| `REEMPLAZAR_CON_ID_KV_PROD` | ID del namespace KV nuevo |
| `REEMPLAZAR_CON_ACCESS_TEAM_PROD` | Dominio del equipo Access, sin `https://` |
| `REEMPLAZAR_CON_ACCESS_AUD_PROD` | AUD de la aplicación Access de producción |

`FABLE_DB` y `D06_NONCES` comparten exclusivamente la nueva D1 de producción. No copies IDs de otros entornos. Los Workers privados no heredan bindings del frontal; por eso D1 aparece dos veces.

## 3. Generar la clave de cifrado

Genera **una** clave aleatoria de 32 bytes en tu equipo privado:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Guarda el resultado completo (44 caracteres, termina en `=`) en tu gestor privado bajo `ENCRYPTION_MASTER_KEY`. No lo envíes por chat ni lo incluyas en capturas, Git o archivos TOML. Conserva una copia de recuperación segura: perderla impide descifrar los datos.

El script recibe ese valor **base64**. El runtime actual `src/at-rest.js` requiere los mismos 32 bytes codificados como **64 caracteres hexadecimales**. No son dos claves distintas. Convierte y carga sin imprimir el secreto, en PowerShell 7:

```powershell
$secureKey = Read-Host 'Clave maestra base64' -AsSecureString
$prodKeyB64 = [System.Net.NetworkCredential]::new('', $secureKey).Password
$prodKeyBytes = [Convert]::FromBase64String($prodKeyB64)
if ($prodKeyBytes.Length -ne 32 -or [Convert]::ToBase64String($prodKeyBytes) -cne $prodKeyB64) { throw 'Clave base64 invalida' }
$prodKeyHex = [Convert]::ToHexString($prodKeyBytes).ToLowerInvariant()
$prodKeyHex | npx wrangler secret put ENCRYPTION_MASTER_KEY --config wrangler.production.toml
$env:ENCRYPTION_MASTER_KEY = $prodKeyB64
```

El comando `secret put` puede crear un Worker vacío si todavía no existe. Mantén sin rutas el frontal y `workers_dev=false`. La clave maestra se carga solo en el frontal; no se entrega a los servicios privados ni a Python. Si se usa CI posteriormente, configura el formato hexadecimal como secreto del Worker y el formato base64 únicamente para el paso de migración; nunca intercambies representaciones sin convertir.

## 4. Aplicar las migraciones y cifrar una importación revisada

Primero visualiza el plan. No hace llamadas remotas ni requiere secretos:

```powershell
node scripts/migrate-production.js --plan
```

Con los IDs reales completados y los escritores de producción detenidos, ejecuta:

```powershell
node scripts/migrate-production.js --execute --confirm=fable-razona-prod-db
```

Aplica las migraciones SQL existentes sobre la D1 nueva y comprueba claves foráneas. Exige clave válida incluso sin importación. Rechaza una base que ya tenga casos, estados, operaciones o auditoría. No borres registros ni desactives triggers para superar ese rechazo.

Para cifrar datos existentes, exporta una **copia revisada**, conservando el origen y su historial. El esquema actual solo permite fixtures sintéticas y estados iniciales v1; no es un migrador de expedientes reales, historial completo, Drive, OAuth, KV ni Durable Objects. No modifica en sitio registros inmutables. El formato admitido es exactamente:

```json
{
  "cases": [{"case_id":"TEST-PROD-EXAMPLE", "status":"synthetic"}],
  "case_states": [{"case_id":"TEST-PROD-EXAMPLE", "state_id":"TEST-STATE-EXAMPLE", "version":1, "payload_json":"\"synthetic:example\""}]
}
```

Guarda el export fuera del repositorio, protegido por permisos del sistema. Límite: 1 MiB y 100 casos/estados. En una D1 vacía, como alternativa al comando anterior:

```powershell
node scripts/migrate-production.js --execute --confirm=fable-razona-prod-db --legacy-json C:\private\reviewed-synthetic-export.json
```

El script valida todo el export antes de aplicar migraciones; cifra payload, actor y recibo con AES-256-GCM, IV aleatorio y contexto autenticado compatible con el runtime. Calcula el índice privado HMAC; inserta por los triggers normales y comprueba hash, descifrado y recibo mediante lectura posterior. Los identificadores y metadatos de esquema siguen visibles: esto no cifra toda la base ni conserva el ledger histórico del origen. El SQL temporal contiene sobres cifrados, no payloads en claro; se elimina al terminar. En Windows el directorio temporal hereda sus ACL: usa una sesión privada.

Ante cualquier fallo: detén el proceso, conserva el export original y revisa el estado de destino antes de reintentar. No se promete atomicidad entre distintas migraciones ni entre migración e importación. No se hace rollback destructivo. Un destino parcialmente ocupado será rechazado en el próximo intento; revisa o aprovisiona otra base nueva sin eliminar evidencia. Para datos reales/versiones mayores que 1 se requiere otro diseño y autorización; no cambies los valores para forzar su aceptación.

Limpia las variables de esta sesión al terminar:

```powershell
Remove-Item Env:ENCRYPTION_MASTER_KEY -ErrorAction SilentlyContinue
$prodKeyB64 = $null; $prodKeyHex = $null; $prodKeyBytes = $null; $secureKey = $null
```

## 5. Configurar servicios y secretos de producción

Genera valores privados nuevos para cada propósito y usa los comandos interactivos, sin poner valores en argumentos:

```powershell
npx wrangler secret put D06_BRIDGE_TOKEN --config wrangler.production.toml
npx wrangler secret put D06_BRIDGE_TOKEN --config wrangler.production.toml --env d06_bridge
npx wrangler secret put PYTHON_VERIFIER_URL --config wrangler.production.toml --env d06_bridge
npx wrangler secret put PYTHON_VERIFIER_TOKEN --config wrangler.production.toml --env d06_bridge
npx wrangler secret put D07_STORAGE_TOKEN --config wrangler.production.toml
npx wrangler secret put D07_STORAGE_TOKEN --config wrangler.production.toml --env d07_storage
npx wrangler secret put D07_RECEIPT_KEY --config wrangler.production.toml
```

Cada token compartido debe coincidir en sus dos extremos y ser distinto de los demás. `PYTHON_VERIFIER_URL` debe terminar en `/verify`; el token corresponde al transporte del verificador Python de producción. La clave D06 de firma se conserva en el emisor/Python, nunca en Workers. Si Python está detrás de Access de servicio, configura también `PYTHON_ACCESS_CLIENT_ID` y `PYTHON_ACCESS_CLIENT_SECRET` en `d06_bridge`.

No ejecutes los scripts remotos fijados a los recursos de otro entorno. No crees ACL de expedientes ni copies vaults OAuth para esta preparación.

## 6. Primer despliegue de infraestructura, sin dominio público

```powershell
npm run check
npm test
npx wrangler deploy --dry-run --config wrangler.production.toml --env d06_bridge
npx wrangler deploy --dry-run --config wrangler.production.toml --env d07_storage
npx wrangler deploy --dry-run --config wrangler.production.toml
npx wrangler deploy --config wrangler.production.toml --env d06_bridge
npx wrangler deploy --config wrangler.production.toml --env d07_storage
npx wrangler deploy --config wrangler.production.toml
```

Los privados usan service bindings. `workers_dev=false` y `preview_urls=false` evitan endpoints alternativos en los tres Workers. La política `PRODUCTION_DISABLED` mantiene Drive rechazando operaciones: el gateway actual valida explícitamente una política y origen de otro entorno. Cambiar un nombre TOML no implementa soporte de Drive en producción. `READY_FOR_CASES="false"` es un marcador administrativo, no un interruptor de seguridad universal; los bloqueos efectivos son la política denegada, ausencia de ACL/vault, pruebas deshabilitadas y memoria de expedientes deshabilitada. No actives la política de TEST en producción.

## 7. Preparar el dominio `fable-razona.cl`

1. En [Cloudflare](https://dash.cloudflare.com/), agrega la zona `fable-razona.cl` y completa la delegación DNS si aún no existe. El dominio es un ejemplo: debes ser su titular o estar autorizado.
2. En [Zero Trust](https://one.dash.cloudflare.com/), crea una aplicación **Access → Applications → Self-hosted** para el hostname exacto. Configura el acceso exclusivo autorizado y denegación por defecto. Copia AUD y team domain al TOML.
3. Comprueba la aplicación Access **antes** de asociar el hostname al Worker. No habilites reglas de bypass públicas.
4. Cuando vayas a exponer solo la infraestructura, descomenta la línea `routes` del TOML (`custom_domain=true`) y ejecuta de nuevo `npx wrangler deploy --config wrangler.production.toml`. Alternativa: **Workers & Pages → fable-razona-prod → Settings → Domains & Routes → Add → Custom Domain**. Mantén el TOML sincronizado para no perder la ruta en el siguiente despliegue.
5. Espera DNS/TLS activos y verifica que Access exige identidad. No consideres `/healthz` como prueba de permisos de expedientes.
6. El cliente OAuth de producción requerirá el callback HTTPS exacto `/oauth/google/callback`, credenciales propias y un bootstrap de vault diseñado para producción. No lo conectes todavía: esta tarea deja `readyForCases=false`.

## 8. Comprobación final

Confirma nombres `fable-razona-prod`, `fable-razona-d06-prod`, `fable-razona-d07-prod`; D1/KV nuevos; privados sin URL pública; acceso sin identidad denegado; memoria de expedientes deshabilitada; Drive denegado por la política de preparación. No realices escrituras de expedientes como verificación de infraestructura. Conserva el hash del commit y los resultados de las migraciones sin secretos. Esto prepara producción, no la certifica ni habilita expedientes.

Referencias oficiales: [D1 y comandos Wrangler](https://developers.cloudflare.com/d1/wrangler-commands/), [configuración Wrangler y Custom Domains](https://developers.cloudflare.com/workers/wrangler/configuration/).
