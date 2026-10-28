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
el protocolo del mismo helper de preflight. Evidencia de la ejecución remota se
añadirá solamente después de consultar su resultado y recibo.
