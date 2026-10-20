# FABLE RAZONA: continuidad técnica

- Alcance autorizado: únicamente `ALDO5412/FABLE-RAZONA` y Worker `fable-razona`.
- Titular: Aldo Enrique Flores Puentes, Fiscal Instructor. Acceso exclusivo a `aldofloresp@gmail.com`.
- No incorporar expedientes reservados ni claves en el repositorio.
- Leer `src/project-memory.ts` y `docs/MEMORY.md` antes de modificar persistencia.
- No inferir estados de Cloudflare a partir del código. Distinguir [V], [I], [S] y [ND].
- Drive es el repositorio canónico de estados y evidencias de expedientes; cualquier integración debe cumplir aislamiento, concurrencia y lectura posterior de la skill FABLE.
- No declarar memoria de expedientes habilitada ni producción certificada sin comprobar el flujo completo.
- Validar con `npm ci`, `npm run check`, `npm test` y compilación de Wrangler antes de publicar cambios.
