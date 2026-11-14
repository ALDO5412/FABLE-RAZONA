# OpenJarvis — montaje experimental aislado

Estado: VALIDATION_PENDING / READY_FOR_CASES=false.

Este montaje es únicamente un contrato de frontera y pruebas unitarias. **No instala OpenJarvis, no conecta servicios, no ejecuta herramientas ni procesa expedientes.** El adaptador rechaza casos no sintéticos, acceso cruzado, shell, herramientas, red y streaming. Su validación no constituye autorización de seguridad: el indicador `synthetic` y la lista de casos permitidos son parámetros suministrados por el llamador, no controles autenticados en servidor.

Pruebas previstas desde la raíz del repositorio: `python -m unittest discover -s tests -p 'test_openjarvis_boundary.py'`.

Pendientes obligatorios: autenticación y ACL en servidor, separación de procesos, validación de montajes y symlinks, cifrado, auditoría transaccional, controles de exfiltración, validación normativa, Human Gate y E2E sintético. No habilitar integración efectiva sin aprobación humana.
