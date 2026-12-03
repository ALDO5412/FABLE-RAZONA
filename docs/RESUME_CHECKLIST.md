# Reanudación de FABLE RAZONA

Rama: `integration/staging-deploy`. PR: https://github.com/ALDO5412/FABLE-RAZONA/pull/10
Estado: VALIDATION_PENDING. Repositorio preparado para revisión y reanudación;
no certificado para expedientes reales. No fusionar ni desplegar producción.

## 1. Resolver autenticación de Python

Evidencia: run 40668968744; Access PASS, Python PYTHON_VERIFY_HTTP_401.
Instalar/conectar Render mediante el plugin ofrecido y verificar acceso al
servicio FABLE, endpoint y revisión desplegada. Cotejar la configuración de
D06_TRANSPORT_TOKEN con la fuente segura usada por GitHub; no publicar valores.
No cambiar D06_SIGNING_KEY, políticas ni protecciones para evitar el 401.
Si no se dispone de acceso a los valores por el canal administrativo, documentar
esa limitación antes de diseñar una rotación coordinada; no inventar coincidencias.

Comprobar la corrección exclusivamente con el diagnóstico sin almacenamiento:

```sh
gh workflow run staging-deploy.yml --repo ALDO5412/FABLE-RAZONA \
  --ref integration/staging-deploy \
  -f diagnostics_only=true -f maintenance=DIAGNOSTICS_ONLY \
  -f bootstrap_drive_vault=false -f run_d1=false -f run_recovery=false
```

Exigir Access PASS y Python firmado d06-2 PASS. Un health 200 no basta. Consultar
el run y descargar/verificar el artefacto; no inferir éxito del comando dispatch.
Si el JWT Access caducó, renovarlo mediante el login del titular y GitHub Secrets;
no sustituirlo por un principal de máquina ni pedirlo por chat.

## 2. Resolver el grant Google

Evidencia: tres rechazos GOOGLE_REFRESH_HTTP_400_INVALID_GRANT; último run
40667896348. Emitir consentimiento OAuth offline autenticado con la cuenta y
cliente web de staging correctos; scopes mínimos openid/email/drive.file.
Comprobar el refresh con Google y guardar el nuevo refresh token exclusivamente
en GitHub Secrets → GOOGLE_REFRESH_TOKEN. No usar access token ni authorization
code en ese campo. El conector Drive no exporta ese grant de la aplicación FABLE.
No volver a ejecutar el despliegue con el grant rechazado sin nueva evidencia.

## 3. Reanudar integración, una vez resueltos los dos controles

Verificar de nuevo la pausa efectiva de todos los escritores/clientes staging;
la confirmación anterior no prueba que una futura ventana siga abierta. Mantener
fuera los expedientes reales y comprobar la vigencia del JWT humano.

```sh
gh workflow run staging-deploy.yml --repo ALDO5412/FABLE-RAZONA \
  --ref integration/staging-deploy \
  -f diagnostics_only=false -f maintenance=STAGING_ONLY \
  -f bootstrap_drive_vault=true -f rotate_receipt_key=false \
  -f run_d1=true -f run_recovery=true
```

El ensayo D13 usa clones desechables; revisar sus límites antes de ejecutarlo
(FASE6_SECURITY_AND_REMOTE_TESTS.md). No equivale a restaurar el vault OAuth,
DO o Drive completos. No rotar D07_RECEIPT_KEY sin plan de compatibilidad.
Los pendientes antiguos sin intent_signature requieren conciliación con evidencia
externa; nunca emitirles un recibo automáticamente. Ver D07_WRITE_INTENT_HARDENING.md.
Ante fallo de código/configuración, corregir y probar antes de reintentar, máximo
tres intentos; no repetir creación ambigua de Doc ni cambiar operation_id para
ocultar incertidumbre. Conservar recibos y errores exactos saneados.

## 4. Cierre y certificación

Exigir evidencia remota de aislamiento, CAS/idempotencia, auditoría, reinicios,
recuperación y ausencia de regresión. Distinguir el harness HTTP sintético de
dos conversaciones reales ChatGPT y del plugin efectivamente publicado.
Actualizar DEFECT_REGISTER solo con los cierres comprobados. Crear
FASE4_INTEGRATION_CERTIFIED.md únicamente cuando todos sus controles estén
acreditados; el despacho del workflow o sus archivos no certifican la integración.
D08/D11/D12 conservan su estrategia en REPAIR_STATUS_20261028.md sin ejecutarse.

## Verificación de entrega y recuperación

CI y resultados: REPAIR_TEST_REPORT_20261028.md. Última suite ampliada: 119 PASS;
artefactos independientes prueban los bloqueos, no su resolución.
Inventario: `python3 scripts/repository-inventory.py`; hashes finales en
docs/evidence/repair-20261028/inventory.json.
Árbol de trabajo limpio y todos los cambios en la rama de integración.
Backups privados locales: `/workspace/fable-recovery-20261028/`.
Historial Git conserva los originales y la resolución del conflicto del workflow.
