"""FABLE-Administrativo: núcleo sintético; no emite actos ni habilita casos reales."""
from __future__ import annotations
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from enum import Enum
from typing import Protocol
from uuid import uuid4
import re
from copy import deepcopy

READY_FOR_CASES = False

def utcnow() -> datetime:
    return datetime.now(timezone.utc)

class ValidationError(ValueError):
    """Validación jurídica o técnica fallida."""

class Etapa(str, Enum):
    INICIADO = "INICIADO"
    EN_INSTRUCCION = "EN_INSTRUCCION"
    TERMINADO = "TERMINADO"

class Estado(str, Enum):
    VALIDATION_PENDING = "VALIDATION_PENDING"
    VALIDADO = "VALIDADO"
    RECHAZADO = "RECHAZADO"

@dataclass(frozen=True)
class Interesado:
    id: str
    nombre: str
    domicilio: str
    medio_notificacion: str = ""
    representante: str = ""

@dataclass(frozen=True)
class Documento:
    id: str
    nombre: str
    sha256: str
    cifrado_verificado: bool
    uri_segura: str
    firma_verificada: bool = False
    acl: dict[str, list[str]] = field(default_factory=dict)
    metadata: dict = field(default_factory=dict)

@dataclass(frozen=True)
class Actuacion:
    id: str
    fecha: datetime
    tipo: str
    descripcion: str
    autor: str
    documentos: tuple[str, ...] = ()

@dataclass(frozen=True)
class Plazo:
    inicio: date
    dias: int
    tipo: str = "habil"
    suspendido: bool = False

@dataclass
class ActoAdministrativo:
    id: str
    tipo: str
    numero: str | None
    fecha: date | None
    fundamentos_hecho: str
    fundamentos_derecho: str
    objeto: str
    competencia: str
    autoridad: str
    notificacion: str = ""
    publicacion: str = ""
    estado: Estado = Estado.VALIDATION_PENDING
    firmado: bool = False
    metadata: dict = field(default_factory=dict)

@dataclass
class Expediente:
    id: str
    fecha_inicio: datetime
    organo: str
    interesados: list[Interesado]
    etapa_actual: Etapa = Etapa.INICIADO
    estado: Estado = Estado.VALIDATION_PENDING
    plazo_maximo: Plazo | None = None
    actuaciones: list[Actuacion] = field(default_factory=list)
    documentos: list[Documento] = field(default_factory=list)
    actos: list[ActoAdministrativo] = field(default_factory=list)
    metadata: dict = field(default_factory=dict)
    acl: dict[str, list[str]] = field(default_factory=dict)

class StoragePort(Protocol):
    def save(self, expediente: Expediente) -> None: ...
    def get(self, id: str) -> Expediente: ...

class AuditPort(Protocol):
    def record(self, event: dict) -> None: ...

class DocumentSecurityPort(Protocol):
    def verify(self, document: Documento) -> bool: ...

class NotificationPort(Protocol):
    def notify(self, expediente: Expediente, acto: ActoAdministrativo) -> str: ...

class ProcurementPort(Protocol):
    def lookup(self, reference: str) -> dict: ...

class InMemoryStorage:
    """Copias defensivas sintéticas; sin transacciones ni durabilidad productiva."""
    def __init__(self):
        self.data: dict[str, Expediente] = {}
    def save(self, expediente: Expediente) -> None:
        self.data[expediente.id] = deepcopy(expediente)
    def get(self, id: str) -> Expediente:
        return deepcopy(self.data[id])

class InMemoryAudit:
    """Auditoría no inmutable, solo para pruebas."""
    def __init__(self):
        self.events: list[dict] = []
    def record(self, event: dict) -> None:
        self.events.append(event)

class Calendario:
    """Cómputo auxiliar. Artículos 23-27 Ley 19.880; feriados deben verificarse."""
    def __init__(self, feriados: set[date] | None = None):
        self.feriados = feriados
    def vencimiento(self, plazo: Plazo) -> date:
        if plazo.suspendido:
            raise ValidationError("Plazo suspendido: requiere revisión")
        if plazo.dias < 0:
            raise ValidationError("Días negativos")
        if plazo.tipo == "corrido":
            return plazo.inicio + timedelta(days=plazo.dias)
        if plazo.tipo != "habil" or self.feriados is None:
            raise ValidationError("Calendario hábil no validado")
        actual, restantes = plazo.inicio, plazo.dias
        while restantes:
            actual += timedelta(days=1)
            if actual.weekday() < 5 and actual not in self.feriados:
                restantes -= 1
        return actual

class Validador:
    """Reglas mínimas, no dictamen de legalidad."""
    @staticmethod
    def solicitud(interesado: Interesado, hechos: str, peticion: str, firma: str, lugar_fecha: str, organo: str) -> None:
        # Art. 30: revisar representación, medios y excepciones en casos concretos.
        if not all(x and x.strip() for x in (interesado.id, interesado.nombre, interesado.domicilio, hechos, peticion, firma, lugar_fecha, organo)):
            raise ValidationError("Solicitud incompleta (art. 30)")
    @staticmethod
    def documento(documento: Documento, security: DocumentSecurityPort | None) -> None:
        if not re.fullmatch(r"[a-fA-F0-9]{64}", documento.sha256):
            raise ValidationError("SHA-256 inválido")
        if not documento.cifrado_verificado or not documento.uri_segura:
            raise ValidationError("Cifrado o referencia segura no acreditados")
        if security is None or security.verify(documento) is not True:
            raise ValidationError("Adaptador criptográfico no validó documento")
    @staticmethod
    def acto(acto: ActoAdministrativo) -> None:
        # Arts. 11 y 41: motivación; competencia declarada no acredita competencia legal.
        if not all(x and x.strip() for x in (acto.tipo, acto.fundamentos_hecho, acto.fundamentos_derecho, acto.objeto, acto.competencia, acto.autoridad)):
            raise ValidationError("Acto incompleto o sin motivación")
        if acto.firmado and (not acto.numero or not acto.fecha):
            raise ValidationError("Acto firmado sin número o fecha")
    @staticmethod
    def principios(expediente: Expediente) -> dict[str, str]:
        # Art. 4 y siguientes: requieren revisión contextual, nunca cumplimiento presunto.
        return {x: "REQUIERE_REVISION" for x in (
            "escrituracion", "gratuidad", "celeridad", "conclusivo", "economia",
            "contradictoriedad", "imparcialidad_abstencion", "no_formalizacion",
            "inexcusabilidad", "impugnabilidad", "transparencia_publicidad")}

class Procedimientos:
    """Servicio de borradores sintéticos. No emite ni notifica actos reales."""
    def __init__(self, storage: StoragePort, audit: AuditPort, security: DocumentSecurityPort | None = None):
        self.storage, self.audit, self.security = storage, audit, security
    @staticmethod
    def _authorize(exp: Expediente, actor: str, permiso: str) -> None:
        if not actor or permiso not in exp.acl.get(actor, []):
            raise PermissionError("ACL denegada")
    def _save(self, exp: Expediente, actor: str, action: str) -> None:
        # La copia defensiva impide mutaciones no confirmadas si falla auditoría.
        # NO es transacción atómica: un fallo de storage puede dejar evento huérfano.
        self.audit.record({"expediente_id": exp.id, "actor": actor, "accion": action, "fecha": utcnow().isoformat()})
        self.storage.save(exp)
    def crear(self, organo: str, interesados: list[Interesado], actor: str, metadata: dict | None = None) -> Expediente:
        if not organo.strip() or not actor.strip() or not interesados:
            raise ValidationError("Datos iniciales insuficientes")
        exp = Expediente(str(uuid4()), utcnow(), organo, interesados, metadata=metadata or {},
                         acl={actor: ["leer", "escribir", "avanzar", "emitir"]})
        self._save(exp, actor, "CREAR")
        return exp
    def registrar_documento(self, id: str, actor: str, documento: Documento) -> None:
        exp = self.storage.get(id)
        self._authorize(exp, actor, "escribir")
        if exp.etapa_actual == Etapa.TERMINADO:
            raise ValidationError("Expediente terminado")
        Validador.documento(documento, self.security)
        if any(d.id == documento.id for d in exp.documentos):
            raise ValidationError("Documento duplicado")
        exp.documentos.append(documento)
        self._save(exp, actor, "DOCUMENTO:" + documento.id)
    def registrar_actuacion(self, id: str, actor: str, tipo: str, descripcion: str, documentos: tuple[str, ...] = ()) -> Actuacion:
        exp = self.storage.get(id)
        self._authorize(exp, actor, "escribir")
        if exp.etapa_actual == Etapa.TERMINADO or not tipo.strip() or not descripcion.strip():
            raise ValidationError("Actuación incompatible o incompleta")
        if not set(documentos).issubset({d.id for d in exp.documentos}):
            raise ValidationError("Documento no registrado")
        act = Actuacion(str(uuid4()), utcnow(), tipo, descripcion, actor, documentos)
        exp.actuaciones.append(act)
        self._save(exp, actor, "ACTUACION:" + act.id)
        return act
    def avanzar(self, id: str, actor: str, destino: Etapa) -> None:
        exp = self.storage.get(id)
        self._authorize(exp, actor, "avanzar")
        if (exp.etapa_actual, destino) not in ((Etapa.INICIADO, Etapa.EN_INSTRUCCION), (Etapa.EN_INSTRUCCION, Etapa.TERMINADO)):
            raise ValidationError("Transición inválida")
        if destino == Etapa.TERMINADO:
            raise ValidationError("Terminación bloqueada: requiere validación humana del acto o causal legal")
        exp.etapa_actual = destino
        self._save(exp, actor, "ETAPA:" + destino.value)
    def preparar_acto(self, id: str, actor: str, tipo: str, fundamentos_hecho: str, fundamentos_derecho: str, objeto: str, competencia: str) -> ActoAdministrativo:
        exp = self.storage.get(id)
        self._authorize(exp, actor, "emitir")
        if exp.etapa_actual != Etapa.EN_INSTRUCCION:
            raise ValidationError("Etapa incompatible")
        acto = ActoAdministrativo(str(uuid4()), tipo, None, None, fundamentos_hecho, fundamentos_derecho, objeto, competencia, actor)
        Validador.acto(acto)
        exp.actos.append(acto)
        self._save(exp, actor, "BORRADOR_ACTO:" + acto.id)
        return acto
