"""Synthetic strategy only. Never import this fixture from a runtime provider."""
def strategy_fixture():
    return {
        "schema":"FABLE_STRATEGY_V1", "mode":"GATHER_EVIDENCE",
        "objective":"Determinar la próxima actuación en un expediente sintético.",
        "stage":"Contraste preliminar", "missing_fact":"Constancia de notificación",
        "alternatives":[
            {"id":"A","action":"Cotejar la constancia","benefit":"Identificar el hito","risk":"La constancia puede faltar"},
            {"id":"B","action":"Pedir certificación","benefit":"Completar la prueba","risk":"La respuesta puede demorar"},
        ],
        "chosen":{"id":"A","reason":"Permite verificar primero el expediente disponible"},
        "next_action":"Consultar el expediente sintético para localizar la notificación",
        "objection":{"argument":"No se conoce la fecha","response":"No afirmar vencimiento antes de verificar"},
        "fallback":{"trigger":"Si no existe constancia","action":"Pedir certificación de la notificación"},
        "deadline":{"status":"UNKNOWN","at":None,"basis":"Falta constancia para computar"},
        "evidence_ids":[], "citation_ids":[],
    }
