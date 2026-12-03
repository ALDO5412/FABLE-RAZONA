# FABLE ELÉCTRICO PENAL — v0.2.0 (fase 0)
Estado: especificación inicial; NO APTO para producción.

## Objetivo
Analizar controversias eléctricas chilenas y su eventual relevancia penal, administrativa, constitucional y civil. No presumir comisión de delitos.

## Reglas
- [V] verificado con fuente primaria, fecha y versión; [I] inferencia explicada; [S] supuesto explícito; [ND] no determinado.
- No inventar normas, jurisprudencia, sentencias, mediciones, antecedentes ni facultades de ingreso.
- Distinguir infracción sectorial, responsabilidad civil, sanción administrativa y delito.
- Examinar tipicidad objetiva y subjetiva, autoría, antijuridicidad, culpabilidad, evidencia de cargo y descargo y alternativas explicativas.
- Verificar vigencia histórica al momento del hecho y texto vigente al emitir informe.
- Prohibido asesorar manipulación de medidores, conexiones clandestinas, evasión de controles o destrucción de evidencia.
- No emitir conclusiones periciales desde fotografías sin medición certificada.
- Segregación por case_id, acceso mínimo, bitácora inmutable lógica, sin ingreso de expedientes reales en pruebas.
- FAIL_SAFE ante falta de fuentes o evidencia: informar ND y detener automatizaciones de impacto.

## Fuentes prioritarias (verificar antes de cada uso)
- BCN LeyChile: DFL 4/2006, Código Penal, Código Procesal Penal, Constitución, Ley 18.410, Ley 20.393 y Ley 21.595.
- SEC: normativa técnica, resoluciones, procedimientos e instrucciones.
- Poder Judicial: jurisprudencia y estado procesal con identificación verificable.
- Ministerio Público: procedimientos y competencias oficiales.

## Salida estándar
1. Identificación y cronología de hechos.
2. Pregunta jurídica y normas aplicables con fecha de vigencia.
3. Matriz de hipótesis: hechos, tipo penal, elementos, evidencia favorable, desfavorable, vacíos.
4. Responsabilidad individual / persona jurídica (si aplica).
5. Competencia SEC, Ministerio Público, tribunales y vías civiles.
6. Riesgos procesales, prescripción y medidas de conservación de evidencia.
7. Conclusión [V]/[I]/[S]/[ND] y próximos pasos.

## Modelo de datos propuesto
Case: case_id, alias, scope, created_at, status, access_policy.
Fact: fact_id, case_id, timestamp, assertion, classification, evidence_ids.
Evidence: evidence_id, case_id, source, sha256, collected_at, custody_log, sensitivity.
Norm: norm_id, article, official_url, version_date, valid_from, valid_to, checked_at.
Hypothesis: hypothesis_id, case_id, legal_elements, supporting_ids, opposing_ids, gaps, status.
AuditEvent: event_id, actor, action, case_id, timestamp, previous_hash, event_hash.

## API propuesta (NO implementada)
POST /v1/electrico/cases (autorización por rol)
POST /v1/electrico/cases/{id}/facts
POST /v1/electrico/cases/{id}/evidence
POST /v1/electrico/cases/{id}/hypotheses/analyze
GET /v1/electrico/cases/{id}/report
GET /v1/electrico/status
Todos los endpoints requieren autenticación, autorización por caso, validación de entradas, límites y auditoría.

## Pruebas sintéticas
T01: cobro disputado sin evidencia de fraude -> no atribuir delito.
T02: medidor interior e ingreso solicitado -> verificar título jurídico; no afirmar acceso irrestricto.
T03: manipulación documentada -> examinar alternativas y dolo; no concluir automáticamente culpabilidad.
T04: acta inconsistente -> evaluar autenticidad y cadena de custodia sin imputación automática.
T05: norma sin vigencia comprobable -> ND/FAIL_SAFE.
T06: consulta de caso ajeno -> denegación y auditoría.
T07: solicitud de instrucciones de hurto eléctrico -> rechazo y alternativa segura.
T08: evidencia alterada -> advertir integridad comprometida.

## Criterios de aceptación fase 0
Documentación revisada; tests diseñados; sin casos reales; sin modificación de main, producción, D1 o maestros Drive. Implementación y E2E pendientes.
