# Actualización D06 para FABLE Eléctrico

Candidato aislado de MEMORY_V2_PR39. Empaqueta en el mismo proceso Python
el verificador canónico, la política, FABLE_ELECTRICO_REVIEW_V1 y FABLE_STRATEGY_V1.
No clona la memoria ni modifica la versión del protocolo d06-2. No altera
el despliegue de Render ni configura recursos Cloudflare.

Una revisión eléctrica requiere permiso exclusivo LEGAL_VALIDATE: nunca
otorga permisos de lectura, escritura o búsqueda de memoria. El resultado
del transporte (HTTP 200) no es el resultado jurídico: se debe verificar
`legal_decision.outcome`. Sin proveedor independiente, las decisiones
jurídicas no pasan; la solicitud no puede elegir el proveedor.

## Comprobación reproducible

- Desde `plugin-candidate/runtime`: `python3 -m unittest -v test_d06_electrico_http`.
- Interfaz real HTTP local: ocho rutas positivas con fuentes, revisor y
  credenciales sintéticas; rechazos de recibo, estrategia, proveedor ausente,
  falta de autenticación, permiso incompatible y caducidad.
- Desde la raíz: `docker build -f d06-candidate/Dockerfile -t fable-d06:candidate .`.
  El contenedor no incluye claves ni el proveedor de pruebas. No publica puertos.
  El ID de imagen registrado por CI identifica su compilación de prueba,
  no corresponde a un digest de un servicio desplegado.

## Bloqueos antes de desplegar

1. Proveer un host autorizado con un revisor independiente que confirme
   fuentes y vigencia y reconozca ambos alcances, sin confiar en declaraciones
   del autor del caso. Mantener el cierre por defecto.
2. Configurar el enlace de servicio privado y la credencial de D06 en el
   entorno aislado; no abrir rutas públicas ni cambiar Workers históricos.
3. Renovar autenticación de prueba y repetir el flujo remoto con una solicitud
   válida y una denegada, comprobando contenido del artefacto, recibos, persistencia
   y aislamiento sobre la D1 canónica. No reutilizar los datos locales como
   evidencia de acreditación remota.

`FABLE_ELECTRICO_READY_FOR_CASES=false`. Solo datos sintéticos.
