# FABLE RAZONA — Integración de fuentes legislativas (diseño, no desplegado)
Fecha: 2026-10-22
Estado: PROPUESTA / SIN ACTIVACIÓN
## Objetivo
Monitorear cambios materiales en Ley 18.834, DFL 29/2004 e instrucciones oficiales sobre sumarios, separando normas vigentes de proyectos legislativos.
## Fuentes
- BCN LeyChile: https://www.bcn.cl/leychile/
- Catálogo BCN: https://datos.bcn.cl/catalogo/index.jsp (algunos servicios requieren API key).
- Congreso: https://opendata.congreso.cl/
- Cámara WSLegislativo: https://opendata.congreso.cl/camaradiputados/WServices/WSLegislativo.asmx?op=retornarProyectoLey
- Contraloría: fuente adicional de actos e instrucciones, pendiente de verificar canal de extracción autorizado.
## Contrato de datos propuesto
source_id, source_url, document_id, document_type, publication_date, effective_date, retrieved_at, source_hash_sha256, normalized_hash_sha256, legal_status (VIGENTE|PUBLICADA_NO_VIGENTE|PROYECTO|NO_VERIFICADO), previous_version_id, diff, impact_class, reviewer_status, evidence_url.
## Reglas obligatorias
1. Nunca promover un proyecto a norma vigente.
2. Una actualización se considera verificada solo tras contrastar texto, publicación y vigencia con fuente oficial.
3. Si la API falla o la clave no está disponible, registrar ERROR/ND; no sustituir con una conclusión inventada.
4. No incorporar expedientes reales, ni alterar D1 productiva, Workers, main o plugins publicados.
5. Guardar snapshot y hash de la fuente; generar diff reproducible y auditoría de cambios.
6. La clasificación de impacto y alertas requiere revisión jurídica humana.
7. Aislar el módulo legislativo del almacén de casos y sus permisos.
## Fases y criterios de aceptación
A. Probar conectividad y formatos con fixtures sintéticos y tests de fallo.
B. Solicitar y configurar credencial BCN en secreto de entorno de pruebas, si corresponde.
C. Implementar adaptadores, normalización, snapshots versionados y deduplicación.
D. Probar cambio real de versión, fecha de vigencia, proyectos no vigentes, errores 429/5xx y hash.
E. Emitir reporte verificable y revisión jurídica; PR y CI antes de cualquier despliegue.
## Estado de evidencia
Documentación oficial consultada; no hay prueba de integración E2E, credencial BCN ni ejecución del conector en FABLE.
