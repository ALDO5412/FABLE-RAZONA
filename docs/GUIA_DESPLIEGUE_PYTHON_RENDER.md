# Guía visual: publicar Python D06-2 en Render sin terminal

Fecha: 2026-10-26. Solo staging/TEST. Esta guía prepara el host; no lo crea ni acredita por sí sola.

```mermaid
flowchart LR
 A[GitHub: rama de integración] --> B[Render: Docker / Python d06-2]
 C[GitHub Actions] --> D[Cloudflare: D06 Bridge]
 D -->|HTTPS /verify + token privado| B
 E[Health /healthz] --> B
```

## 1. Abrir Render y conectar GitHub

1. Abre [Render](https://dashboard.render.com/) y pulsa **Get Started / Sign Up**, o **Log In** si ya tienes cuenta.
2. Elige iniciar sesión con GitHub y autoriza la conexión.
3. En el Dashboard selecciona **New + → Web Service**.
4. En la fuente de código elige **Git Provider → GitHub**.
5. Si no aparece el repositorio, pulsa **Configure account / Configure GitHub**. En la instalación de Render selecciona **Only select repositories** y habilita únicamente **ALDO5412/FABLE-RAZONA**.
6. Vuelve a Render y pulsa **Connect** junto a ese repositorio.

Es un Web Service Docker, no Static Site ni Background Worker. Los nombres de botones pueden variar. [Documentación de Web Services](https://render.com/docs/web-services).

## 2. Completar el formulario del servicio

| Campo de Render | Valor |
|---|---|
| Name | `fable-python-staging`, o un nombre disponible equivalente |
| Branch | `integration/staging-deploy` |
| Language / Runtime | **Docker** |
| Root Directory | **Vacío** |
| Dockerfile Path | `d06-bridge-worker/Dockerfile.python` |
| Docker Build Context Directory | `.`, la raíz del repositorio |
| Docker Command | **Vacío**, para conservar el CMD del Dockerfile |
| Health Check Path, en Advanced | `/healthz` |
| Auto-Deploy | Puedes desactivarlo y usar **Manual Deploy → Deploy latest commit** para coordinar versiones |

La raíz debe quedar vacía: el Dockerfile copia `plugin-candidate/runtime` desde la raíz. Si usas `d06-bridge-worker` como raíz, esa copia fallará. [Dockerfile y contexto en Render](https://render.com/docs/docker).

Elige conscientemente el tipo de instancia mostrado en la web. Para el verificador con timeout de 1,5 segundos se necesita disponibilidad continua. **Free se suspende tras 15 minutos sin tráfico y tarda aproximadamente un minuto en arrancar**: puede servir para una primera prueba calentada, pero no acredita disponibilidad estable. Las instancias de pago no se suspenden por inactividad. No se ha contratado ningún plan desde esta tarea. [Limitaciones oficiales](https://render.com/docs/free), [comportamiento de instancias](https://render.com/docs/faq).

## 3. Pegar las variables en Environment

En **Advanced → Environment Variables**, o en la pestaña **Environment** después de crear el servicio:

1. Pulsa **Add Environment Variable** o **Add from .env**.
2. Usa los nombres y valores públicos de [RENDER_ENV_VARS.txt](RENDER_ENV_VARS.txt).
3. Sustituye los tres marcadores de claves con valores privados:

| Variable | Qué pegar |
|---|---|
| PORT | `8788` |
| D06_PORT | `8788` |
| D06_BIND_HOST | `0.0.0.0` |
| PYTHONDONTWRITEBYTECODE | `1` |
| PYTHONUNBUFFERED | `1` |
| D06_TRANSPORT_TOKEN | Exactamente la misma clave que guardarás con ese nombre en GitHub |
| D06_SIGNING_KEY | Exactamente la misma clave que guardarás con ese nombre en GitHub |
| D06_REVIEWER_KEY | Otra clave independiente; solo Render y el gestor privado del fiscal |

Las claves internas son cadenas aleatorias de 64 caracteres hexadecimales, diferentes entre sí. Conserva las anteriores si las tienes; GitHub no permite recuperar sus valores guardados. Si optas por claves nuevas, actualiza ambos extremos. No copies los valores `synthetic-*` de las pruebas.

No pegues claves reales en archivos del repositorio, issues, capturas públicas o logs. No subas credenciales de Google a Render. No reutilices la clave de firma como clave de revisión humana.

El servidor escucha en `0.0.0.0:8788` dentro del contenedor. Render publica HTTPS por su URL; no se añade `:8788` a esa URL. El código respeta `PORT`, y conserva `D06_PORT` como alternativa. [Puertos y variables](https://render.com/docs/web-services), [Health Checks](https://render.com/docs/health-checks).

## 4. Crear y comprobar el servicio

1. Pulsa **Create Web Service / Deploy Web Service**.
2. Espera a que el despliegue termine en **Live**.
3. En **Events / Deploys** comprueba que la rama es la de integración y que incluye el commit entregado con estos cambios.
4. Copia la dirección que Render muestra arriba, por ejemplo `https://fable-python-staging.onrender.com`. El nombre exacto lo determina Render.
5. Abre esa dirección terminada en **/healthz** en el navegador.
6. Debes ver únicamente `{"ok":true}`. Esa sonda no verifica firmas ni certifica D06.
7. Abrir **/verify** en el navegador hace un GET y devuelve 404: es normal. La verificación requiere POST, token privado y contexto firmado; Actions hará esa comprobación.

Si la compilación no encuentra `plugin-candidate/runtime`, corrige raíz/contexto. Si no detecta un puerto, revisa `PORT=8788`, `D06_BIND_HOST=0.0.0.0` y el CMD. Si el servicio está Free y dormido, una primera apertura puede tardar; no aumentes timeouts ni retires autenticación para ocultarlo.

## 5. Conectar Render con GitHub Actions

1. Abre **GitHub → ALDO5412/FABLE-RAZONA → Settings**.
2. En la izquierda: **Secrets and variables → Actions → Secrets**.
3. Pulsa **New repository secret**.
4. **Name:** `PYTHON_VERIFIER_URL`.
5. **Secret:** tu URL real de Render terminada exactamente en `/verify`, por ejemplo `https://fable-python-staging.onrender.com/verify`.
6. Pulsa **Add secret**.
7. Comprueba que `D06_TRANSPORT_TOKEN` y `D06_SIGNING_KEY` de GitHub son idénticos a los de Render. Si no conservas el valor previo, sustituye ambos lados con el mismo juego nuevo.

No crees otro secreto `PYTHON_VERIFIER_TOKEN`: el workflow instala ese nombre **en el Worker Bridge**, tomando el valor de `D06_TRANSPORT_TOKEN`. La URL no se fija en el código ni en TOML.

## 6. Lanzar el flujo completo desde la web

Continúa en [GITHUB_STAGING_RUNBOOK.md](GITHUB_STAGING_RUNBOOK.md). Actions:
- valida la sesión humana Access y el consentimiento Google;
- comprueba `/healthz` y exige PASS firmado del host `d06-2`;
- prepara un Doc TEST, despliega los tres Workers e inyecta sus secretos;
- realiza POST/GET, lectura directa de Docs y verificación criptográfica del recibo.

Un fallo en el host detiene el flujo antes del despliegue Cloudflare. Render no se despliega automáticamente por ese workflow: debes haberlo puesto **Live** con la misma rama/versión y claves. No se usa túnel temporal.

**Estado de esta entrega:** configuración y pruebas locales; Render y Cloudflare reales pendientes de ejecución. No hay autorización para expedientes reales.
