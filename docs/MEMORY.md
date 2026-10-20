# Memoria de FABLE RAZONA

## Configuración del proyecto

`src/project-memory.ts` contiene las reglas autorizadas del proyecto, sin antecedentes de expedientes ni credenciales. El Worker importa este módulo y sirve su contenido en `GET /api/memory` únicamente tras validar la firma, emisor, audiencia y correo del JWT de Access. Esta memoria es de solo lectura, versionada en Git y forma parte de cada despliegue; no depende de la continuidad de un proceso en Cloudflare.

`GET /api/health` informa su versión y los límites reales de persistencia. Ambos endpoints y la raíz requieren autenticación. `/healthz` es una sonda pública mínima sin datos del proyecto.

Esto habilita la consulta de reglas del proyecto. No existe todavía un motor de conversación ni un pipeline de análisis que las use para generar respuestas. No se afirma que una memoria de ChatGPT haya sido habilitada.

## Memoria de expedientes y conversaciones

Permanece deshabilitada. Drive es el repositorio operativo canónico de estados y evidencias según la skill FABLE. No se han creado almacenes alternativos, incorporado expedientes ni importado conversaciones.

Antes de habilitarla hacen falta: integración autorizada de Drive en el Worker; identificación `case_id`/`state_id`; control de acceso y revisión; escritura con control de revisión; idempotencia; lectura posterior con recibo verificable; pruebas de aislamiento con datos sintéticos. Un booleano de configuración no reemplaza esas comprobaciones.

## Verificación

`npm ci`, `npm run check`, `npm test` y `npx wrangler deploy --dry-run` validan el código. Las pruebas cubren lectura de reglas tras una nueva carga del módulo, inmutabilidad, estados de memoria, denegación sin identidad y rechazo de token malformado. No prueban un inicio de sesión real ni persistencia en Drive.

Después de desplegar: iniciar sesión como `aldofloresp@gmail.com`; consultar `/api/memory` y comprobar `projectRules.enabled: true`, `caseMemory.enabled: false` y la versión `2026-10-20.1`. Repetir sin sesión y comprobar que Access exige autenticación. La presencia de código en GitHub no prueba que Cloudflare lo haya desplegado.
