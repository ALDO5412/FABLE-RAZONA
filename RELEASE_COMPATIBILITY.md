Fecha: 22-10-2026. Alcance: candidato sintético local. RELEASE_STATUS=VALIDATION_PENDING. Sin modificación de producción, maestros Drive ni plugin publicado.

# Compatibilidad
| Componente | Identidad comprobada | Acreditación |
|---|---|---|
| Índice Drive | 1ory8NKo4h8sdJQ_kBqegWZrWOfuu_WGRyUi23Te5iQI; última sección RC2 | [V] lectura; histórico |
| STATE MASTER | 1Gx9iJwfL_4y6FXyNbbTOscX8mpWQwqvHEOa65eGJru0; actualización 4.2.7 | [V] lectura; no acredita release actual |
| Plugin registrado | 4.3.1; pluginrel_6abbb63b10608191945bf95ecfbb3d54 | [V] metadata/inventario, 115 archivos |
| Plugin candidato | 4.3.2-rc.1; overlay Git | no publicado; runtime host [ND] |
| Worker candidato | 0.3.2-rc.1; commit de este PR | compilado local; deployment [ND] |
| D1 local | 0001, dos archivos 0002, 0003, 0004, 0005, 0006 | [V] tests; 12 triggers |
| D1 remoto | staging 879cea9f-e821-4128-a248-e40ca24512e6 indicado en config | existencia/bindings efectivos [ND] |
| KV staging | bb0e86b3f1044f049c3adf2bf158de5e indicado en config | runtime [ND] |
| Política | pruebas locales del candidato | aplicación host real [ND] |

Los números de versión distintos no son por sí solos incompatibilidad. La identidad exacta debe ligar commit, configuración, deployment y validación; esa cadena remota aún falta. No se incrementa versión para simular acreditación.
