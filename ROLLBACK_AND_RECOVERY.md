Fecha: 22-10-2026. Alcance: candidato sintético local. RELEASE_STATUS=VALIDATION_PENDING. Sin modificación de producción, maestros Drive ni plugin publicado.

# Recuperación y reversión
[V] scripts/verify-recovery.py reconstruye esquema local, respalda con SQLite backup, restaura a otra base y exige integrity_check=ok, foreign_key_check vacío, caso sintético preservado y 12 triggers. Inyecta fallo de migración dentro de transacción y verifica rollback. Evidencia: recovery.txt.

No se probó recuperación D1/KV remota. Antes de migrar staging: exportar esquema, datos y ledger de migraciones a destino autorizado; calcular hash del respaldo y ensayar restauración aislada. Registrar cuenta/base/versiones y punto de recuperación. No exportar secretos KV a logs.
Tras 0005 un Worker anterior puede escribir sin recibos y degradar idempotencia. Rollback seguro: deshabilitar primero pruebas/escrituras; conservar base y recibos; volver al deployment anterior solo con escrituras bloqueadas. No borrar ledger ni auditoría para “volver atrás”. Si se requiere restaurar, usar base staging nueva restaurada, verificar hashes/integridad y reconfigurar exclusivamente staging después de verificar aislamiento. No ejecutar DROP en producción.
