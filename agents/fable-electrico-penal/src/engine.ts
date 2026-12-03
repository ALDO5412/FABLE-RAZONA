export type Classification = "V" | "I" | "S" | "ND";
export type ElementStatus = "supported" | "contradicted" | "unknown";
export interface Evidence { id: string; caseId: string; description: string; classification: Classification; sourceUrl?: string; sha256?: string; }
export interface LegalElement { name: string; status: ElementStatus; supportingEvidenceIds: string[]; opposingEvidenceIds: string[]; }
export interface Norm { id: string; officialUrl: string; checkedAt?: string; validOnDate?: string; }
export interface Hypothesis { id: string; allegedOffense: string; elements: LegalElement[]; norm: Norm; }
export interface CaseInput { caseId: string; facts: string[]; evidence: Evidence[]; hypotheses: Hypothesis[]; }
export interface Finding { hypothesisId: string; outcome: "insufficient" | "requires_legal_review"; gaps: string[]; warnings: string[]; }
export interface Report { caseId: string; status: "PRELIMINARY_ONLY"; findings: Finding[]; }
const safeId = /^[A-Za-z0-9_-]{1,80}$/;
export function analyzeCase(input: CaseInput): Report {
  if (!safeId.test(input.caseId)) throw new Error("INVALID_CASE_ID");
  if (!Array.isArray(input.evidence) || !Array.isArray(input.hypotheses) || !Array.isArray(input.facts)) throw new Error("INVALID_INPUT");
  const evidence = new Map<string, Evidence>();
  for (const item of input.evidence) {
    if (!safeId.test(item.id) || item.caseId !== input.caseId || evidence.has(item.id)) throw new Error("EVIDENCE_SCOPE_OR_ID_ERROR");
    if (!["V","I","S","ND"].includes(item.classification)) throw new Error("INVALID_CLASSIFICATION");
    evidence.set(item.id, item);
  }
  return { caseId: input.caseId, status: "PRELIMINARY_ONLY", findings: input.hypotheses.map(h => {
    if (!safeId.test(h.id) || !h.norm?.officialUrl?.startsWith("https://")) throw new Error("INVALID_HYPOTHESIS");
    const gaps: string[] = [], warnings: string[] = [];
    if (!h.norm.checkedAt || !h.norm.validOnDate) gaps.push("Normative validity unverified");
    if (!h.elements.length) gaps.push("Legal elements not defined");
    for (const el of h.elements) {
      const ids = [...el.supportingEvidenceIds, ...el.opposingEvidenceIds];
      if (ids.some(id => !evidence.has(id))) throw new Error("UNKNOWN_EVIDENCE_REFERENCE");
      if (el.status !== "supported" || !el.supportingEvidenceIds.length) gaps.push(el.name);
      if (el.supportingEvidenceIds.some(id => evidence.get(id)?.classification !== "V")) gaps.push(el.name + ": unverified supporting evidence");
      if (el.opposingEvidenceIds.length) warnings.push(el.name + ": opposing evidence present");
    }
    return { hypothesisId: h.id, outcome: gaps.length ? "insufficient" : "requires_legal_review", gaps: [...new Set(gaps)], warnings };
  }) };
}
// This engine does not infer guilt, authenticate evidence, fetch legislation, or store data.
