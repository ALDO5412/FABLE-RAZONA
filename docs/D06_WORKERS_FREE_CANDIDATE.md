# D06: candidato privado en Workers Free
     
Este candidato reutiliza el verificador Python y la política del PR #39. El
servicio solo acepta el contrato interno del Worker canónico. No añade otro
motor de memoria ni otra D1. El paquete no habilita workers.dev, URL de vista
previa, ruta ni dominio. No desplegar ni enlazar a producción.

## Preparación
     
Desde `plugin-candidate/runtime` ejecutar los tests Python existentes y, con
Wrangler 4.170.0, `wrangler deploy --dry-run --config wrangler.d06-free.toml`.
El build verifica el SHA-256 de policy.json contra el contrato canónico y
empaqueta los mismos bytes, sin incluir credenciales. Nunca confirmar secretos
en el repositorio.
     
## Puertas antes de reemplazar Render
     
- Verificar que la cuenta esté en Workers Free y que pueda alojar el Worker sin
  generar gasto. Medir CPU y latencia con carga representativa, incluidos
  arranque en frío, payloads válidos de mayor tamaño y peticiones concurrentes.
- Confirmar que el requisito de independencia de infraestructura permita que
  ambos Workers estén en Cloudflare. Esta topología no acredita un segundo
  proveedor. No sustituir proveedores jurídicos ni acreditar su independencia
  con este cambio.
- Provisionar únicamente secretos nuevos de pruebas en el candidato y su
  invocador autorizado. No tocar credenciales vigentes ni Workers históricos.
  Preservar la D1 canónica y las restricciones de acceso al invocador.
- Confirmar versión desplegada, ausencia de exposición pública e identidad del
  destino privado antes de cambiar `D06_VERIFIER` en el entorno aislado.
- Ejecutar una transacción TEST por el enlace privado y confirmar el resultado
  en D1; verificar por separado transporte, persistencia y controles legales.
  La falta de proveedores confiables debe mantener cerrado el control legal.
- No suspender ni dar de baja Render hasta que el candidato supere los
  controles, exista reversión verificada y se autorice el retiro del servicio.

## Prueba local de transporte
     
Se usa el SDK incluido de Python en workerd, seleccionado explícitamente en
la configuración. La prueba usa un invocador local separado, un enlace de
servicio y claves de ejemplo, jamás las credenciales del proyecto. Con
workerd 1.20261129.1 y su bundle Pyodide oficial, copiar \`local.capnp\` y
\`caller.mjs\` de \`tests/fixtures/d06-workers-free\` al directorio del
empaquetado. Desde allí levantar \`workerd serve local.capnp\`. Luego, desde
\`plugin-candidate/runtime\` ejecutar
\`PYTHONPATH=. python3 ../../tests/fixtures/d06-workers-free/smoke.py\`.
     
Esta prueba no mide la cuota de CPU en la nube ni prueba Access o la D1
remota. Un HTTP 200 con decisión legal FAIL acredita que el rechazo
autenticado llegó a través del enlace, no que la solicitud jurídica se aprobó.
