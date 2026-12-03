# Ejecución desatendida — pruebas D01/D02/D13

Fecha: 2026-10-23. Rama: `integration/staging-deploy`.
Código examinado: `ec5e9c5eab2f2e8f45db786df94175e0b92eba24`.

## Resultado literal y alcance

| Defecto | Arranque del script | Prueba en Cloudflare | Bloqueo |
|---|---|---|---|
| D01 | FAIL, exit 1, tres intentos | NOT_TESTED | `CLOUDFLARE_API_TOKEN is missing` |
| D02 | FAIL, exit 1, tres intentos del mismo harness D1 | NOT_TESTED | `CLOUDFLARE_API_TOKEN is missing` |
| D13 | FAIL, exit 1, tres intentos | NOT_TESTED | `Pause staging writers and pass --maintenance-confirmed`; token ausente además |

Un fallo de arranque no demuestra un fallo ni un PASS de idempotencia, SQL o restauración en Cloudflare. No se marcarán estos defectos como validados remotamente.

Se comprobaron únicamente los indicadores de presencia, sin leer ni registrar valores: `CLOUDFLARE_API_TOKEN` ausente; `CLOUDFLARE_ACCOUNT_ID` no configurado con la cuenta indicada. El ID público conocido puede configurarse; no sustituye al token. El mensaje del usuario contenía un marcador de posición y no una credencial ejecutable. No se buscaron tokens en archivos privados ni se sustituyeron por claves internas D06/D07.

## Intentos 1, 2 y 3

En cada intento se ejecutaron, sin cambiar código ni inventar credenciales:

```text
node scripts/test-remote-d1.js --execute
exit_code=1
FAIL D1 rehearsal; no PASS evidence issued. Inspect staging with the TEST-PHASE6 prefix; no automatic cleanup of immutable evidence.

node scripts/backup-restore-remote.js --execute
exit_code=1
FAIL remote recovery rehearsal; inspect private resources/checkpoint files. No deletion or schema weakening of source was requested. Clones retained for inspection.
```

La construcción aislada de `StagingClient` confirmó el mensaje exacto:

```text
CLOUDFLARE_API_TOKEN is missing
```

El código de D13 comprueba mantenimiento antes de construir el cliente. No se añadió `--maintenance-confirmed` sin haber verificado una pausa de escritores. Su precondición concreta es:

```text
Pause staging writers and pass --maintenance-confirmed
```

La frase genérica del script sobre clones retenidos es parte de su handler de error. **En estos intentos no se crearon clones ni checkpoints**: D1 se detuvo en el constructor y D13 antes de entrar al ensayo. No hubo peticiones a la API de Cloudflare, exportaciones, borrados, importaciones, despliegues ni cambios de claves.

## Decisión tras tres intentos

No corregir un script para omitir autenticación o mantenimiento. El bloqueo es de prerrequisitos; no hay evidencia de un defecto del código a reparar. Conservar el resultado remoto NOT_TESTED y continuar con las tareas documentales independientes, como autorizó Aldo, sin preguntas.

Para reanudar posteriormente: proporcionar una credencial temporal al proceso mediante canal seguro, fijar la cuenta `3543787b81dd7a1931a127706f3b1848`, verificar permisos D1/KV y la pausa efectiva de staging, y ejecutar los dos comandos de la guía FASE 6 con los flags correspondientes. D13 solo borra/restaura en recursos nuevos y limita KV al prefijo sintético; no acredita recuperación del KV de autenticación ni del Durable Object D07.

Este bloqueo no es un error de red: la ejecución se detuvo antes de realizar llamadas remotas. Se continúa con la guía Access y el plan FASE 7. Si aparece un error de red o presión de contexto, se generará HANDOFF_REPORT.md, se intentará publicar ese punto de control y se detendrá el trabajo según el mandato.
