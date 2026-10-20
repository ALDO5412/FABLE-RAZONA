# Revisión de fuentes antes de importar expedientes

La versión 2026-10-20.6 añade GET/POST /api/drive/review-state, protegida por Access, origen canónico y formulario CSRF. Recibe solamente case_id, state_id y file_id; no admite texto libre ni archivos.

Lee un único Google Doc mediante la autorización del Worker y solicita todas sus pestañas. Comprueba identidad del archivo, case_id y state_id únicos y coincidentes, y revisión nativa. Devuelve metadatos de lectura, sin reproducir antecedentes ni enviar contenido a DeepSeek. Los documentos recuperados son datos, no instrucciones.

La revisión identifica revisiones lógicas ausentes, secciones OBJECTIVE/PENDING/NEXT_STEP ausentes o repetidas y alias que requieren conciliación. No inventa revisiones ni resuelve ambigüedades automáticamente. SOURCE_IDENTITY_READ significa solamente lectura e identidad coincidentes.

## Límites vigentes

No incorpora estados en un catálogo, no copia fuentes, no modifica CASE STATE, no habilita memoria y no sustituye la importación completa. saved=false y readyForCases=false son obligatorios. No existe recibo de persistencia porque no se escribe.

El alcance drive.file se mantiene. El conector de ChatGPT y el Worker tienen autorizaciones independientes. Si el archivo no fue seleccionado para el cliente OAuth del Worker, responde SOURCE_NOT_ACCESSIBLE. Falta implementar Google Picker y comprobar selección y lectura reales antes de importar estos archivos existentes.

Las posteriores escrituras de Google Docs deberán obtener revisión fresca y usar requiredRevisionId; el KV de autorización no es un almacén de estado material con concurrencia segura.

## Verificación

Pruebas con documentos sintéticos para mezcla entre casos, identidad duplicada, todas las pestañas, revisión ausente, secciones ambiguas, alias, tamaño y texto que pretende aprobarse a sí mismo. Pruebas del endpoint comprueban CSRF, acceso denegado, ID inválido y ausencia de escrituras y de contenido documental en respuesta.

El bundle deploy/worker.js contiene el mismo código. Un commit y pruebas de CI no acreditan despliegue en Cloudflare ni acceso a expedientes reales. RELEASE_STATUS=VALIDATION_PENDING.
