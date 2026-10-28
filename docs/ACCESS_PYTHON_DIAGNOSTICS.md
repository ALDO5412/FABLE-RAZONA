# Diagnóstico Access/Python independiente de OAuth

El preflight de despliegue permanece fail-closed: exige Access, Google y Python
antes de preparar Drive o desplegar. Para investigar D06 cuando Google está
bloqueado existe un modo de diagnóstico separado en el mismo workflow.

```sh
gh workflow run staging-deploy.yml --repo ALDO5412/FABLE-RAZONA \
  --ref integration/staging-deploy \
  -f diagnostics_only=true -f maintenance=DIAGNOSTICS_ONLY \
  -f bootstrap_drive_vault=false -f run_d1=false -f run_recovery=false
```

`diagnose` y `deploy` son jobs mutuamente excluyentes. Este modo no requiere
pausa de escritores porque no modifica almacenamiento ni despliega. No acepta
DIAGNOSTICS_ONLY para ejecutar el job de despliegue. El modo normal mantiene
su confirmación STAGING_ONLY y la pausa efectiva antes de cualquier mutación.

El diagnóstico recibe solamente STAGING_ACCESS_JWT, D06_SIGNING_KEY,
D06_TRANSPORT_TOKEN y PYTHON_VERIFIER_URL, en el step que los necesita.
No recibe credenciales Google ni token Cloudflare. Nunca imprime el JWT,
firmas, URL privada, principal o claves. Primero valida firma/issuer/audience,
email/sub/exp Access (al menos 120 segundos por ser una operación breve sin
deploy). Sin identidad verificada no llama a Python. Después ejecuta la misma
comprobación firmada d06-2 de contexto, policy hash y latencia del preflight.
La salud HTTP por sí sola no se acepta como verificación.

Salida: access-python-diagnostics.json con estado por comprobación, run,
commit y errores saneados. Google, service binding del Worker y Drive E2E
quedan expresamente NOT_TESTED; readyForCases=false incluso si ambos probes pasan.
El workflow falla si falla cualquiera de los controles, y conserva el artefacto
saneado durante siete días. No habilita expedientes ni cierra D06 integrado.

Pruebas locales: configuración sin credenciales Google/Cloudflare; corte antes
de Python si falla Access; rechazo de contexto/version/policy incorrectos;
omisión de mensajes sensibles. El resto de la suite comprueba la firma real y
el protocolo del mismo helper de preflight.

## Ejecución remota verificada — 2026-10-28

Run: https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/40668968744
Commit: 72fef9967b2691738d5ee49e2eda29f3b4643df5. Job diagnose: 122750602020.
Job deploy: SKIPPED. Access: PASS. Python: FAIL, `PYTHON_VERIFY_HTTP_401`.
La sonda de salud devolvió HTTP 200 antes de la petición autenticada; la salud
no acredita firma ni versión del servicio. Google/Drive/service binding: NOT_TESTED.

Artefacto 12807636647 (544 bytes), digest ZIP comprobado:
`9e705819e23de4cf2769ae5fdcf1e606073cce1ce993bee1f3976d06b8acb5eb`.
Se verificaron la única entrada, identidad del run y SHA del commit. Copia saneada:
`docs/evidence/repair-20261028/access-python-diagnostics.json`.

El 401 identifica un rechazo de autenticación de transporte. En el servidor de
este repositorio, ese estado corresponde a D06_TRANSPORT_TOKEN ausente/corto o
distinto del Bearer recibido; no prueba por sí solo qué configuración o versión
está ejecutando el host remoto, ni descarta una respuesta de un intermediario.
No se ha alcanzado el control de firma D06; su resultado sigue NOT_TESTED.

Siguiente comprobación: inspeccionar en Render el servicio y endpoint configurados,
la revisión desplegada y la vinculación segura de D06_TRANSPORT_TOKEN con GitHub;
mantener D06_SIGNING_KEY, políticas y autenticación. Corregir únicamente una
discrepancia acreditada y repetir este diagnóstico antes del E2E. No rotar claves
a ciegas ni insertar un token conocido públicamente.

Se encontró Render en el directorio de plugins, pero no está instalado/conectado
en esta sesión. Se ofreció su conexión para inspección administrativa; ello no
equivale a tener acceso a la cuenta. OAuth Google sigue siendo otro bloqueo.
