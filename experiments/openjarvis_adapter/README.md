# OpenJarvis — frontera experimental aislada

Estado: VALIDATION_PENDING / READY_FOR_CASES=false.

**No instala OpenJarvis, no conecta servicios, no ejecuta herramientas ni procesa expedientes.**

## Contrato actual
- `Request` solo contiene identificador, contenido y opciones de ejecución. No contiene `synthetic` ni `approved_case_ids`.
- `AuthenticatedPrincipal` debe ser suministrado exclusivamente por middleware de autenticación confiable del servidor, nunca desde JSON del cliente.
- `ServerAuthorization` debe implementarse con datos de expedientes sintéticos y permisos mantenidos por el servidor.
- `validate_request` rechaza por defecto identidades ausentes, expedientes no sintéticos, acceso cruzado, shell, herramientas, red y streaming.
- **La implementación actual es solo una interfaz**. Una instancia de `AuthenticatedPrincipal(authenticated=True)` puede construirse desde cualquier código Python. No se ha implementado una frontera real de confianza ni una ACL persistente.

## Pruebas
`python -m unittest discover -s tests -p 'test_openjarvis_boundary.py' -v`

Resultado local del 14-11-2026: 12/12 en una reproducción de los archivos del repositorio; no CI remoto ni ejecución de OpenJarvis. Véase `docs/auditorias/openjarvis-validacion-acl-2026-11-14.md`.

## Bloqueos
Autenticación real; ACL y etiquetado sintético persistidos en servidor; protección contra inyección de dependencias y construcción de principal no confiable; aislamiento de procesos, montajes/symlinks, cifrado, auditoría transaccional, exfiltración, validación normativa, Human Gate y E2E sintético. No habilitar expedientes reales ni integración efectiva.
