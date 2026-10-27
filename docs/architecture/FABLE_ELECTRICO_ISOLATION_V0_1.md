# FABLE ELÉCTRICO — Contrato de aislamiento v0.1
Fecha: 2026-10-27
Estado: propuesta documental; NO desplegar ni fusionar sin validación.

## Objetivo
Integración federada con el ecosistema FABLE sin acceso a expedientes ni memoria de FABLE RAZONA.

## Invariantes obligatorias
1. Namespace, base de datos, almacenamiento de objetos, índices vectoriales, KV, logs y secretos exclusivos de FABLE ELÉCTRICO.
2. Denegar por defecto todas las lecturas/escrituras cruzadas; sin fallback a RAZONA.
3. Motor compartible únicamente como servicio stateless versionado; prohibido enviarle contexto de otros tenants.
4. Identidad y autorización con tenant_id=fable-electrico validado en servidor en cada operación. Nunca confiar en tenant_id suministrado por el cliente.
5. Fuentes públicas normativas compartibles por referencias verificadas, nunca por expedientes, prompts, embeddings o caches de usuario.
6. Exportaciones entre agentes: deshabilitadas; cualquier transferencia futura requiere autorización explícita, minimización, trazabilidad y revisión.
7. Expediente ENEL: no importar antecedentes reales hasta completar controles de acceso, auditoría y validación.
8. No modificar main, despliegues, D1/KV, maestros Drive ni expedientes existentes.

## Interfaz propuesta
POST /v1/electrico/analyze: case_id, question, evidence_refs[].
Respuesta: analysis, legal_sources[], confidence, provenance, audit_id.
Rechazar toda referencia cuyo tenant propietario no sea fable-electrico.

## Pruebas de aceptación obligatorias
- Acceso cruzado a expediente RAZONA => 403.
- Lectura de índice, KV, caché o logs RAZONA => denegada.
- IDs ajenos o manipulados => 403 sin filtrar metadatos.
- Ausencia de credenciales eléctricas => fail closed.
- Error del motor compartido => no fallback a contexto RAZONA.
- Verificar que búsquedas y embeddings eléctricos no aparezcan en RAZONA.
- Evidencia de pruebas E2E con datos sintéticos y auditoría.

## Puerta de promoción
Revisión de seguridad, ejecución de tests, comprobación de recursos independientes y aprobación humana antes de cualquier merge o despliegue.
