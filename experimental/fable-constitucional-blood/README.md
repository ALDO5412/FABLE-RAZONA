# FABLE Constitucional — prototipo Blood

Módulo experimental de control documental. El motor Blood exporta `fable_constitucional_evaluar(u32) -> u32` y se empaqueta como WebAssembly. Nunca decide procedencia ni redacta presentaciones listas para interponer.

No contiene datos reales, red, persistencia, modelos ni acceso a Drive. Las marcas de verificación son declaraciones de quien alimenta la prueba, no comprobaciones automáticas. La salida `[I]` significa que se declararon todos los controles, no que se verificó jurídicamente el caso.

La ruta `POST /api/tests/constitucional` del Worker requiere JWT válido de Cloudflare Access y `ENABLE_SYNTHETIC_TESTS=true`. Acepta exclusivamente un `case_id` con prefijo `TEST-` y seis banderas booleanas: `hechos`, `derecho`, `fuente_primaria`, `competencia`, `plazo`, `revision_humana`. No admite hechos, documentos ni citas. Devuelve código 1–6 para el primer control faltante; 0 significa que las seis marcas fueron declaradas. El identificador y el resultado no se persisten. `READY_FOR_CASES=false`.

Desde esta carpeta ejecutar `blood check`, `blood test`, `blood lint` y `blood build fable_constitucional --emit cdylib --target wasm32-unknown-unknown -o constitucional.wasm`. En este entorno se usaron Blood 0.0.30, Clang 19.1.7 y wasm-ld 19.1.7; SHA-256 del binario: `03ef21b609a61bf42f704135cce43c21e42e74cb31d5d954e442ad7c6bd4f475`. Desde la raíz de FABLE ejecutar `npm ci`, `npm run check`, `npm test` y `npx wrangler deploy --dry-run`. No desplegar ni activar pruebas sintéticas en producción.

Integración futura: validación de fuente primaria y vigencia; competencia, legitimación y plazos con base normativa contrastada; autorización y auditoría; almacenamiento canónico en Drive; aprobación humana; aislamiento por expediente. Mantener MEMORY_V2_PR39 y READY_FOR_CASES=false hasta certificación integral.
