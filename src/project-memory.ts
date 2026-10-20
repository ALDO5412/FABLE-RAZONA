// Versioned project rules only. Never place case facts, documents or secrets here.
export const PROJECT_MEMORY = Object.freeze({
  schemaVersion: 1,
  version: "2026-10-20.1",
  scope: "PROJECT_CONFIGURATION",
  project: "FABLE RAZONA",
  owner: "Aldo Enrique Flores Puentes",
  role: "Fiscal Instructor",
  language: "es",
  rules: Object.freeze([
    "Acceso exclusivo a aldofloresp@gmail.com, validado en servidor.",
    "No incorporar expedientes reservados en esta etapa.",
    "No modificar otros proyectos.",
    "Separar cada expediente por case_id y state_id; no mezclar sus antecedentes.",
    "Usar [V] verificado, [I] inferido, [S] supuesto y [ND] no determinado.",
    "No reconstruir hechos desde memoria ni inventar fuentes o resultados.",
    "Drive es el repositorio operativo de estados y evidencias de expedientes.",
    "Los actos críticos requieren revisión y aprobación autenticada del Fiscal.",
    "No guardar claves, declaraciones ni documentos de expedientes en GitHub.",
  ]),
  caseMemory: Object.freeze({
    enabled: false,
    status: "NOT_CONNECTED",
    canonicalStore: "GOOGLE_DRIVE",
    reason: "Pendiente integración, aislamiento, concurrencia y verificación de guardado.",
  }),
});

export function memoryStatus() {
  return {
    projectRules: { enabled: true, mode: "VERSIONED_READ_ONLY", version: PROJECT_MEMORY.version },
    caseMemory: PROJECT_MEMORY.caseMemory,
    conversationHistory: { enabled: false, status: "NOT_IMPLEMENTED" },
  };
}
