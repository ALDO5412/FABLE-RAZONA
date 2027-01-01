# Seguridad y Operación — FQ-P09

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — evaluación preliminar. Falta informe medido.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Dependencia:** FQ-P08 para cierre formal.

### Requisitos de aceptación
- Probar aislamiento, fallos de conectividad, recuperación, latencia, consumo y costos.
- Preferir costo cero.
- Informe medido, sin exposición de secretos ni regresiones críticas.

### Estado actual observado

**Aislamiento**
- Autenticación Cloudflare Access (JWT) fail-closed en `src/index.ts`.
- Correo autorizado hardcodeado para el titular.
- `caseMemory` deshabilitada; IDs sintéticos validados en pruebas.
- No hay evidencia remota de prueba de aislamiento A/B completa entre expedientes.

**Fallos de conectividad y recuperación**
- Diagnóstico D1 presente (`/api/diagnostics/d1`).
- No hay pruebas sistemáticas documentadas de recuperación ante caída de Drive, D1 o Render.

**Costos**
- Mandato original exige verificar cuota y atestación de costo incremental cero antes de GitHub Actions.
- No se ha ejecutado ni verificado en esta sesión.
- Preferencia explícita por costo cero.

**Secretos**
- Principios del proyecto prohíben almacenar claves, declaraciones o datos personales en el repositorio.
- No se observan secretos expuestos en los documentos creados.

**Regresiones**
- Workflow `validate.yml` existe, pero no hay corrida reciente sobre el SHA actual que demuestre ausencia de regresiones críticas.

### Brechas
1. Informe medido de latencia, consumo y costos ausente.
2. Pruebas de aislamiento y recuperación no acreditadas de forma remota.
3. Verificación de cuota y costo incremental cero pendiente.
4. Evidencia de extremo a extremo sin exposición de secretos no cerrada.

### Criterios de aceptación pendientes
- [ ] Informe medido (latencia, consumo, costos).
- [ ] Pruebas de aislamiento y fallos de conectividad.
- [ ] Confirmación de costo incremental cero o bloqueo reportado.
- [ ] Ausencia de regresiones críticas en CI sobre SHA definitivo.
- [ ] Sin exposición de secretos.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

Evaluación preliminar. No sustituye informe medido ni pruebas remotas.
