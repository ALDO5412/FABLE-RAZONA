# Baseline auditado — 2026-10-21
Ejecutor: ChatGPT, evidencias publicadas por GitHub Actions.
SHA probado: 0ec3b14d7db0d2379d5b57fa9961206f1a5fdb88; Node v20.20.2; UTC 2026-10-21T12:45:15Z.
Subtests en workers-runtime.test.mjs en run #17: 3; en SHA auditado: 3. Los tres son distintos nombres con el mismo repertorio; cambió su manejo de redirecciones.
Suite histórica del run #17: 35, de las cuales 32 pass y 3 fail.
Suite del SHA probado (N2): **43**; literal al final de docs/evidence/test-output.log:
```
# tests 43
# pass 43
# fail 0
EXIT=0
```
Nota: se añadieron 8 pruebas netas al conjunto entre run #17 y SHA probado; no se atribuyen nombres sin diff de la suite completa.
