# Drive directo para PAICP: transición de solo lectura

Fuente documental única: Google Drive del titular. No cambiar permisos en las carpetas, ni copiar expedientes a otro repositorio. MEMORY_V2 sigue siendo el único estado analítico canónico; no se modifican la política P0, la admisión reservada ni D06.

## Entrada operativa elegida

ChatGPT es la entrada para el usuario y debe aprovechar su conector existente a Google Drive. No exigir otro portal, una segunda conexión de Google ni un equipo específico. Una invocación con el nombre de un expediente resuelve un caso y su raíz autorizada; no abre búsquedas cruzadas. Si existen varias carpetas y no puede verificarse cuál es la oficial, no se mezclan. El acceso observado desde ChatGPT permite localizar carpetas; no acredita acceso del núcleo a los documentos reservados ni habilita su análisis.

El conector de la sesión no debe prestar sus credenciales al backend. Para la continuidad, el puente al núcleo canónico deberá vincular la identidad autenticada, el caso, la revisión del original y los recibos de observación; deberá revalidar permisos antes de recuperar resultados. MEMORY_V2 guarda solo estado analítico autorizado y D06 mantiene el dictamen independiente. No transferir originales al backend ni persistir material reservado antes de habilitar el entorno para tal fin.

## Estado
La extensión privada instalada ya declara Drive como fuente, pero su contrato no realizaba I/O. El conector de este chat puede listar carpetas bajo la sesión del titular; eso no autentica al runtime de FABLE y su sesión no se puede tomar como credencial del servicio.

Como alternativa experimental no requerida para este flujo y fuera de la ruta activa, el adaptador de desarrollo incorpora la API real de Google Drive v3 por HTTPS, GET exclusivamente, sin redirecciones ni proxy. Enumera únicamente una raíz privada marcada para TEST, revisa la pertenencia de los hijos, no sigue accesos directos y rechaza listados incompletos, variantes entre dos lecturas o carpetas no autorizadas. Conserva explícitamente en inventario los tipos no procesados. Dos listados coincidentes no prueban atomicidad de Drive.

Para PDF de ensayo el adaptador usa autorización por archivo, comprueba pertenencia, versión y hash de bytes, verifica la versión y su ascendencia de nuevo, y entrega al extractor PAICP preexistente el archivo temporal privado. Emite el descriptor y observaciones que consume el cursor TEST de MEMORY_V2, no crea estado propio. No persiste información en Drive ni modifica ACL, ni se añade una ruta pública. La función de procesamiento completo puede usar un consumidor por documento con la misma copia temporal; llamar la función de conveniencia por cada ventana implica descargar de nuevo el PDF.

Las credenciales no están en el código, no se piden por chat y no se obtuvieron ni usaron credenciales del titular en desarrollo. El adaptador no instala ni provee un gestor OAuth por sí solo. Si en el futuro se autoriza una integración directa distinta del conector de ChatGPT, requerirá una identidad OAuth propia en el entorno autorizado, con autorización nativa limitada a los archivos de la carpeta confirmada. No es un requisito para la localización vía ChatGPT ni habilita la revisión integral. La concesión amplia sobre todo Drive no es un sustituto de la delimitación por expediente. Los originales reservados deben seguir inaccesibles hasta satisfacer P0.

Referencias: [API de archivos v3](https://developers.google.com/workspace/drive/api/reference/rest/v3/files), [paginación y resultado incompleto](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list), [ámbitos de autorización](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).

Validación de contrato local, no conexión acreditada: python -m unittest discover -s tools/paicp -p 'test_drive_snapshot.py'. El alcance de la autorización se valida en el proveedor; el rótulo interno de la credencial solo restringe qué camino la acepta. Sin despliegue, sin acceso real a documentos reservados y sin cambios a las banderas de admisión.
