# Ensayo de admisión documental: Docling vs extractor canónico

La solución propuesta conserva un solo flujo de custodia y revisión. Poppler/Tesseract sigue siendo el extractor activo; Docling es un candidato externo para emitir observaciones de celdas por página física. No se sustituye el extractor, no se crea una memoria adicional y ningún candidato acredita folio, evidencia ni cierre.

## Medición ya ejecutada

Se generó un PDF de prueba con una tabla nativa y una tabla escaneada en la hoja vuelta. Se ejecutó el extractor canónico exacto de PR42, archivo tools/paicp/extract_pdf.py, usando Poppler y Tesseract (eng, fixture sin tildes). Verificó dos páginas físicas y conservó el SHA-256 del PDF; leyó 9/9 tokens de la tabla nativa y 3/9 de la escaneada. Marcó foja candidata 51 para la nativa y dejó desconocida la foja impresa de la escaneada. Su interfaz no devuelve coordenadas de celdas: 0/9 en ambas, no equivale a que no haya extraído texto. SHA-256 del resultado 4b5ca1e0f6c5fb3026d2d8e0497c691cf037d95afa9ab263b2107777d167a97c.

## Punto de control permanente

El evaluador de Docling 2.137.0 exige un manifiesto de bytes de modelos, rechaza restos no inventariados, enlaces simbólicos, página y tablas ambiguas, errores, cobertura incompleta y modificación del PDF. Puntúa posiciones de celdas contra la respuesta conocida, y no permite sustituir ordinal por foja. El código solo genera documentos sintéticos y no admite modo expediente. Cinco pruebas locales ejercitaron el contrato/medición, incluida pérdida o cambio de columna y modelo alterado. Pueden ejecutarse sin Docling; no acreditan que el motor haya procesado la muestra. El programa de prueba arranca desactivado y requiere un supervisor sin red y sin montajes privados.

## Ejecución real y decisión de admisión

Docling se ejecutó en CPU sobre el PDF sintético de dos páginas, en un espacio aislado sin red, sin montar el workspace del host o Drive, con modelos verificados y montajes de lectura. Las celdas se cotejaron por valor y posición.

| Motor / modo | Digital | Escaneada | Conversión |
|---|---:|---:|---:|
| Docling 2.137.0 / normal | 9/9 | 0/9 | 6,76 s |
| Docling 2.137.0 / OCR completo | 9/9 | 0/9 | 6,45 s |
| Docling 2.157.0 / normal | 9/9 | 7/9 | 7,80 s |
| Docling 2.157.0 / OCR completo | 8/9 | 7/9 | 7,17 s |

En el modo normal de 2.157.0: 13,50 s extremo a extremo y máximo RSS del proceso Python de 1,28 GiB. Se conservaron las dos páginas físicas y los bytes originales en todas las ejecuciones, no se acreditó foliación impresa. Los tokens de la línea base no equivalen a celdas posicionadas.

OSV detectó avisos en Pillow 12.3.0. Docling 2.157.0 permitió una instalación oficial con Pillow 13.0.0 sin forzar dependencias. El nuevo inventario de 109 paquetes no devolvió avisos en la consulta OSV, sin que ello certifique seguridad del sistema. [Metadatos de distribución](https://pypi.org/project/docling-slim/2.157.0/) · [Aviso reproducible](https://osv.dev/vulnerability/GHSA-22hg-r758-rrw9).

- SHA-256 del PDF sintético: `38d51c586798af474f5953bc40900c706a52485232ee612c1ba3ff9ec2953b19`.
- SHA-256 del resultado 2.157.0 normal: `9a03bbfc8713a77703b0c6420d4eed3c25ec05a066a126ee3e8caf79a86c20bf`.
- SHA-256 del paquete de verificación (código, locks, modelos referenciados, registros e inventario, sin pesos): `763381e66d8038b30dad4da9d6a70875d4b206e9982b21c4cb509231751f65d0`.
- Modelos: [Heron fijado](https://huggingface.co/docling-project/docling-layout-heron/tree/8f39ad3c0b4c58e9c2d2c84a38465abf757272d8) y [TableFormer fijado](https://huggingface.co/docling-project/docling-models/tree/fc0f2d45e2218ea24bce5045f58a389aed16dc23).

**No aprobado para integración.** Mejoró, pero dos celdas de nueve siguen sin coincidir. Conserva el extractor activo y prohíbe tratar las observaciones externas como evidencia acreditada. El resultado es local, sobre un PDF sintético; no acredita 1.130 fojas ni escala masiva. Siguiente umbral: corpus de escaneo independiente, validación de español y folio, cotejo de geometría, regresiones y manejo explícito de celdas ambiguas. Sin cambios a PR39, producción, MEMORY_V2 o D06.

## Contraste con una segunda muestra sintética

Un documento distinto, generado en `experiments/noncontamination/holdout/docling_baseline.py`, combina una tabla digital y una tabla de cuatro filas escaneada a 150 ppp, con inclinación de 1,6° y un sello simulado. No se cambió el extractor ni se ajustó el OCR después de conocer el resultado.

- Docling 2.157.0 en CPU y sin red: **9/9 celdas digitales y 11/12 escaneadas** en ambos modos. Original intacto y 2/2 páginas físicas. No se acreditó foliación. Modo normal: 8,24 s de conversión; 14,52 s extremo a extremo.
- Extractor canónico Poppler/Tesseract: 9/9 y 3/12 tokens, respectivamente. No entrega coordenadas de celdas y no localizó la foja impresa de la página escaneada.
- SHA-256 del PDF sintético: `1a9398e92191b5e4d2eb1a6c982d2ef36a9d72b085cacf570c3fe11ee13c97b2`. SHA-256 del resultado Docling normal: `0a79da8f2b40d4c443ac75a2e17e5191d82c416e92f3a6b362b8d73e2c750645`.

**No se admite.** El patrón de errores no es constante entre documentos y la exactitud exigida no se alcanza. Dos documentos sintéticos no estiman desempeño en expedientes reales. Para reproducir, reutilizar exclusivamente el entorno TEST CPU y manifiesto 2.157.0 del paquete verificado, copiar los scripts de esta subcarpeta y ejecutar desde `cpu-stage` `python measure.py default` y `python measure.py full`. Para la referencia de texto, ejecutar `python docling_baseline.py --canonical <extractor fijado de PR42>` en entorno sin red. No cargar documentos reservados.
