// FABLE QUIEBRA — Clasificación mínima FQ-01 (Empresa vs Persona Deudora)
// Diseño revisable. No acredita FQ-P01/FQ-P02. Requiere revisión jurídica humana.
// Arquitectura MEMORY_V2_PR39. Solo datos sintéticos.

export type DebtorType = "EMPRESA" | "PERSONA" | "ND";

export interface ClassificationInput {
  isLegalEntity?: boolean;          // persona jurídica
  hasCommercialActivity?: boolean;  // giro comercial habitual
  isNaturalPerson?: boolean;
}

export interface ClassificationResult {
  tipo: DebtorType;
  certeza: "[V]" | "[I]" | "[S]" | "[ND]";
  fundamento: string;
  articulo: string;
  abstencion: boolean;
  motivo?: string;
}

/**
 * Clasificación preliminar según Ley 20.720 art. 1.
 * Abstención obligatoria si faltan datos decisivos.
 */
export function clasificarDeudor(input: ClassificationInput): ClassificationResult {
  // Datos decisivos faltantes → abstención
  if (input.isLegalEntity === undefined && input.isNaturalPerson === undefined) {
    return {
      tipo: "ND",
      certeza: "[ND]",
      fundamento: "Datos insuficientes para determinar tipo de deudor",
      articulo: "Ley 20.720 art. 1",
      abstencion: true,
      motivo: "Falta indicar si es persona jurídica o persona natural",
    };
  }

  if (input.isLegalEntity === true) {
    return {
      tipo: "EMPRESA",
      certeza: "[V]",
      fundamento: "Persona jurídica con capacidad de ser Empresa Deudora",
      articulo: "Ley 20.720 art. 1 y art. 2",
      abstencion: false,
    };
  }

  if (input.isNaturalPerson === true && input.hasCommercialActivity === true) {
    return {
      tipo: "EMPRESA",
      certeza: "[I]",
      fundamento: "Persona natural con giro comercial habitual puede calificar como Empresa Deudora",
      articulo: "Ley 20.720 art. 1",
      abstencion: false,
    };
  }

  if (input.isNaturalPerson === true && input.hasCommercialActivity === false) {
    return {
      tipo: "PERSONA",
      certeza: "[V]",
      fundamento: "Persona natural sin giro comercial habitual",
      articulo: "Ley 20.720 art. 1",
      abstencion: false,
    };
  }

  // Caso residual
  return {
    tipo: "ND",
    certeza: "[ND]",
    fundamento: "No se pudo determinar con los datos proporcionados",
    articulo: "Ley 20.720 art. 1",
    abstencion: true,
    motivo: "Combinación de datos no concluyente",
  };
}
