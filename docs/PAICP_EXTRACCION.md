# PAICP: extracción PDF local y prueba de descargos tardíos

Estado: desarrollo aislado. Ninguna bandera de acreditación cambia. No se emplearon expedientes reales. El único flujo operacional sigue siendo MEMORY_V2 y su verificador independiente; esta herramienta no crea una base, un motor ni una ruta.

## Ejecutar en desarrollo

Entorno Linux de procesos separados, con Python 3.11+, Poppler (pdfinfo, pdftotext y pdftoppm en /usr/bin), Tesseract en /usr/bin, Pillow y, para la prueba, ReportLab, Node y fuente DejaVu Sans. El idioma predeterminado es spa; el paquete spa debe instalarse localmente para usarlo. La prueba ejecutada usa eng con etiquetas españolas sin tildes y números; no acredita exactitud OCR en español.

    python tools/paicp/extract_pdf.py /ruta/fixtura.pdf --lang eng --start 1 --count 4
    python tools/paicp/extract_pdf.py /ruta/fixtura.pdf --lang eng --start 4 --count 1 --expected-sha256 HASH
    python -m unittest discover -s tools/paicp -v

Se calcula SHA-256 sobre una copia temporal privada y se verifica al cerrar; la herramienta no escribe en el original. El contador de páginas físicas lo determina PDFInfo sobre esa copia, no un archivo de OCR. La foja impresa es un candidato separado. El extractor limita lote, archivo, salida de cada proceso, memoria de binarios y plazo por invocación; el operador debe ejecutar en trabajador aislado, sin red, con directorio temporal cifrado o efímero y límites de todo el contenedor. No ejecutarlo con documentos institucionales en esta máquina de desarrollo. No sustituye análisis antivirus, sandbox de archivos hostiles ni custodia probatoria.

## Contrato, reanudación y cierre

- PAICP-PDF-OBSERVATIONS/1: SHA-256 del PDF, denominador físico, primer ordinal, política de idioma y resolución, una observación por página física. Estados: NATIVE_CANDIDATE, OCR_CANDIDATE, VISUAL_REVIEW_REQUIRED, EXTRACTION_PENDING. El campo renderSha256 identifica la representación rasterizada, no los bytes de una página original aislada ni su autenticidad. El texto en bruto no se imprime. Una foja no detectada no acredita que falte la foliación.
- assemblePdfObservations exige el denominador y hash fijados por el llamador autorizado, jamás deduce el universo del OCR. Los reintentos idempotentes no cuentan otra vez; no se reemplaza una extracción exitosa por una divergente. Un timeout deja una brecha en el ordinal; una página visual cuenta como observación, jamás como revisión certificada. El armado requiere el mismo entorno versionado de herramientas y modelos a través de los lotes; no certifica esa identidad. Incluso con complete=true, accredited=false.
- No convertir una observación en EXAMINED ni en un recibo. Para cobertura oficial quedan pendientes la autenticación del inventario, prueba del vínculo con la página original, revisión de omisiones/errores OCR, indexación y correcciones materialmente verificadas.
- El ensayo de reinicio con D1 local acreditó que al completar el checkpoint no se elimina una contradicción ni una defensa pendiente. Sigue pendiente unir criptográficamente el orden de resultados del checkpoint con el universo factual que recibe el verificador: el control actual no permite verificar que el llamador haya incluido toda la evidencia de esos bloques. No se validó contrato PAICP/D06 vivo.

## Matriz de ejecución preliminar

Clasificación única por objetivo principal, sin contar pruebas antiguas del repositorio general, cada aserción como una prueba ni controles negativos como acreditación. Las familias jurídicas y DATA de esta lista son aún controles de referencias, no evaluación jurídica ni conciliación operacional. Los valores son escenarios ejecutados, no métricas de cobertura real.

| Categoría | Escenarios ejecutados | Mínimo solicitado |
| --- | ---: | ---: |
| Ingestión e integridad | 94 | 60 |
| Memoria y persistencia | 2 | 60 |
| Lógica y estructura de hechos | 29 | 80 |
| Referencias jurídicas | 9 | 80 |
| Referencias DATA | 6 | 60 |
| Contraste adversarial | 8 | 60 |
| Validación independiente | 0 | 50 |
| Recuperación, orquestación y cierre | 41 | 50 |
| Total | 189 | 500 |

Desglose reproducible: 174 pruebas Node sobre PAICP (60 cobertura, 12 armado de observaciones, 11 cronología, 14+32 evidencia, 33 continuidad, 7 cierre, 3 evidencia tardía, 2 integración de memoria); 15 Python con herramientas reales sobre insumos sintéticos. La prueba de unión ejecuta una observación real de ese extractor contra el contrato JavaScript. Suites locales: Node 174/174 y Python 15/15. Poppler 25.03.0, Tesseract 5.5.0, Pillow 13.0.0, ReportLab 4.4.9. La suite Python no se ejecuta en la CI Node vigente.

Referencias de interfaces: [Poppler: pdftoppm](https://manpages.debian.org/unstable/poppler-utils/pdftoppm.1.en.html), [Tesseract: uso por línea de comandos](https://tesseract-ocr.github.io/tessdoc/Command-Line-Usage.html).
