# Rutas Jurídicas FQ-P02
## Mapeo FQ-01–FQ-12 a contratos y rutas del sistema

**Versión:** 0.1-borrador  
**Fecha:** 2027-01-01  
**Estado:** NO ACREDITADO — diseño preliminar. Requiere implementación, pruebas positivas/negativas y revisión humana.  
**Arquitectura:** MEMORY_V2_PR39  
**Issue:** #54  
**Dependencia:** FQ-P01 (inventario normativo)

### Principios
- No duplicar motor. Reutilizar contratos existentes (Guard, memoria, D1, Drive).
- Toda ruta debe preservar autenticación Cloudflare Access y aislamiento por expediente.
- Abstención obligatoria cuando falten datos decisivos (regla de inferencia).
- Etiquetas: [V] verificado, [I] inferido, [S] supuesto, [ND] no determinado.
- Ninguna ruta se considera acreditada hasta pruebas en CI sobre SHA integrado.

### Mapeo propuesto

| FQ | Materia | Ruta / Contrato propuesto | Estado actual en código | Acción pendiente |
|----|---------|---------------------------|-------------------------|------------------|
| FQ-01 | Ámbito de aplicación | `/api/fq/clasificar` (Empresa vs Persona) | No existe | Implementar clasificador con reglas de Ley 20.720 art. 1 |
| FQ-02 | Definiciones | Catálogo estático en memoria de proyecto | Parcial (`project-memory.ts`) | Completar definiciones trazables |
| FQ-03 | Competencia | Validación de jurisdicción en intake | No existe | Agregar regla de domicilio |
| FQ-04 | Reorganización Judicial | `/api/fq/reorganizacion` + flujo Protección Financiera | No existe | Diseño de estados, plazos 60/120 días, mayorías |
| FQ-05 | Liquidación | `/api/fq/liquidacion` (voluntaria/forzosa) | No existe | Desasimiento, inventario, prelación |
| FQ-06 | Renegociación Persona | `/api/fq/renegociacion` | No existe | Requisitos umbral + mediación SUPERIR |
| FQ-07 | Procedimientos simplificados | Flag en rutas anteriores según umbral Ley 21.563 | No existe | Umbrales de ventas |
| FQ-08 | Prelación de créditos | `/api/fq/prelacion` (cálculo reproducible) | No existe | Motor de orden + intereses (Código Civil) |
| FQ-09 | Acciones revocatorias | `/api/fq/revocatorias` | No existe | Plazos y supuestos |
| FQ-10 | SUPERIR | Consultas a normas NCG / Compendio | No existe | Referencias versionadas |
| FQ-11 | Transitorios | Tabla de vigencia en inventario | Documentado en FQ_INVENTARIO | Validar aplicación |
| FQ-12 | Obligaciones auxiliares | Plantillas de informes veedor/liquidador | No existe | Formatos NCG |

### Rutas existentes relevantes (no jurídicas concursales)
- `/api/health` — status general (readyForCases=false)
- `/api/diagnostics/d1` — diagnóstico D1
- `/api/tests/synthetic-memory` — pruebas de memoria sintética
- Rutas Google Drive — acceso documental privado
- `/api/memory` — configuración de proyecto (solo lectura)

### Reglas de inferencia y abstención (borrador)
1. Si falta dato decisivo (ej. tipo de deudor, monto, fecha de cesación) → respuesta `[ND]` + abstención. No inventar.
2. Concurrencia de normas: aplicar especialidad y temporalidad según Ley 20.720 y Código Civil.
3. Toda conclusión debe citar artículo y fuente. Sin cita → no se emite.
4. Human Gate obligatorio para actos de alto impacto (inicio de procedimiento, acuerdo, liquidación).

### Criterios de aceptación FQ-P02
- [ ] Pruebas positivas y negativas por cada ruta.
- [ ] Preservación de Guard y contratos existentes.
- [ ] Trazabilidad a artículos de Ley 20.720 / SUPERIR.
- [ ] Evidencia en CI sobre SHA único.
- [ ] Revisión jurídica humana de los flujos críticos.

**CERTIFICATION=NOT_GRANTED**  
**READY_FOR_CASES=false**  
**PRODUCTION_DEPLOYMENT=NOT_AUTHORIZED**

No se habilitan casos reales. Este documento es diseño, no implementación acreditada.
