# FABLE Memory V2 — Puerta de incorporación de expedientes reales

Fecha de decisión: 2026-11-21 (Chile).
Solicitud: iniciar la incorporación de expedientes reales.
**Decisión operativa:** iniciar preparación y evaluación de incorporación; **no transferir expedientes** hasta cerrar P0. Esta solicitud del propietario no equivale a autorización institucional para replicar datos reservados a servicios de nube de terceros.

## 1. Estado verificado de implementación
- `src/memory-v2/service.ts` restringe namespaces `TEST-*` y valores `synthetic:...`.
- `src/memory-v2/worker.ts` requiere `MEMORY_V2_TEST_ONLY=true`, JWT Access y D06.
- La D1 ensayada hasta ahora es local; la D1 remota exclusiva, la integración real ChatGPT, la restauración, retención y auditoría externa permanecen sin acreditación.
- Por lo tanto, el estado `READY_FOR_CASES=false` se mantiene sin excepciones.
- **No crear en GitHub archivos, índices o metadatos identificatorios de sumarios**; los repositorios de código no son repositorios de expedientes.

## 2. Requisitos verificables de autorización para datos reales
| Control | Evidencia mínima de aprobación | Estado |
|---|---|---|
| Titularidad, habilitación legal y finalidad | Acto/documento institucional que habilite tratamiento y traslado del expediente | PENDIENTE |
| Clasificación y minimización | Matriz de categorías: reservado, personal, sensible; política de redacción y acceso | PENDIENTE |
| Infraestructura y ubicación | Contrato/configuración de servicios, región, segregación, titularidad y respaldos | PENDIENTE |
| Identidad y permisos | Cloudflare Access real, ACL por expediente y D06 operativo, pruebas de denegación | PENDIENTE |
| Protección criptográfica | Gestión externa de claves, cifrado en reposo y tránsito, rotación, restauración | PENDIENTE |
| Custodia documental | Hash original, fuente, versiones, historial, integridad de anexo y bitácora de acceso | PENDIENTE |
| Ciclo de vida | Plazos de conservación, procedimiento de exportación, eliminación y respuesta a incidentes | PENDIENTE |
| Continuidad | Recuperación desde dos conversaciones ChatGPT independientes con comprobación en backend | PENDIENTE |
| Auditoría de seguridad | Informe P0 firmado y remediación de hallazgos críticos | PENDIENTE |
| Autorización de incorporación | Aprobación humana expresa e institucional para un expediente delimitado | PENDIENTE |

## 3. Procedimiento de incorporación cuando P0 esté aprobado
1. Seleccionar **un solo expediente piloto autorizado**, sin datos sensibles para la primera validación real, con custodia institucional.
2. Registrar acta de procedencia, autorización, nivel de reserva, derechos de acceso y plazo de conservación en el repositorio documental autorizado (nunca GitHub).
3. Preparar inventario mínimo de piezas y huellas digitales de los documentos, con identificación opaca de expediente y usuario.
4. Transferir documentos cifrados al almacenamiento documental institucional autorizado; mantener D1 como índice/estado, no como archivo masivo de PDFs.
5. Emitir recibos autenticados, validar bytes y versiones, y comprobar restauración y acceso cruzado negativo.
6. Verificar una segunda conversación independiente y documentar el resultado.
7. Aprobar progresivamente cada nuevo expediente, de acuerdo con sus restricciones.

## 4. Criterios de rechazo automático
- JWT no verificable, D06 ausente, principal sin ACL, token vencido o hash divergente.
- Base de datos o almacenamiento compartidos con el entorno de pruebas.
- Claves de cifrado accesibles desde repositorio o conversación.
- Ausencia de autorización institucional o de reglas de tratamiento de antecedentes reservados.
- Cualquier estado de CI sin evidencia de los controles P0 remotos.
- Intento de utilizar expedientes reales con `MEMORY_V2_TEST_ONLY`.

## 5. Dictamen
**REAL_CASE_INGESTION=DENIED_PENDING_P0**.
Esta decisión no impide el desarrollo ni la preparación documental. Impide persistir antecedentes reales en un sistema aún no acreditado.
No fusionar PR, no desplegar, no copiar documentos reservados a GitHub ni D1 local de pruebas.
