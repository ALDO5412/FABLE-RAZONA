Fecha: 22-10-2026. Alcance: candidato sintético local. RELEASE_STATUS=VALIDATION_PENDING. Sin modificación de producción, maestros Drive ni plugin publicado.

# Seguridad y mediación exigible
[V] Denegación por defecto Access; firma RS256, emisor, audiencia y correo exclusivo. Cambio: exigir sub/email/exp presentes. Se mantienen /healthz mínimo público y memoria real deshabilitada. [ND] Login Access efectivo y ensayo de JWT válidos/expirados en remoto.
[V] Claves compuestas y fixtures TEST evitan cruces en tests. Eso no demuestra ACL por expediente ni autorización multiusuario; uso real bloqueado.
[V] Operaciones y auditoría inmutables bajo DML; administrador/DDL sigue siendo frontera de confianza. SHA-256 detecta corrupción de payload frente al checksum guardado; un atacante con control de ambos puede recalcularlo. No existe firma externa o anclaje independiente acreditado.

## Mediación del verificador Python pendiente
Los tests prueban código Python, no que ChatGPT lo ejecute obligatoriamente. Diseño propuesto: servicio de mediación como única ruta de escritura y salida crítica; credenciales de Drive exclusivas del servicio; validar política versionada, identidad autenticada, case_id/state_id, acción enumerada, revisión, fuentes y aprobación externa ligada al hash. Ejecutar verificador antes de efectos; denegar si falta resultado; emitir recibo durable y lectura posterior. El host no debe disponer de una ruta de escritura que omita ese servicio. Prueba adversarial: petición directa sin atestación debe rechazarse; caída del verificador debe bloquear; política obsoleta debe rechazarse. Esto es diseño [I], no implementación ni acreditación.
La habilitación de otro usuario exige ACL por caso y actor autenticado en recibos/auditoría. SYSTEM_TRIGGER no acredita identidad humana.
