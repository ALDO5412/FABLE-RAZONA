# OpenClaw para revisión técnica de FABLE RAZONA

El agente `fable-tecnico` revisa el código del PR #39 y ejecuta sus pruebas locales. Usar un perfil dedicado de OpenClaw y una copia de trabajo desechable del repositorio, sin credenciales Git, archivos de variables de entorno, expedientes ni conexiones a Cloudflare, Render o Drive. El agente puede proponer un diff en su respuesta. El operador aplica cualquier cambio en su flujo Git normal.

## Preparar la copia de trabajo

El operador obtiene la rama `architecture/fable-adaptive-intelligence-v1`, registra el SHA de `HEAD` y prepara una copia limpia a partir de ese commit. Usar `git archive HEAD` desde el repositorio para exportar únicamente archivos versionados al directorio dedicado. Revisar el contenido antes de entregarlo al agente.

En la copia dedicada, con Node.js 22, el operador ejecuta `npm ci` para preparar las dependencias. Usar una preparación compatible con la arquitectura y el sistema del contenedor, ya que Wrangler y algunas dependencias seleccionan binarios por plataforma. La copia se monta en el sandbox con escritura para permitir los artefactos de pruebas. Las escrituras mediante comandos se limitan a esa copia desechable.

## Perfil dedicado de OpenClaw

Usar esta configuración en un perfil dedicado y sustituir la ruta absoluta. Configurar el proveedor de modelo que utilice ese perfil por el mecanismo normal de OpenClaw. La configuración no vincula canales ni monta otras carpetas. El sandbox de herramientas opera sin red y la ejecución elevada queda deshabilitada.

```json
{
  "agents": {
    "entries": {
      "fable-tecnico": {
        "workspace": "/RUTA/ABSOLUTA/fable-openclaw",
        "sandbox": {
          "mode": "all",
          "backend": "docker",
          "scope": "agent",
          "workspaceAccess": "rw",
          "docker": {
            "image": "node:22-bookworm",
            "network": "none",
            "readOnlyRoot": true,
            "env": {
              "WRANGLER_SEND_METRICS": "false"
            }
          },
          "browser": {
            "enabled": false
          }
        },
        "tools": {
          "allow": [
            "read",
            "exec",
            "process"
          ],
          "deny": [
            "write",
            "edit",
            "apply_patch",
            "browser",
            "nodes",
            "gateway",
            "cron"
          ],
          "elevated": {
            "enabled": false
          }
        }
      }
    }
  },
  "tools": {
    "elevated": {
      "enabled": false
    }
  }
}
```

## Comprobar el aislamiento y ejecutar pruebas

En el perfil dedicado, ejecutar `openclaw sandbox explain --agent fable-tecnico --json`. Comprobar modo `all`, backend Docker, red `none`, ejecución elevada deshabilitada y que el único código del proyecto montado corresponda a la copia dedicada. Verificar que Docker pueda iniciar la imagen `node:22-bookworm`. Si el aislamiento efectivo difiere, detener la activación del agente hasta corregirlo.

Pedir al agente que ejecute, desde su workspace y en este orden:

```sh
npm run check
npm test
npx --no-install wrangler deploy --dry-run
npx --no-install wrangler deploy --dry-run --config tests/fixtures/wrangler.memory-v2.toml
```

Registrar el SHA preparado por el operador, los comandos, sus códigos de salida y los fallos reproducibles. Un resultado local solo acredita la ejecución local. El estado de D06, D1 remota y el despliegue final siguen determinados por los controles del PR #39.

## Referencias

- [Configuración por agente](https://docs.openclaw.ai/gateway/config-agents/entries-and-multi-agent)
- [Configuración del sandbox](https://docs.openclaw.ai/gateway/config-agents/sandbox)
- [Comprobación del sandbox](https://docs.openclaw.ai/sandbox)
