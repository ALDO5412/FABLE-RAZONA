# FABLE RAZONA — Ejecutar E2E sintético automatizado de Fase 7

**Estado:** script implementado; ejecución remota pendiente. **No es autorización de expedientes reales.**

## 1. Qué automatiza

`node scripts/run-e2e-automated.js --execute` efectúa, sin `curl` manual:

1. Comprueba aprobación local literal `SYNTHETIC_DRIVE_TEST_ONLY`.
2. Verifica formato, correo, vencimiento y `sub` de un JWT de Cloudflare Access recibido de una sesión autenticada. **Solo el Worker comprueba criptográficamente la firma Access**.
3. Obtiene acceso OAuth Google mediante `GOOGLE_ACCESS_TOKEN` de corta duración, o bien refresca mediante `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` locales.
4. Lee por HTTPS Google Docs API del **único** Doc permitido `1yRckAaH3vcFSzTJJm5yFrZnF_xqlMoiSfluEVoABVEc`, valida documento de una pestaña `t.0`, estado JSON inicial `schema_version=2`, `TEST-PROD-*`, revisión lógica cero, `content={}` y sin operaciones previas; obtiene `revisionId` real.
5. Crea el POST exacto y lo firma con el emisor existente `scripts/issue_d06.js` (`d06-2`, HMAC y nonce nuevo, TTL 30 segundos). El `envelope` viene de una política FableGuard **previamente aprobada**; el programa no la inventa ni suplanta al verificador Python.
6. Envía POST al Worker protegido, exige recibo con identidad y estado `PASS_READBACK`; verifica su firma HMAC-SHA-256 localmente con clave idéntica a la de Cloudflare.
7. Crea una **nueva** atestación D06 para GET, envía la solicitud y compara SHA-256 de contenido, recibo y lectura `PASS_READBACK`; exige `readyForCases=false`.
8. Crea temporalmente `fase7-requests.json` en un directorio privado del sistema y lo elimina al terminar. No escribe JWT, tokens, secretos, cabeceras ni sobre completo en logs. La ejecución **no es idempotente**: si falla después del POST, no reintentar automáticamente; revisar el estado del documento y recibo.

El programa **no despliega** Workers, no toca `main`, no modifica ACL, no abre rutas nuevas ni altera `READY_FOR_CASES`.

## 2. Datos privados necesarios en el equipo que emite D06

Guardar fuera de Git una configuración como `C:\\private\\fable-fase7.env`. No subirla a GitHub, Google Drive compartido ni chat.

| Variable local | Procedencia / obligación |
|---|---|
| `D06_SIGNING_KEY` | Clave HMAC administrada por el emisor y por el verificador Python, **nunca** un secreto del Worker. Mínimo 32 bytes. Si la firma no coincide con el host verificador, D06 rechazará. |
| `CF_ACCESS_JWT_ASSERTION` | JWT humano **vigente** de la aplicación Cloudflare Access productiva. Debe contener `sub`, correo autorizado y `exp` con 120 segundos de vigencia restante; no basta con tener una cookie del navegador. |
| `D07_PROD_SYNTHETIC_ACCESS_SUB` | El mismo `sub` verificado, que además debe coincidir con el secreto del Worker `D07_GOOGLE_ACCESS_SUB`. |
| `D07_PROD_SYNTHETIC_RECEIPT_KEY` | Clave HMAC productiva del Worker, idéntica para verificar el recibo desde el emisor. Nunca imprimirla. |
| `D07_PROD_SYNTHETIC_DOC_ID` | Opcional para comparación; si se informa, debe ser el ID fijo `1yRckAaH3vcFSzTJJm5yFrZnF_xqlMoiSfluEVoABVEc`. |
| `GOOGLE_ACCESS_TOKEN` | OAuth Google temporal del usuario y cliente autorizado con permiso efectivo para leer el Doc. **Alternativamente:** los tres campos `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`; solo se usan localmente para refrescar el token. |
| `FABLE_D06_APPROVED_ENVELOPE_JSON` | Sobre JSON con política FableGuard aprobada previamente, o `FABLE_D06_ENVELOPE_POST_JSON` + `FABLE_D06_ENVELOPE_GET_JSON` si el verificador exige sobres distintos. No se generan políticas ficticias. |

Los cuatro secretos D07 cargados en el Dashboard permiten que el Worker funcione, **pero sus valores no pueden leerse desde el Worker para usarlos localmente**. El operador del emisor debe disponer de las copias privadas legítimas de las claves.

**Límite de autorización:** la sesión Access de navegador no puede ser extraída de un servidor por este script. El JWT humano debe recibirse por un canal seguro y el host emisor D06 debe disponer de su propia clave y un `envelope` aprobado. No copiar claves de staging ni inventar un sobre FableGuard.

## 3. Comandos PowerShell exactos (Windows, Node 22+)

Ejecutar desde la raíz del repositorio:

```powershell
npm ci --no-audit --no-fund
node --env-file="C:\\private\\fable-fase7.env" scripts/run-e2e-automated.js --plan
```

Cuando existan credenciales legítimas y el JWT humano vigente:

```powershell
$env:FABLE_FASE7_E2E_APPROVED = "SYNTHETIC_DRIVE_TEST_ONLY"
try {
  node --env-file="C:\\private\\fable-fase7.env" scripts/run-e2e-automated.js --execute
  $rc = $LASTEXITCODE
  Write-Host "Código de salida E2E: $rc"
} finally {
  Remove-Item Env:FABLE_FASE7_E2E_APPROVED -ErrorAction SilentlyContinue
}
```

El proceso genera y borra su JSON de solicitudes. **No se debe ejecutar** `scripts/e2e-production-synthetic.js --execute` con tokens estáticos de 30 segundos.

## 4. Interpretación y límites

El PASS esperado es:

```json
{
  "status": "PASS_CONTENT_HASH_AND_HMAC",
  "receipt_hmac_verified": true,
  "readback_verified": true,
  "at_rest_encryption_verified": false,
  "independent_chat_sessions_verified": false
}
```

También aparece el SHA-256 **real** del contenido, no un valor fabricado, y el código de salida cero. Este PASS acredita una operación de prueba con lecturas y comprobación independiente HMAC; **no equivale a firma final de Fase 7**.

**Advertencia de arquitectura verificable:** `src/d07-google-drive.mjs` graba la representación JSON de estado directamente en el documento Google Docs con `insertText`; no hay cifrado AES-GCM de ese texto en esa ruta. Por tanto, ninguna ejecución del script puede acreditar `at_rest_encryption_verified=true` respecto del documento. La fase final requiere tratamiento específico de ese requisito antes de habilitar expedientes reales.

Si falla la emisión/autorización D06 o el acceso Google, el programa debe fallar y no convertir un rechazo en PASS. Si un POST pudo haberse confirmado en Drive pero su respuesta se perdió, **no reintentarlo ciegamente**: un nuevo POST podría dejar operaciones pendientes y requiere conciliación.

## 5. Estado de evidencias

- Google Docs (lectura por conector, 2026-11-03): ID concreto encontrado, título `FABLE_FASE7_PRODUCTION_SYNTHETIC`, pestaña `t.0`, estado inicial lógico cero y `revisionId` nativo existente. No se copia el revisionId al repositorio porque cambia.
- La compilación, tests y despliegue del nuevo script **requieren CI actualizado**; el script no se ha ejecutado contra sistemas reales en este registro.
- Los gates adicionales de recuperación, accesos no autorizados y cifrado en reposo siguen abiertos. `PROMOTE=false`, `readyForCases=false`, `READY_FOR_CASES="false"`.

## 6. Sesión Access del navegador y origen de la política D06

Para peticiones protegidas por Cloudflare Access, el emisor utiliza el **token de aplicación** `CF_Authorization` del hostname `fable-razona-prod.aldofloresp.workers.dev`; no utilizar el token de sesión global de `odd-hat-efa1.cloudflareaccess.com`. Enviar cookie `CF_Authorization=<jwt>` y cabecera `cf-access-jwt-assertion` con el mismo JWT. Desde la aplicación navegador: Herramientas del desarrollador → Application → Storage → Cookies → hostname frontal → `CF_Authorization`; copiar solo a un archivo local protegido, nunca a chat, ticket, repo o captura. El Worker verifica el JWT. El emisor extrae el sujeto para ligar la atestación.

**El valor exacto de `FABLE_D06_APPROVED_ENVELOPE_JSON` no se obtiene ni deduce del código del emisor; depende de los campos y reglas de FableGuard en el verificador Python privado.** No utilizar `{}` ni `{"approved":true}` ni otro objeto inventado. Recuperar el JSON aprobado por el host emisor de staging/producción o por documentación formal de su política, con validación de correspondencia a método, caso, estado, operación y principal antes de ejecutar. La existencia de HMAC no implica aprobación FableGuard.
