// FABLE QUIEBRA — Cálculo mínimo de intereses (FQ-P05)
// Diseño revisable. NO acredita cálculos ni prelación. Requiere revisión humana y fórmulas normativas completas.
// Solo datos sintéticos. MEMORY_V2_PR39.

export interface InteresInput {
  capital?: number;
  tasaAnual?: number;      // ej. 0.12 para 12%
  dias?: number;
  synthetic?: boolean;
}

export interface InteresResult {
  interes: number | null;
  total: number | null;
  certeza: "[V]" | "[I]" | "[S]" | "[ND]";
  abstencion: boolean;
  motivo?: string;
  formula?: string;
}

/**
 * Cálculo simple de interés simple (base 365).
 * Abstención si faltan datos o no es sintético.
 */
export function calcularInteresSimple(input: InteresInput): InteresResult {
  if (input.synthetic !== true) {
    return {
      interes: null,
      total: null,
      certeza: "[ND]",
      abstencion: true,
      motivo: "Solo se aceptan cálculos sintéticos",
    };
  }

  if (
    typeof input.capital !== "number" ||
    typeof input.tasaAnual !== "number" ||
    typeof input.dias !== "number" ||
    input.capital <= 0 ||
    input.tasaAnual < 0 ||
    input.dias < 0
  ) {
    return {
      interes: null,
      total: null,
      certeza: "[ND]",
      abstencion: true,
      motivo: "Faltan o son inválidos capital, tasaAnual o dias",
    };
  }

  const interes = (input.capital * input.tasaAnual * input.dias) / 365;
  return {
    interes: Math.round(interes * 100) / 100,
    total: Math.round((input.capital + interes) * 100) / 100,
    certeza: "[I]",
    abstencion: false,
    formula: "interes = capital * tasaAnual * dias / 365",
  };
}
