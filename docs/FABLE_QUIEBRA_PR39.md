# FABLE QUIEBRA: candidato aislado

Estado: **VALIDATION_PENDING** y **FABLE_QUIEBRA_READY_FOR_CASES=false**.
Base: MEMORY_V2_PR39, commit c4ca538b48b719ca296e768291972708e25f9a13.
El candidato no crea motor, base, rutas, credenciales ni expedientes reales.
FABLE CIVIL se integra por reutilización del mismo FableGuard, evidencia,
revisión jurídica y política. No se acredita una integración de interfaz o
de un servicio Civil separado.

## Catálogo de 18 módulos

| N.º | Módulo | Evidencia mínima que el sistema pide verificar |
|---:|---|---|
| 1 | Régimen y transición | Categoría del deudor, actividad y fecha de inicio |
| 2 | Competencia | Domicilio, tribunal, vía y procesos concurrentes |
| 3 | Legitimación y personería | Parte, calidad, mandato y título |
| 4 | Admisibilidad y notificaciones | Solicitud, anexos, resolución y publicación |
| 5 | Plazos, prescripción y caducidad | Inicio, regla de cómputo, hitos y suspensiones |
| 6 | Renegociación | Obligaciones, mora, notificaciones y acuerdo |
| 7 | Reorganización ordinaria | Empresa, pasivo, propuesta y financiamiento |
| 8 | Reorganización simplificada | Tamaño de empresa, pasivo, propuesta y veedor |
| 9 | Liquidación voluntaria | Identidad, inventario, acreedores y juicios |
| 10 | Liquidación forzosa | Causal, título, notificación y oposición |
| 11 | Liquidación simplificada | Tipo de deudor, tamaño, inventario y acreedores |
| 12 | Créditos, preferencias y reparto | Título, cuantía, garantía y objeción |
| 13 | Patrimonio, contratos y garantías | Activo, dominio, gravamen y contrato |
| 14 | Escenario financiero | Período, activo realizable, pasivo y costos |
| 15 | Revocatorias y efectos civiles | Acto, fecha, contraparte y contraprestación |
| 16 | Laboral | Vínculo, remuneraciones, término y cotizaciones |
| 17 | Tributario | Impuesto, período, acto fiscal y saldo |
| 18 | Penal concursal | Hecho, fecha, intervinientes, cargo y descargo |

## Contrato y revisión

FableGuard llama a la revisión concursal cuando recibe FABLE_QUIEBRA o
detecta sus campos de revisión. La especialidad solo admite casos de prueba
TEST-, una de dos acciones no finales y un estado y una versión trazables.
La evidencia de cada hecho debe pertenecer al mismo expediente. La fecha de
corte se coteja con la vigencia y las citas. El HMAC del revisor enlaza
expediente, estado, versión, acción, salida, citas, evidencia y autor. La
validación material requiere el proveedor de revisión independiente del host
para el alcance FABLE_QUIEBRA_REVIEW_V1; un documento no puede otorgarla.

FINANZAS efectúa aritmética determinista en CLP: neto estimado, brecha de
pasivo y cobertura máxima. No liquida créditos, ordena prelaciones, calcula
prescripción legal de oficio ni sustituye el análisis de la prueba. El resto
de módulos define alcance, hechos, familias normativas y revisión exigibles
al motor canónico, no son 17 motores de decisión.

## Fuentes primarias y alcance

- [Ley 20.720, Ley Chile](https://www.bcn.cl/leychile/navegar?idNorma=1058072)
  y [reforma 21.563](https://www.bcn.cl/leychile/navegar?idLey=21563).
- [Código Civil](https://www.bcn.cl/leychile/navegar?idNorma=172986),
  [Código de Comercio](https://www.bcn.cl/leychile/navegar?idNorma=1974),
  [Código de Procedimiento Civil](https://www.bcn.cl/leychile/navegar?idNorma=22740),
  [Código del Trabajo](https://www.bcn.cl/leychile/navegar?idNorma=207436),
  [Código Tributario](https://www.bcn.cl/leychile/navegar?idNorma=6374) y
  [Código Penal](https://www.bcn.cl/leychile/navegar?idNorma=1984).
- [Normas generales Superir](https://www.superir.gob.cl/biblioteca-digital/normas/)
  y [Buscador del Poder Judicial](https://www.pjud.cl/portal-unificado-sentencias).

Las URL son puntos de descubrimiento, no prueba. Las citas judiciales
requieren rol, tribunal, fecha y localizador; además el proveedor del host
debe validar la fuente, el pasaje que respalda la proposición y su vigencia.
No se incluyeron fallos simulados como autoridad ni se acreditó un proveedor
de producción de recuperación jurisprudencial.

## Evidencia y pendientes

Desde plugin-candidate/runtime:
    
    python3 -m unittest -v test_quiebra
    python3 -m unittest -v test_legal_adversarial test_pjud_evidence test_policia

Las 400 pruebas son 18 módulos por 22 vectores más cuatro integraciones.
Se incluyen una solicitud D06 real al verificador Python local con firma
sintética, procesamiento de errores, lectura tras reinicio de proceso,
dos escritores concurrentes y detección de modificaciones del archivo.
La recuperación probada lee el respaldo válido; no efectúa una restauración
en D1. Los dobles de proveedores solo ejercitan el contrato local.

No se acredita: configuración remota del proveedor, D06 → D1 desplegados,
recuperación remota, pruebas con fuentes oficiales dentro del flujo remoto,
validación de exhaustividad jurídica, ni autorización de despliegue.
