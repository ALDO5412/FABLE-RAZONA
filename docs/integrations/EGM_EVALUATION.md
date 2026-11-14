# EGM — Evaluación aislada para FABLE RAZONA

Fecha: 2026-11-14
Estado: DISEÑO / INSTALACIÓN Y EJECUCIÓN NO ACREDITADAS
Repositorio: ALDO5412/FABLE-RAZONA
Rama: feature/egm-isolated-evaluation

## Fuente
- https://github.com/google/elephant-goldfish-model
- https://egm.dev/install/

## Objetivo
Evaluar Elephant–Goldfish Model (EGM) como apoyo a especificaciones, revisión independiente y detección de divergencia de diseño, sin incorporarlo al runtime productivo de FABLE RAZONA.

## Condiciones obligatorias
- VALIDATION_PENDING
- READY_FOR_CASES=false
- Sin merge, cambios en main, despliegue ni expedientes reales.
- Solo datos sintéticos.
- Mantener aislamiento respecto de FABLE-Administrativo, FABLE CIA, FABLE CIVIL, CIVIUM y FABLE HIPÓDROMO.
- Human Gate obligatorio.
- Clasificar evidencia [V], inferencias [I], supuestos [S] y datos no disponibles [ND].

## Plan de evaluación
1. Identificar versión exacta y procedencia del paquete EGM; verificar hash y atestación.
2. Inspeccionar manifiestos, permisos, dependencias, agentes, skills y recursos completos antes de instalar.
3. Instalar el plugin completo únicamente en entorno aislado compatible; no basta copiar skills.
4. Ejecutar egm-bootstrap sobre una copia sintética del código; inspeccionar cambios documentales.
5. Ejecutar egm-review con subagentes de contexto fresco y verificar efectivamente el aislamiento. Si no están disponibles, detener revisión.
6. Ejecutar egm-drift-report y cotejar resultados con código y documentación.
7. Registrar comandos, versión, hash, fecha, resultados, fallos y limitaciones.
8. Someter hallazgos a aprobación humana antes de cualquier integración adicional.

## Matriz inicial
| Control | Estado | Evidencia |
|---|---|---|
| Rama independiente | [V] | Creación por conector GitHub |
| Instalación EGM | [ND] | No ejecutada |
| Integridad del paquete | [ND] | Sin descarga verificada |
| Subagentes independientes | [ND] | Sin ejecución |
| Pruebas E2E | [ND] | Sin ejecución |
| Human Gate | [S] | Requerido para aprobación |
| Producción | Bloqueada | Restricción del proyecto |

Esta especificación no constituye instalación ni acreditación funcional de EGM.
