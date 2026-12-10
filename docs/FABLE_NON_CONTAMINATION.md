# FABLE NON-CONTAMINATION PROTOCOL: auditoría y primera validación

## Línea base y límites

PR39 draft 231e7e43ecdbd231dce3829ee14aef61def8bd9e y PR42 draft 690f02d5ad07a109a001319d177fcb43ad9f7c33. [CI 592](https://github.com/ALDO5412/FABLE-RAZONA/actions/runs/48452885599) aprobó tareas locales/jurídicas; las remotas de Access/D06 y embeddings se omitieron. La vista previa de PR42 no está desplegada. PAICP ya contiene extractor Poppler/Tesseract, folio separado de ordinal, custodia local sintética, índice de documentos, grafo e invalidación, y conciliación Facturas. El núcleo todavía no acredita ingesta mixta masiva, Drive como flujo en producción, cobertura real de folios o D06 independiente. Los ensayos no leyeron, copiaron ni transfirieron el expediente reservado; el Drive autorizado es la única fuente prevista de documentos reales, no permiso para replicarlos fuera.

## Matriz de los once repositorios

| Componente (licencia del repositorio) | Aporte incremental potencial / costos y riesgos principales | Decisión inicial |
| --- | --- | --- |
| [Docling (MIT)](https://github.com/docling-project/docling) | Tablas y estructura que Poppler no reconstruye. Python + librerías nativas/pesos; la procedencia página/bbox no acredita foja impresa; modelos requieren auditoría y almacenamiento. [Configuración avanzada](https://docling-project.github.io/docling/usage/advanced_options/) | Priorizar piloto PDF offline, modelos preaprovisionados y fijados, sin URLs, plugins ni red. No instalado. |
| [Z3 (MIT)](https://github.com/Z3Prover/z3) | Verificador simbólico de restricciones nombradas; implementación nativa y bindings; límites de tiempo y memoria, no texto legal directo. SAT no certifica hechos. | Siguiente experimento de consistencia acotada; no integrado. |
| [Soufflé (UPL-1.0)](https://github.com/souffle-lang/souffle) | Datalog y trazas de deducción; C++/CMake, dependencias opcionales y rutas I/O. Solapa con grafo PAICP salvo deducción específica. | Aplazar hasta identificar una regla que el grafo no cubre; sin UDF ni compilación de entradas. |
| [DuckDB (MIT)](https://github.com/duckdb/duckdb) | Cruces y agrupación grandes; motor nativo y extensiones. [Seguridad](https://duckdb.org/security) advierte que las opciones no sustituyen sandbox. | Probado 1.5.6; no incorporar a DATA para esta carga: más lento y mayor RSS. |
| [Tantivy (MIT)](https://github.com/quickwit-oss/tantivy) | Índice derivado lexical Rust, sin modelo ni credenciales; términos indexados siguen siendo sensibles. | Probado binding [0.27.0](https://github.com/quickwit-oss/tantivy-py/releases/tag/0.27.0); mantener solo en evaluación. |
| [Docling Graph (MIT)](https://github.com/docling-project/docling-graph) | Extracción relacional con VLM/LiteLLM local o remoto y artefactos de grafos; superpone PAICP y puede transmitir contenido. | No incorporar. Solo reconsiderar un extractor puramente local que entregue punteros. |
| [OCRmyPDF (MPL-2.0)](https://github.com/OCRmyPDF/OCRmyPDF) | OCR escaneado; dependencias nativas, incluida posibilidad de Ghostscript, con licencias propias. Puede reescribir PDF; [no es sandbox](https://ocrmypdf.readthedocs.io/en/stable/pdfsecurity.html). | Reserva para una mejoría medida; no reemplaza original ni el OCR básico presente. |
| [Docling Pipelines (MIT)](https://github.com/docling-project/docling-pipelines) | Conectores, orquestación, checkpoints y persistencia extra; solapa PAICP, incrementa salida y superficie. | No incorporar orquestador ni persistencia alternativa. |
| [LightRAG (MIT)](https://github.com/HKUDS/LightRAG) | LLM/embeddings y almacenes/cachés. Funciones locales opcionales no prueban separación ni privacidad por defecto. | No desplegar; estudiar únicamente técnicas de recuperación. |
| [HippoRAG (MIT)](https://github.com/OSU-NLP-Group/HippoRAG) | Torch/Transformers y API/modelos, grafo persistente, recuperación multietapa con costo. | No desplegar; evaluar ideas sin segunda memoria. |
| [GraphRAG (MIT)](https://github.com/microsoft/graphrag) | Indexación con modelos, embeddings, comunidades y extractos. Costos y riesgo de fomentar síntesis no probatoria. [Guía de Microsoft](https://microsoft.github.io/graphrag/get_started/) | No desplegar. Una síntesis del grafo no es evidencia. |

Seguridad preliminar: los locks fijan las ruedas binarias realmente utilizadas por SHA-256 contrastado con PyPI; instalación sin dependencias opcionales. Consulta directa OSV al par paquete/versión sin coincidencias para esos dos paquetes; no es SBOM de bibliotecas compiladas ni clearance. Se revisaron los avisos DuckDB [GHSA-w2gf-jxc9-pf2q](https://github.com/duckdb/duckdb/security/advisories/GHSA-w2gf-jxc9-pf2q) y [GHSA-vmp8-hg63-v2hp](https://github.com/duckdb/duckdb/security/advisories/GHSA-vmp8-hg63-v2hp) como antecedentes históricos. Las licencias de modelos/pesos y transitivas no se presumen cubiertas por la licencia del proyecto. Antes de instalar otros: resolver versiones, árbol SBOM y scan de artefacto/OS con fecha.

## Protocolo implementado en el ensayo

Flujo propuesto: custodio de Drive/PAICP apto para caso real → proyecta datos mínimos autorizados → supervisor sin mounts de Drive, secretos, D1 o D06 → auxiliar → verificación independiente de forma/identidad → revisión canónica. Ámbito actual exclusivamente TEST y generación local. Hay contrato FABLE-AUX-ACCOUNTING/1, componente y versión fijados, huellas de entrada/consulta/salida, SQL constante interno y oráculo Python independiente; se rechazan scope ajeno, fila truncada, instrucciones textuales, SQL de usuario, sustitución de hash y autorreconocimiento. No se instala ni se llama al motor con el interruptor apagado. No existe callback de escritura ni importación de RAZONA, MEMORY_V2, PAICP, DATA o D06. Se conserva separación de cálculo y valoración: las agrupaciones enteras no son conciliación definitiva; DuckDB puede usar aproximaciones en división decimal, que no se delega.

En el ensayo: motores in-memory, sin credenciales o montajes de expediente, variables de entorno minimizadas, límite temporal por proceso, DuckDB sin extensiones/carga automática/archivos externos y configuración bloqueada. Namespace de red separado probado: conexión de prueba a dirección de documentación retornó ENETUNREACH. Una bandera SQL no es una frontera completa de archivos; aún faltan aislamiento de montaje/identidad productivo, auditoría de sistema y gobernanza. No hay rutas públicas. Desactivación: omitir la ejecución; reversión: retirar este directorio y las ruedas/índices efímeros sin tocar ninguna tabla canónica. Ante error no se promueve ningún resultado.

## Medición reproducible

Cada escala 1.000/5.000/10.000/50.000/100.000 incluye tres ejecuciones nuevas por motor tabular y textual. El analítico procesó filas sintéticas que representan observaciones; el textual frases españolas sintéticas. Son cálculos ejecutados, no estadísticas sobre un expediente. El generador PDF sí produjo archivos PDF sintéticos reales de todas esas escalas y Poppler extrajo su texto, cotejando por ordinal, en un ensayo por tamaño. Ese PDF de una línea por página no mide OCR, tablas, cotejo de folio visual, recuperación tras interrupción ni persistencia canónica integral. No extrapolar su precisión o costo a casos reales.

| Escala | SQLite carga+consulta, mediana s | DuckDB carga+consulta, mediana s | Poppler extracción+hash s | Pico Poppler MiB |
| ---: | ---: | ---: | ---: | ---: |
| 1.000 | 0,0011 | 0,1875 | 0,033 | 11,6 |
| 5.000 | 0,0029 | 0,1895 | 0,116 | 18,0 |
| 10.000 | 0,0053 | 0,2439 | 0,222 | 26,5 |
| 50.000 | 0,0267 | 0,3005 | 1,098 | 94,4 |
| 100.000 | 0,0570 | 0,4383 | 1,889 | 179,2 |

Cotejo analítico exacto de totales/conteos frente al oráculo en las 30 ejecuciones; RSS pico a 100.000: SQLite 40,0 MiB, DuckDB 126,5 MiB. Texto: 30 ejecuciones; conjuntos recuperados idénticos, recall@10 y precisión de resultados 1,0 en cinco consultas sencillas. A 100.000 filas: SQLite FTS5 0,102 s indexación y 0,198 ms por lote de cinco consultas; Tantivy 0,237 s y 0,134 ms. Pico 37,9 vs 51,4 MiB. Ventaja de consulta inferior a 0,1 ms no justifica incorporar otro servicio para este caso. El índice Tantivy de la prueba no guarda cuerpo como campo recuperable, pero incluye términos; no usarlo con reserva sin controles. SQLite FTS5 es solo línea de base en memoria, no segunda memoria propuesta. Las ejecuciones no generaron contratación ni costo facturado; futuro costo por OCR/provisión y discos no está estimado sin medir cargas.

Reproducir con Python 3.12, x86_64 Linux y Poppler 25.03.0 usando los locks específicos. Ejemplos desde el directorio experimental (crear entorno aislado, verificar ruedas y ejecutar con usuario no privilegiado, red cerrada y sin recursos reservados):

    python -m unittest -v
    python benchmark.py duckdb 100000
    python benchmark.py sqlite 100000
    python retrieval_benchmark.py tantivy 100000
    python retrieval_benchmark.py sqlite 100000
    python pdf_benchmark.py 100000

Nueve pruebas de protocolo aprobadas y 100% del texto previsto en esos PDF simples. Solo prototipo aislado; no se declaran acreditados núcleos o explotación, corpus real, fojas, independencia D06 ni READY_FOR_CASES. Siguiente decisión: comparar Docling contra Poppler/Tesseract en páginas nativas/escaneadas, orden y celdas conocidas; ejecutar Z3 sobre premisas formalizadas con contraejemplos (y desconocido) sin mutar PAICP.
