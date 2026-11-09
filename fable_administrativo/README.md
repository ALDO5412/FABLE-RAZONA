# FABLE-Administrativo

Módulo autocontenido Python 3.11+, exclusivamente sintético y no productivo.

**Estado:** VALIDATION_PENDING; READY_FOR_CASES=false. No ejecutar sobre expedientes reales.

## Estructura
- `core.py`: modelos de expedientes, actos, actuaciones, documentos, interesados, plazos; máquina de estados; validadores; interfaces de persistencia, auditoría, cifrado, notificaciones y compras públicas.
- `__init__.py`: API pública.
- `../tests/test_fable_administrativo.py`: pruebas sintéticas.

## Pruebas
Desde la raíz del repositorio: `python -m unittest discover -s tests -p 'test_fable_administrativo.py' -v`.

## Ejemplo
```python
from fable_administrativo import Procedimientos, InMemoryStorage, InMemoryAudit, Interesado, Etapa
service = Procedimientos(InMemoryStorage(), InMemoryAudit())
exp = service.crear("Órgano ficticio", [Interesado("T", "Persona sintética", "Domicilio sintético")], "fiscal")
service.avanzar(exp.id, "fiscal", Etapa.EN_INSTRUCCION)
```

## Referencias legales por verificar para uso real
Ley 19.880: principios (arts. 4 y siguientes), solicitudes (art. 30), motivación (arts. 11 y 41), plazos (arts. 23-27), notificación y publicación (arts. 45 y siguientes). Leyes 20.285 y 21.180, con sus excepciones y vigencias aplicables. Los principios no se presumen satisfechos; `principios()` devuelve REQUIERE_REVISION. El plazo general del art. 27 no implica caducidad automática. No hay validación de dictámenes CGR específicos.

## Seguridad y limitaciones
- ACL demostrativa por expediente, sin autenticación ni control documental granular de servidor.
- `DocumentSecurityPort.verify` debe conectarse a verificación criptográfica real; sin adaptador se rechaza el documento.
- `InMemoryStorage` y `InMemoryAudit` no son durables, transaccionales ni aptos para producción.
- El servicio no firma, emite, publica, notifica ni termina expedientes: exige Human Gate.
- No se ha implementado calendario oficial de feriados, suspensión/prórroga, notificaciones, firma PAdES ni almacenamiento cifrado.
- No conectar automáticamente a FABLE-CIA, PREINVERSION ni otros expedientes.
- No desplegar, no hacer merge y no alterar READY_FOR_CASES=false.
