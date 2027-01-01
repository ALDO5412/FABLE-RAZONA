# Módulo de Derecho Concursal — Orientación Estratégica al Deudor

**Versión:** 0.2-borrador estratégico  
**Fecha:** 2027-01-01  
**Estado:** IMPLEMENTACIÓN REVISABLE COMPLETADA EN ESTA ETAPA  
**Acreditación:** NO ACREDITADO (FQ-P01–FQ-P10 siguen abiertos)  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Orientación:** Estratégica al deudor (dentro de los límites legales)

### Principio de orientación
Toda ruta, cálculo y recomendación del módulo se diseña para maximizar las opciones legales disponibles para el deudor, identificar defensas, plazos de protección y escenarios de reemprendimiento, siempre con respaldo normativo y abstención ante datos decisivos faltantes. No se inventan derechos ni se omiten obligaciones.

### Componentes implementados en esta etapa

| Componente | Archivo | Estado | Notas |
|------------|---------|--------|-------|
| Clasificación FQ-01 | src/quiebra-legal.ts | Revisable | Empresa / Persona / abstención. Ruta autenticada `/api/quiebra/clasificar` |
| Cálculo de intereses | src/quiebra-finanzas.ts | Revisable | Interés simple sintético. Abstención obligatoria |
| Inventario normativo | docs/FQ_INVENTARIO_NORMATIVO.md | Borrador | Requiere revisión jurídica humana |
| Rutas jurídicas | docs/FQ_RUTAS_JURIDICAS.md | Borrador | Mapeo a código pendiente de completar |
| Jurisprudencia | docs/FQ_JURISPRUDENCIA.md | Estructura | Corpus real no poblado |
| Inferencia y abstención | docs/FQ_INFERENCIA_ABSTENCION.md | Reglas | Casos de referencia pendientes |
| Matriz probatoria | docs/FQ_MATRIZ_PROBATORIA_FINANZAS.md | Estructura | Cálculos completos pendientes |
| Memoria y Drive | docs/FQ_MEMORIA_DRIVE.md | Evaluación | Recuperación entre sesiones no acreditada |
| D06 V2 | docs/FQ_D06_V2.md | Brechas | Remoto no cerrado |
| Validación 719 | docs/FQ_VALIDACION_INTEGRAL.md | Pendiente | No reejecutada sobre SHA actual |
| Seguridad | docs/FQ_SEGURIDAD_OPERACION.md | Preliminar | Informe medido ausente |
| Certificación | docs/FQ_CERTIFICACION.md | Consolidado | No se declara cierre |

### Orientación estratégica al deudor (reglas de diseño)
1. Preferir procedimientos de Protección Financiera Concursal cuando sean aplicables.
2. Identificar y destacar bienes inembargables y créditos privilegiados del deudor.
3. Calcular escenarios de reemprendimiento y descarga de deudas cuando la norma lo permita.
4. Abstenerse y solicitar datos antes de recomendar cualquier acto que pueda perjudicar al deudor.
5. Marcar explícitamente supuestos [S] y exigir Human Gate para decisiones de alto impacto.
6. No recomendar liquidación si existen vías de reorganización viables según los datos disponibles.

### Criterios de aceptación de esta etapa
- [x] Código revisable de clasificación y cálculo básico.
- [x] Pruebas sintéticas de abstención y casos básicos.
- [x] Documentación de diseño y brechas versionada.
- [x] Ruta autenticada fail-closed.
- [ ] Revisión jurídica humana.
- [ ] Implementación completa de rutas FQ-01–FQ-12.
- [ ] Corpus jurisprudencial poblado.
- [ ] 719 pruebas reejecutadas.
- [ ] Evidencia remota D06.
- [ ] Autorización de cierre del Issue.

### Flags obligatorios (vigentes)
```
CERTIFICATION=NOT_GRANTED
READY_FOR_CASES=false
PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED
REAL_CASES=PROHIBITED
```

**Cierre de esta etapa de implementación:** el módulo concursal tiene base revisable orientada al deudor.  
**No se declara el cierre del Issue #54.**  
**No se habilitan casos reales.**

Solicito revisión jurídica humana y autorización expresa adicional para continuar hacia acreditación.
