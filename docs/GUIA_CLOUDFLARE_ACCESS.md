# Cloudflare Access — guía visual para Aldo

Fecha de contraste documental: 2026-10-23. No se inspeccionó ni modificó el panel de la cuenta.

Objetivo: proteger **https://fable-razona-staging.aldofloresp.workers.dev** y permitir exclusivamente **aldofloresp@gmail.com**. Cuenta del proyecto: `3543787b81dd7a1931a127706f3b1848`. No actuar sobre `fable-razona` de producción.

## 1. Localizar el frontal y activar protección

Ruta visual recomendada para este hostname workers.dev:

```text
Cloudflare Dashboard
  → Cuenta del proyecto
  → Workers & Pages
  → fable-razona-staging
  → Access
  → Protect this Worker behind Access
  → All traffic
  → Authentication policy
  → Apply Access
```

1. Confirmar primero en **Settings → Domains & Routes** que el hostname es el de staging.
2. Si la pestaña **Access** ya muestra una aplicación, abrir su configuración en vez de crear otra.
3. La opción **All traffic** protege las URLs asociadas al Worker, incluidos previews. No elegir **Previews only**, porque dejaría fuera la URL solicitada.
4. Si el asistente inicial solo ofrece pertenencia a la cuenta o dominio de email, completar inmediatamente la restricción por correo exacto del paso 2; no considerar terminado el control con una regla general.

La documentación actual sitúa la protección de un Worker en esa pestaña y diferencia el alcance de Worker del de un único hostname. [Fuente oficial](https://developers.cloudflare.com/workers/configuration/cloudflare-access/).

## 2. Aplicación y política de un solo correo

```text
Zero Trust
  → Access controls (o Access)
  → Applications
  → Aplicación correspondiente a fable-razona-staging
  → Configure
  → Access policies
  → Create policy / Edit policy
```

Configurar y guardar:

| Campo | Valor |
|---|---|
| Application name | FABLE RAZONA — Staging |
| Policy name | Solo Aldo |
| Action | Allow |
| Include — Selector | Emails |
| Include — Value | aldofloresp@gmail.com |

Revisar todas las políticas de esa aplicación: retirar reglas que permitan otros usuarios, `Everyone`, el dominio completo `gmail.com` o `Bypass`. Seleccionar un proveedor de autenticación disponible, como Google u One-time PIN, y guardar la aplicación.

Alternativa por hostname: **Applications → Create new application / Add an application → Self-hosted and private / Self-hosted → Add public hostname**; hostname exacto sin `https://`, Path vacío para abarcar todas las rutas. Si el formulario exige un dominio propio y no acepta workers.dev, volver al paso 1; no inventar DNS o crear un túnel para este frontal. Evitar aplicaciones solapadas con AUD distintos.

Cloudflare documenta ese formulario y las políticas Allow; los nombres de botones pueden variar con la versión del panel. [Fuente oficial](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/).

## 3. Copiar el AUD y alinear el Worker

```text
Zero Trust → Access controls → Applications
  → Configure de la aplicación efectiva
  → Additional settings
  → Application Audience (AUD) Tag
```

Copiar el AUD; después abrir **Workers & Pages → fable-razona-staging → Settings → Variables and Secrets → ACCESS_AUD → Edit**, pegar el valor y guardar/aplicar la versión resultante. El AUD identifica la aplicación; el Worker lo exige al validar el JWT. [Ubicación oficial del AUD](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/).

En el repositorio, el valor declarado es:

```text
ACCESS_AUD=2fa6ba23fcf7a22cede5d167e5b1f474c0ced3d9bee57589723da2b6b803a521
ACCESS_TEAM_DOMAIN=odd-hat-efa1.cloudflareaccess.com
```

No asumir que siguen siendo los valores efectivos. Confirmar el dominio del equipo Zero Trust y el AUD realmente creado. Si difieren, actualizar **también** `wrangler.staging.toml` en `integration/staging-deploy`, manteniendo producción separada, para evitar que un deploy posterior restaure valores antiguos. Esta guía no ejecuta ese cambio.

## 4. Verificación humana y diagnóstico

1. Abrir la URL staging en una ventana privada. Sin sesión debe pedir autenticación o bloquear. Un redirect al login es válido; no exigir 403 en esta capa.
2. Entrar como Aldo. Sin atestación D06, una ruta protegida puede devolver el JSON **403 D06_VERIFICATION_DENIED**. Eso es compatible con haber superado Access: D06 sigue cerrado.
3. Probar otra identidad no autorizada: debe quedar bloqueada antes de los datos del Worker. No añadirla temporalmente a Allow para convertir esa prueba en éxito.
4. Revisar URLs alternativas y previews; con protección por hostname cubrirlas o deshabilitarlas. Mantener D06/D07 como backends sin rutas públicas.
5. Registrar fecha, hostname, aplicación, AUD, política y resultados; no guardar JWT, cookies, PIN o secretos en capturas o Git.

Comando de observación anónima en PowerShell, sin seguir redirects:

```powershell
$url = 'https://fable-razona-staging.aldofloresp.workers.dev/api/d07/memory?case_id=FABLE-TEST-STAGING-2026&state_id=TEST-STAGING-STATE'
curl.exe --silent --show-error --output NUL --write-out '%{http_code}' $url
```

| Síntoma | Revisar |
|---|---|
| 302 hacia login | Autenticación Access pendiente; no es un PASS de la aplicación. |
| 403 HTML de Access | Política e identidad; no equivale a error D06 del handler. |
| 401 JSON UNAUTHORIZED | AUD, issuer/team domain, JWT humano y vigencia. |
| 403 JSON D06_VERIFICATION_DENIED | Gate D06 denegó; no quitarlo para probar memoria. |
| CASE_ACCESS_DENIED después de D06 | ACL TEST con el sub Access, no con el email. |

El código mantiene el smoke positivo HTTP/HMAC como NOT_TESTED por la deuda de contexto descrita en FASE 4. Configurar Access no la resuelve, no certifica Drive y no habilita expedientes reales.

## 5. Lista de finalización

- [ ] Cuenta y Worker staging correctos.
- [ ] Protección aplicada a la URL solicitada y sus alternativas pertinentes.
- [ ] Allow únicamente para el correo de Aldo; sin Bypass ni reglas amplias.
- [ ] Proveedor de autenticación comprobado y AUD/issuer coherentes en panel y configuración staging.
- [ ] Pruebas de Aldo y otra identidad registradas sin credenciales.
- [ ] Token temporal administrativo revocado y secreto administrativo GitHub eliminado después de su uso; no confundirlo con claves internas D06/D07.

Estado al publicar esta guía: **CONFIGURACIÓN HUMANA PENDIENTE / VERIFICACIÓN REMOTA NOT_TESTED**.
