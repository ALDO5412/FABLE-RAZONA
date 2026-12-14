# Validación de FABLE QUIEBRA · 2026-12-03

Alcance: validación de solo lectura de los servicios remotos y contraste documental.
El candidato ensayado es `627b1c043c32fb50691c5d0b1ed6379ba21a2d77`. No se modificó ninguna infraestructura ni se utilizaron expedientes reales.

| Control | Resultado verificado | Evidencia |
|---|---|---|
| Pruebas especializadas del candidato | PASS en CI: 400 pruebas especializadas y 20 regresiones. No es un ensayo remoto. | [CI #1](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/47202003516), [registros y hashes](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/47202003516/artifacts/15773885874) |
| Inventario de enlace privado | FAIL. En la repetición de solo lectura faltan `D06_VERIFIER` y `D06_BRIDGE_TOKEN` en el Worker canónico; aparece el binding `DB`. | [Job de auditoría repetido](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/47106236162/job/144599256483), registro UTC 21:05:57 |
| Identidad del verificador independiente | No acreditada. La auditoría devuelve `INDEPENDENT_VERIFIER_ARTIFACT_DIGEST_UNVERIFIED`. | Mismo job de auditoría |
| Credencial de prueba Cloudflare Access | FAIL en el último job de autenticación ejecutado; el registro indica `expired=true`. No se renovó la credencial. | [Autenticación](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/47106236162/job/144599340140) |
| Transacción y recuperación D1 remota | NOT_TESTED. Ver un binding no demuestra escritura, concurrencia, readback ni recuperación. | Bloqueada por el enlace privado y la autenticación remota |
| Proveedor oficial y revisión independiente en remoto | NOT_TESTED. Las comprobaciones documentales siguientes no prueban su integración operativa. | Sin resultado autenticado de punta a punta |

## Contraste documental externo al motor

- **Ley 20.720:** se consultó el [texto consolidado de Ley Chile](https://www.bcn.cl/leychile/navegar?idLey=20720). El cotejo cubrió reorganización de Empresa Deudora (art. 54), liquidación voluntaria y forzosa (arts. 115 y 117) y renegociación de Persona Deudora (art. 260). El texto consolidado contiene la modificación de la Ley 21.641 al artículo 140; no se trató la Ley 21.563 como única reforma. La lectura está disponible mediante el navegador de consulta; la descarga directa desde el entorno de pruebas devolvió HTTP 401, por lo que no se ofrece hash de esa página ni se alega ingestión automática.
- **Superir, Norma de Carácter General 14:** [PDF oficial, Res. N.º 6597 de 2023](https://www.superir.gob.cl/wp-content/uploads/2023/08/RES_NUM_6597_ANO_2023_NCG_14_PUBLICACION.pdf), 9 páginas, HTTP 200. El texto descargado contiene las reglas sobre publicaciones en el Boletín Concursal y notificación electrónica. SHA-256 del PDF: `79ff7359b556e3657c5e1a28ee63e415050962d87b656e7973b943ff181e8410`. La aplicabilidad temporal de cada regla a un caso no se evaluó.
- **Corte Suprema, Cuarta Sala:** el [PDF oficial](https://www.pjud.cl/prensa-y-comunicaciones/getRulingNew/80061) se descargó por HTTPS, HTTP 200, 5 páginas. La resolución está fechada el 28-09-2026 y en su parte final figura el rol **496-2025**. La [nota oficial publicada el 08-10-2026](https://www.pjud.cl/prensa-y-comunicaciones/noticias-del-poder-judicial/149169) indica **496-2026**. Se conserva la discrepancia y no se usa como jurisprudencia acreditada de forma automatizada. Los considerandos 3.º a 7.º y la decisión rechazan un recurso de unificación; no sustentan por sí mismos una regla general sobre todo despido en un procedimiento concursal. SHA-256 del PDF: `2efa50afa2310a3ce9d7c91757f4000c14fe65ce87f376c8435cc4de225bd64e`. El hash identifica la descarga; no reemplaza la validación criptográfica de la firma.

## Decisión

`FABLE_QUIEBRA_READY_FOR_CASES=false` y `RELEASE_STATUS=VALIDATION_PENDING`.
Siguiente control: confirmar en Cloudflare el destino privado del verificador y su identidad, provisionar credenciales de prueba vigentes mediante el mecanismo seguro autorizado, y ejecutar en el entorno aislado un uso TEST autenticado con lectura de D1 tras nueva instancia. Mantener producción y PR #39 sin cambios; no desplegar FABLE QUIEBRA sin autorización.
