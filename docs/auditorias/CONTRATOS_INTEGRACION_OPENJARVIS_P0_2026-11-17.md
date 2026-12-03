# Contratos de integración institucional P0 — OpenJarvis (diseño; NO CONECTAR)
Fecha: 2026-11-17. Rama `audit/openjarvis-isolation-20261114`. Estado `VALIDATION_PENDING`, `READY_FOR_CASES=false`.

## 1. Identidad institucional — `InstitutionalTokenVerifier.verify(token: str) -> str`
Proveedor obligatorio: middleware servidor confiable, nunca JSON de solicitud. Token Bearer de identidad institucional firmado. Verificar criptográficamente firma (JWKS/PKI institucional con algoritmo permitido, sin `none`), `iss`, `aud`, `exp`, `nbf`, `iat`, `jti`/revocación y estado de sujeto; tolerancia horaria acotada; política de rotación y caché de claves con expiración. Retornar `sub` no vacío únicamente tras validación íntegra; cualquier error debe producir excepción sin exponer el token. No aceptar tokens autodeclarados, ni fallback local. No existe integración institucional en esta rama.

## 2. ACL servidor — `ServerAuthorization`
`is_synthetic_case(case_id: str) -> bool`: consulta catálogo servidor confiable, no inferencia por prefijo.
`can_read_case(subject: str, case_id: str) -> bool`: consulta ACL servidor con identidad validada, tenant/organización, vigencia, estado y permiso explícito de lectura/ejecución experimental; denegación por defecto, separación de funciones, y transacción consistente con el catálogo sintético. Errores/timeouts deben denegar. El principal y ACL se inyectan exclusivamente por el servidor. La ruta experimental debe aplicar `authorize_synthetic_request` antes de crear el agente o cargar modelo. Sin endpoints habilitados.

## 3. KMS — `KeyManagementService`
`encrypt_data_key(plaintext_key: bytes, *, context: bytes) -> tuple[str, bytes]`: envuelve DEK aleatoria AES-256 mediante KEK administrada por KMS institucional; retorna identificador de versión de clave `key_id` y DEK envuelta. Debe autenticarse mediante identidad de workload efímera, autorizar el contexto, auditar operación, impedir exportación de KEK y borrar buffers temporales según capacidades del runtime.
`decrypt_data_key(key_id: str, wrapped_key: bytes, *, context: bytes) -> bytes`: unwrap únicamente con política de identidad/expediente, contexto autenticado idéntico y versión autorizada; rechazar clave, versión, contexto, integridad y permisos incorrectos.
**Rotación obligatoria:** versión KEK nueva y activación atómica para nuevas escrituras; mantener temporalmente versiones previas de solo descifrado; rewrap de DEK existentes con operación controlada, registro de versión anterior/nueva y recibo de auditoría; prueba de lectura tras rewrap; revocación segura al finalizar ventana de migración y respaldo. Documentar SLA, fallos y rollback; nunca almacenar KEK o DEK en variables de entorno ni código. El protocolo Python actual no incluye método `rotate`: se requiere API administrativa separada y acreditación de rotación antes de cierre.

## 4. Auditoría inmutable — `AppendOnlyAuditSink.append_and_ack(event: AuditEvent) -> str`
Evento mínimo: `event_id` UUID, `trace_id` propagado desde gateway, `actor_id`, `synthetic_case_id`, `occurred_at` UTC, `outcome`, `duration_ms`. Exigir correlación estable, unicidad/idempotencia de `event_id`, esquema versionado, integridad y orden verificables. Sink externo independiente con retención WORM/append-only, RBAC: proceso OpenJarvis únicamente `append`, consulta exclusiva a rol auditor y ningún `update/delete`; test negativo debe demostrar denegación de modificación.
**Atomicidad:** contrato de `append_and_ack` no garantiza atomicidad entre la inferencia y su registro. Para acreditar P0-3 diseñar y probar `PREPARED` durable antes de invocación y `COMPLETED/FAILED` durable después, con idempotencia, reconciliación de huérfanos y fallo cerrado cuando no exista acuse previo. No proclamar transacción ACID entre modelo y sink sin coordinador/outbox y evidencia de recuperación. El contrato actual es solo un esqueleto y requiere rediseño antes de integración.

## 5. Pruebas y evidencia exigida
- CI `python -m unittest -v tests/test_openjarvis_p0_contracts.py tests/test_openjarvis_p0_crypto.py`: dobles sintéticos, nunca acreditación de proveedor real.
- E2E aislamiento: `python /fable/tests/openjarvis_isolation_negative.py` dentro de Docker `--network none --read-only --cap-drop ALL --security-opt no-new-privileges`; JSON `isolation-negative.json` con rechazo de escritura fuera de allowlist, escritura a modelo, conexión externa y syscall `unshare(CLONE_NEWNS)`, y cero capabilities efectivas.
- Para cerrar: tests con verificador y ACL institucionales reales, KMS real y rotación, sink externo WORM con denegación de update/delete y protocolo de atomicidad; auditoría independiente de logs y artefactos.

**Prohibiciones:** no conectar servicios reales en esta iteración; no modificar `run_openjarvis()`; no habilitar `READY_FOR_CASES`; no merge, despliegue, firma, notificaciones, Human Gate ni expedientes reales. P0-1 a P0-4 siguen ABIERTOS.
