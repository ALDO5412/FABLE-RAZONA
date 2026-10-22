Fecha: 22-10-2026. Alcance: candidato sintético local. RELEASE_STATUS=VALIDATION_PENDING. Sin modificación de producción, maestros Drive ni plugin publicado.

# Pruebas y registros
Directorio: docs/evidence/integral-20261022/. Los logs están asociados al mismo commit que este informe. No contienen credenciales ni expedientes.

| ID | Código/comando | Esperado | Observado / alcance |
|---|---|---|---|
| T01 | npm ci; npm run check | instalar/compilar | PASS local |
| T02 | npm test | suite completa sin fallas | 54/54 PASS |
| T03 | unittest plugin-candidate/tests | regresión overlay | 52/52 PASS |
| T04 | archivo plugin 4.3.1 + overlay, unittest tests | paquete completo | 72/72 PASS; publicado sin overlay 65/65 |
| T05 | wrangler deploy --config wrangler.staging.toml --dry-run | compilar sin desplegar | PASS |
| T06 | synthetic-d1-runtime.test.mjs | CAS dos operaciones | un 200, un 409 |
| T07 | test durable | misma operación simultánea | dos 200, recibos idénticos, un efecto |
| T08 | test durable | ID con contenido distinto | 409, sin efecto extra |
| T09 | test durable | respuesta descartada + reinicio | recibo original, sin evento adicional |
| T10 | test durable | fallo auditoría | 503; sin operación/estado parcial; reintento posterior PASS |
| T11 | test guard | salto/reutilización/identidad | rechazo SQL |
| T12 | test durable | INSERT fraccional/REPLACE/DELETE | rechazo SQL |
| T13 | integridad lectura | corrupción sintética | 409 |
| T14 | verify-recovery.py | backup/restore y migración fallida | PASS SQLite; no D1 remoto |
| T15 | lectura Drive por ID | bytes originales/hash | 719; acda5a7c59443fe570ab37ce06e3f530ef4ebe195e507f7f2a75d2116b3ab631 |
| T16 | inventario y tar | mismas rutas/tamaños | 115/115 y hashes calculados |
| T18 | auth-signed-runtime.test.mjs | JWT válido/expirado/sin exp/emisor/audiencia/titular erróneos | PASS local; POST ligado al sub, actor del cuerpo ignorado |
| T17 | wrangler whoami | comprobar sesión | no autenticado; remotas NOT_TESTED |

Timeout no se inyectó en transporte: se descartó la respuesta ya confirmada, lo que ensaya pérdida de respuesta y reconciliación por ID. No afirmar una falla de red real. Almacenamiento ausente está cubierto por regresión; una interrupción remota temporal no fue ensayada. Tokens Access remotos, KV, concurrencia remota y estado local/remoto divergente quedan NOT_TESTED.

Reproducción paquete completo: descargar release indicada, verificar inventario, extraer con filtro seguro, copiar plugin-candidate/. sobre raíz extraída y ejecutar python3 -m unittest discover -s tests -p 'test_*.py'. No publicar ese directorio.
