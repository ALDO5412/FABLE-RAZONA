# Auxiliar Z3: verificación formal acotada

Z3 incorporado únicamente al directorio experimental, desactivado por defecto. Procesa restricciones aritméticas enteras nombradas del tipo x−y≤c para un solo ámbito sintético. 64 eventos y 256 restricciones como máximo, entrada JSON por stdin limitada a 64 KiB, no admite código SMT ni instrucciones de documentos. El contrato registra versión, ámbito y huella del conjunto ordenado.

El beneficio probado es distinguir un conflicto conjunto de tres premisas sin conflicto en pares y devolver sus identificadores. Un comprobador independiente de ciclos negativos controla la respuesta y el subconjunto incompatible. El resultado no prueba que las premisas describan hechos ni que correspondan a reglas jurídicas válidas. Si el presupuesto del solver se agota, devuelve UNKNOWN sin identificar culpabilidad, evidencia acreditada ni cierre.

Ejecutado con Z3 5.5.0.0, licencia MIT y artefacto wheel contrastado con SHA-256 de PyPI. 8 pruebas de verificador, incluyendo 32 casos deterministas de contraste e indeterminación por recurso, 17 en combinación con el protocolo previo. Ejecución local bajo namespace sin red, sin montar o consultar Google Drive, sin credenciales. No significa aislamiento de montaje productivo/suficiencia D06. Ningún cambio fuera de experiments/noncontamination y docs; reversión mediante no activación o retiro del auxiliar.

    python -m unittest -v test_z3_temporal
    python z3_temporal.py --scope TEST-FABLE-FORMAL

Para un ensayo habilitado e independiente, usar --enable-test con JSON tipificado de prueba y un supervisor externo que limite tiempo y recursos. No se instala como dependencia de FABLE, no tiene llamadas a MEMORY_V2 ni modifica producción. [Release upstream](https://github.com/Z3Prover/z3/releases/tag/z3-5.5.0) y [controles de tiempo y recursos](https://microsoft.github.io/z3guide/programming/Parameters/).

Docling continúa en evaluación: no se instala en esta etapa ni se afirma que supere a Poppler/Tesseract en tablas/OCR. Requiere resolver pesos y licencias exactas y efectuar ese contraste sin red.
