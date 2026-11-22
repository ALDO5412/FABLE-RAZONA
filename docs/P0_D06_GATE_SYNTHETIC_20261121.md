# FABLE — Acreditación de mediación sintética D06 en la rama aislada

## Alcance
Ruta afectada: `/api/tests/synthetic-memory` en `src/index.ts`.
No se habilita ninguna operación sobre expedientes reales.

## Orden efectivo de controles
1. Cloudflare Access: `authorizePrincipal` verifica el JWT firmado y extrae `sub`.
2. Lectura del esquema de prueba en `ensureMemoryReady` (solo consultas de esquema; sin lectura de expedientes).
3. Servicio `D06_VERIFIER` del host: `mediate(request, env, principal.sub)`. Si falta token, binding o verificación válida devuelve 403, sin invocar el manejador.
4. La autorización sintética del caso procede de la configuración del servidor `SYNTHETIC_AUTHORIZED_CASE_ID`, no del cuerpo HTTP.
5. `syntheticMemory(request,env,principal.sub)` registra el identificador verificado como actor de la auditoría.

## Pruebas incorporadas
`tests/memory-d06-gate.test.mjs`: binding ausente, token ausente, respuesta falsificada para otro principal, respuesta PASS válida ligada al hash, nonce y principal.

## Límites y seguridad
- El servicio real `D06_VERIFIER` no ha sido provisionado ni conectado a Cloudflare en este cambio.
- El test usa un doble sintético de D06; no demuestra comportamiento del verificador Python productivo.
- Los recibos HMAC del módulo `synthetic-signed-memory.ts` no están expuestos por la ruta del Worker. La integración completa de los cinco controles P0 sigue pendiente.
- Un acceso HTTPS real requiere JWT verificable, políticas de Cloudflare Access, configuración privada D06 y D1 remota de pruebas.
- No aplicar las credenciales o binding D1 productivos a estas pruebas.

## Estado de liberación
`VALIDATION_PENDING`; `READY_FOR_CASES=false`. Sin merge, despliegue ni expedientes reales.
