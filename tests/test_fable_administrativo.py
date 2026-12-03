"""Pruebas exclusivamente sintéticas, sin conectores remotos."""
import unittest
from datetime import date
from fable_administrativo import (Procedimientos, InMemoryStorage, InMemoryAudit,
    Interesado, Etapa, Documento, Validador, ValidationError, Plazo, Calendario,
    READY_FOR_CASES)

class FakeSecurity:
    def verify(self, doc):
        return True

class Tests(unittest.TestCase):
    def setUp(self):
        self.s = Procedimientos(InMemoryStorage(), InMemoryAudit())
        self.e = self.s.crear("Órgano ficticio", [Interesado("TEST", "Persona sintética", "Domicilio sintético")], "fiscal")
    def test_storage_defensive_copy(self):
        external = self.s.storage.get(self.e.id)
        external.etapa_actual = Etapa.TERMINADO
        self.assertEqual(self.s.storage.get(self.e.id).etapa_actual, Etapa.INICIADO)

    def test_audit_failure_does_not_mutate_stored_expediente(self):
        class FailingAudit:
            def record(self, event):
                raise RuntimeError("synthetic audit failure")
        self.s.audit = FailingAudit()
        with self.assertRaises(RuntimeError):
            self.s.avanzar(self.e.id, "fiscal", Etapa.EN_INSTRUCCION)
        self.assertEqual(self.s.storage.get(self.e.id).etapa_actual, Etapa.INICIADO)

    def test_failed_audit_does_not_register_actuacion(self):
        class FailingAudit:
            def record(self, event):
                raise RuntimeError("synthetic audit failure")
        self.s.audit = FailingAudit()
        with self.assertRaises(RuntimeError):
            self.s.registrar_actuacion(self.e.id, "fiscal", "prueba", "sintética")
        self.assertEqual(len(self.s.storage.get(self.e.id).actuaciones), 0)

    def test_no_real_cases(self):
        self.assertFalse(READY_FOR_CASES)
    def test_create(self):
        self.assertEqual(self.e.etapa_actual, Etapa.INICIADO)
    def test_transition(self):
        self.s.avanzar(self.e.id, "fiscal", Etapa.EN_INSTRUCCION)
        self.assertEqual(self.s.storage.get(self.e.id).etapa_actual, Etapa.EN_INSTRUCCION)
    def test_invalid_transition(self):
        with self.assertRaises(ValidationError):
            self.s.avanzar(self.e.id, "fiscal", Etapa.TERMINADO)
    def test_acl(self):
        with self.assertRaises(PermissionError):
            self.s.avanzar(self.e.id, "intruso", Etapa.EN_INSTRUCCION)
    def test_acto(self):
        self.s.avanzar(self.e.id, "fiscal", Etapa.EN_INSTRUCCION)
        a = self.s.preparar_acto(self.e.id, "fiscal", "resolución", "hechos", "normas", "decisión", "competencia")
        self.assertEqual(a.estado.value, "VALIDATION_PENDING")
    def test_acto_incompleto(self):
        self.s.avanzar(self.e.id, "fiscal", Etapa.EN_INSTRUCCION)
        with self.assertRaises(ValidationError):
            self.s.preparar_acto(self.e.id, "fiscal", "resolución", "", "normas", "decisión", "competencia")
    def test_document_fail_closed(self):
        d = Documento("d1", "ficticio.pdf", "a"*64, True, "encrypted://synthetic")
        with self.assertRaises(ValidationError):
            self.s.registrar_documento(self.e.id, "fiscal", d)
    def test_document_security(self):
        s = Procedimientos(InMemoryStorage(), InMemoryAudit(), FakeSecurity())
        e = s.crear("Órgano ficticio", [Interesado("T", "Persona", "Domicilio")], "fiscal")
        s.registrar_documento(e.id, "fiscal", Documento("d1", "test", "a"*64, True, "encrypted://synthetic"))
        self.assertEqual(len(s.storage.get(e.id).documentos), 1)
    def test_calendar(self):
        self.assertEqual(Calendario(set()).vencimiento(Plazo(date(2026, 11, 6), 1)), date(2026, 11, 9))
    def test_calendar_fail_closed(self):
        with self.assertRaises(ValidationError):
            Calendario().vencimiento(Plazo(date(2026, 11, 6), 1))
    def test_request(self):
        with self.assertRaises(ValidationError):
            Validador.solicitud(Interesado("T", "Persona", "Domicilio"), "hechos", "", "firma", "fecha", "órgano")
    def test_human_gate_terminal(self):
        self.s.avanzar(self.e.id, "fiscal", Etapa.EN_INSTRUCCION)
        self.s.preparar_acto(self.e.id, "fiscal", "resolución", "hechos", "normas", "objeto", "competencia")
        with self.assertRaises(ValidationError):
            self.s.avanzar(self.e.id, "fiscal", Etapa.TERMINADO)

if __name__ == "__main__":
    unittest.main()
