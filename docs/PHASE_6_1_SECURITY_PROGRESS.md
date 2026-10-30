# FASE 6.1 — avance D06, sin certificación de producción

Se implementan nonce firmado de uso único y consumo atómico SQLite entre procesos del mismo host/volumen, ventana máxima de 60 segundos (también rechaza timestamps futuros) y verificación con clave actual más D06_SIGNING_KEY_PREVIOUS. Emisión siempre con clave actual. Errores internos producen FAIL y el endpoint /verify existente responde 403.

Rotación: cargar clave anterior y actual en host, cambiar emisor a actual, esperar al menos 60 segundos más duración máxima de peticiones y retirar anterior. No se rotaron secretos ni se desplegó.

D06_NONCE_DB debe apuntar a almacenamiento persistente privado compartido por todos los procesos verificadores. El valor por defecto /tmp es solo para pruebas; no soporta múltiples instancias con discos independientes ni reinicios que eliminen el archivo. Una topología distribuida necesita un backend transaccional compartido antes de producción.

La validación JWT interna RS256, AUD, issuer, exp, sub y propietario ya existe en src/index.ts y tiene pruebas de JWT firmados en tests/auth-signed-runtime.test.mjs. No se sustituye por confianza perimetral.

PENDIENTE: cifrado homogéneo AES-256-GCM con clave maestra dedicada para metadatos D1/KV/DO, migración verificada de datos y backups, pruebas adversariales de esos límites y validación completa de integración. El vault OAuth ya usa AES-GCM, pero deriva su clave del secreto OAuth; esto no satisface por sí solo la separación de clave maestra requerida.

Esta entrega es parcial: no cierra FASE 6.1 ni autoriza datos reales.
PROMOTE=false
readyForCases=false
RELEASE_STATUS=VALIDATION_PENDING
