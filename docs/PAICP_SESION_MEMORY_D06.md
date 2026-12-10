# Reanudación de PAICP y enlace de decisiones D06
ChatGPT conserva la entrada por el conector Drive existente. Un despacho futuro deberá resolver el expediente autorizado y pasar al núcleo solo la referencia canónica, no credenciales del conector. Google Drive sigue siendo la única fuente de originales. Este cambio no instala ese despacho ni habilita casos reales.

## Flujo interno
- `recoverPaicpSession` exige expediente, estado, revisión exacta y SHA-256 del inventario. Reconstruye los bloques desde las revisiones cifradas de MEMORY_V2 y verifica permisos de nuevo. No depende de reintroducir evidencia de la conversación.
- Solo un expediente TEST completo sin brecha estructural material produce un objetivo de revisión. El objetivo incluye un compromiso del paquete reconstruido y del recibo exacto de MEMORY_V2. Se calcula su huella en un formato determinista y sin datos de expedientes reales.
- La ruta legal de D06 existente, autenticada y con el mismo verificador/política, conserva el control de la decisión. No permitir al solicitante afirmar que D06 aprobó. En el espacio reservado TEST-LEGAL-PAICP, no persistir decisiones cuyo hash de salida no corresponde a la clave de esa salida. No se agrega ninguna ruta HTTP.
- Una revisión recuperada sin comprobante muestra `D06_RECEIPT_PENDING`. Un rechazo vinculado sigue siendo rechazo. Si existe un PASS enlazado, solo documenta la decisión legal respecto del objetivo exacto de revisión; no representa revisión probatoria integral ni autorización del fiscal.
- Al recuperar, se verifica vinculación y vigencia de la política del comprobante. Cambiar caso, estado, versión o contenido altera el destino de la vinculación. No promover comprobantes históricos de una revisión a otra. El orquestador de sesión autorizado deberá fijar la revisión vigente, no elegirla por similitud.

## Límite importante
El contrato legal actual no verifica por sí solo la semántica del paquete PAICP, la autoridad de Drive, la trazabilidad de cada página, ni el cálculo DATA. Un dictamen sobre una referencia/huella no sustituye la revisión del contenido. Falta la emisión auténtica de la evaluación PAICP completa y el puente autenticado desde la sesión de ChatGPT al núcleo desplegado. Las banderas de acreditación, carácter definitivo y admisión de casos quedan en falso.

En desarrollo se comprobó el encadenamiento con D1 local, reinicio y el mediador real del Worker frente a un simulador de respuesta D06 para el transporte. No acredita respuesta de D06 remoto ni recuperación de una conversación real. No se abrió, transfirió ni usó un sumario, no se cambió el complemento instalado y no se desplegó.
