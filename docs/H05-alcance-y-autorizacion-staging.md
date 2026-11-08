# H05 — Alcance y Autorización de Staging

## Estado
- H05: Abierto
- Certificación: No declarada
- Restricciones vigentes: VALIDATION_PENDING, READY_FOR_CASES=false

## 1. Alcance de H05

H05 cubre exclusivamente la validación de extremo a extremo en un entorno de staging aislado:

- Aislamiento de recursos Cloudflare (workers, KV, R2, Access, etc.)
- Controles Cloudflare Access
- Operaciones sintéticas remotas (subida, cifrado, recuperación, recibos)
- Generación y validación de recibos
- Ensayo de rollback
- Conservación de registros de auditoría

**Fuera de alcance:**
- Certificación integral del sistema
- Habilitación de producción
- Procesamiento de expedientes reales
- Merge a main
- Cualquier operación que pueda impactar recursos de producción

## 2. Condiciones previas obligatorias

Antes de ejecutar staging deben estar documentados y verificados:

1. Inventario de recursos aislados de staging
2. Criterios de rechazo
3. Claves sintéticas y su ciclo de vida
4. Procedimiento de rollback verificable
5. Controles técnicos que impidan afectar producción
6. Autorización técnica explícita del programador responsable

## 3. Autorización de staging

Se autoriza la preparación y ejecución de staging únicamente bajo estas restricciones:

- Datos exclusivamente sintéticos
- Recursos exclusivamente de staging
- Sin comunicación con producción
- Sin procesamiento de expedientes reales
- Con registro completo de auditoría
- Con capacidad de rollback verificada antes de la ejecución

**No se autoriza:**
- Despliegue a producción
- Merge a main
- Cambio de VALIDATION_PENDING o READY_FOR_CASES=false
- Uso de credenciales o datos reales

## 4. Criterios de aceptación

H05 se considerará cerrado cuando exista evidencia verificable de:

- Aislamiento efectivo de los recursos Cloudflare de staging
- Ejecución satisfactoria de operaciones sintéticas remotas
- Generación y validación de recibos
- Rollback ensayado con éxito
- Registros de auditoría completos
- Confirmación de que producción no fue afectada

## 5. Dictamen

- H02 cerrado en alcance sintético (gateway real → key_id → adaptador real, transporte simulado)
- H05 abierto hasta cumplir los criterios anteriores
- No se declara certificación
- Se mantienen todas las restricciones actuales
