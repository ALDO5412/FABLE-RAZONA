# OCI Always Free — preparación de despliegue aislado FABLE RAZONA

Estado: DISEÑO / NO PROVISIONADO / NO DESPLEGADO
Rama: audit/openjarvis-isolation-20261114; PR #35 Draft
VALIDATION_PENDING; READY_FOR_CASES=false

## Objetivo
Preparar infraestructura reproducible en Oracle Cloud Infrastructure (OCI) sin habilitar ejecución OpenJarvis, expedientes reales ni servicios institucionales. Este documento no acredita P0.

## Límites y compatibilidad
- Usar únicamente recursos con etiqueta **Always Free Eligible** en la región principal de la cuenta.
- Ampere A1 ARM64: asignación Always Free equivalente a 2 OCPU y 12 GB RAM; hasta 200 GB de block volume total, sujeto a límites vigentes y capacidad regional. No asumir disponibilidad.
- Verificar compatibilidad ARM64 de todas las imágenes y dependencias antes de cualquier despliegue.
- La infraestructura gratuita puede ser recuperada por inactividad; no representa garantía de disponibilidad ni respaldo institucional.
- No utilizar créditos promocionales para recursos que luego generen cargos.

## Procedimiento de aprovisionamiento, requiere titular autenticado
1. Crear o iniciar sesión en OCI Free Tier mediante https://cloud.oracle.com/; nunca compartir contraseñas, API keys, tokens ni claves SSH en GitHub o chat.
2. Confirmar la región principal y el tipo de cuenta. Comprobar cuotas, límites y elegibilidad Always Free en la consola.
3. Crear compartimento dedicado `fable-synthetic-validation` y aplicar IAM de mínimo privilegio.
4. Crear VCN/subred y reglas de seguridad restrictivas: no exponer puertos de API ni administración públicamente. Preferir acceso mediante túnel seguro/bastión y listas de origen específicas.
5. Crear instancia `VM.Standard.A1.Flex` ARM64 con imagen Ubuntu u Oracle Linux compatible y etiqueta Always Free Eligible, sin exceder el total de 2 OCPU/12 GB. Elegir volumen mínimo elegible y cifrado habilitado.
6. Configurar autenticación SSH mediante clave pública, endurecimiento del sistema, actualizaciones de seguridad, registro de accesos y restricciones de salida.
7. Preparar runtime de contenedores ARM64 y ejecutar solo pruebas sintéticas offline, con red y ejecución de agentes bloqueadas.
8. Validar por separado: control de costes, conectividad, firewall, inventario de endpoints, regresiones P0-1, logs y aislamiento negativo.
9. Registrar evidencias reproducibles y revisión senior antes de considerar despliegue de un servicio. No conectar Google Drive real ni proveedores institucionales hasta aprobación expresa.

## Condiciones de bloqueo
- No merge a main; no producción; no expedientes reales.
- Sin firma, notificaciones, Human Gate, autonomía ni ejecución de OpenJarvis.
- P0-1 a P0-4 abiertos hasta evidencia institucional.
- No crear ni publicar secretos; no autorizar servicios pagos.
- Esta preparación no instala ni ejecuta infraestructura y no constituye una aprobación de despliegue.

## Criterios de aceptación de preparación
- Inventario de dependencias ARM64 y artefactos reproducibles.
- Diseño de red sin endpoints públicos de aplicación.
- Presupuesto y alertas de consumo verificados en OCI.
- Pruebas de seguridad ejecutadas y auditables en entorno sintético.
- Revisión y autorización humana previas a cualquier cambio de estado.

Fuentes oficiales: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm ; https://www.oracle.com/cloud/free/
