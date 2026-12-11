import {reconstructDeclaredTimeline} from './paicp-chronology.mjs';
import {assessDocumentCoverage} from './paicp-coverage.mjs';
import {auditPaicpEvidence} from './paicp-evidence.mjs';
/** PAICP protocol, structural stage only. Never accepts a caller's assertion of verification. */
export const STATES = Object.freeze([
  'INGESTION_PENDING', 'ANALYSIS_IN_PROGRESS', 'EVIDENCE_INCOMPLETE',
  'CONTRADICTIONS_PENDING', 'VALIDATION_PENDING', 'VALIDATION_FAILED',
  'READY_FOR_CONCLUSION', 'ANALYSIS_CLOSED',
]);
export const ACCREDITATION = Object.freeze({
  PAICP_IMPLEMENTED: false,
  PAICP_VALIDATED: false,
  PERSISTENT_MEMORY_VERIFIED: false,
  DOCUMENT_COVERAGE_VERIFIED: false,
  READY_FOR_INTEGRAL_ANALYSIS: false,
});
const digest = /^[a-f0-9]{64}$/;
const testId = /^TEST-[A-Z0-9_-]{4,60}$/;
const disposition = (state, code, details={}) => ({
  state, code, details, definitive:false, accreditation: ACCREDITATION,
});

export function resumeStage({caseId, manifestDigest, coverage, analysis, continuity}={}) {
  if (typeof caseId !== 'string' || !testId.test(caseId))
    return disposition('INGESTION_PENDING', 'AUTHORIZED_SYNTHETIC_SCOPE_REQUIRED');
  if (typeof manifestDigest !== 'string' || !digest.test(manifestDigest) ||
      coverage?.inventoryComplete !== true)
    return disposition('INGESTION_PENDING', 'INVENTORY_UNVERIFIED');
  if (coverage.complete !== true)
    return disposition('EVIDENCE_INCOMPLETE', 'COVERAGE_OR_DOCUMENT_FINDINGS_OPEN');
  if (continuity?.complete !== true)
    return disposition('ANALYSIS_IN_PROGRESS', 'CHECKPOINTS_INCOMPLETE');
  if (!Array.isArray(analysis?.gaps))
    return disposition('EVIDENCE_INCOMPLETE', 'EVIDENCE_AUDIT_MISSING');
  if (analysis.gaps.some(g=>g.code==='MATERIAL_ADVERSE_OPEN'||g.code==='ADVERSE_RECORD_REQUIRED'))
    return disposition('CONTRADICTIONS_PENDING', 'ADVERSE_EVIDENCE_PENDING');
  if (analysis.gaps.length > 0)
    return disposition('EVIDENCE_INCOMPLETE', 'EVIDENCE_REVIEW_REQUIRED',
      {observedStructuralGaps:analysis.gaps.length});
  return disposition('VALIDATION_PENDING', 'INDEPENDENT_PAICP_VERIFIER_NOT_INTEGRATED');
}

/** A qualified insufficiency notice is not a definitive adverse or favorable determination. */
export function insufficiencyNotice(result) {
  if (!result || !['INGESTION_PENDING','ANALYSIS_IN_PROGRESS','EVIDENCE_INCOMPLETE','CONTRADICTIONS_PENDING','VALIDATION_PENDING','VALIDATION_FAILED'].includes(result.state))
    throw new TypeError('INVALID_PAICP_STATE');
  return Object.freeze({
    kind:'INSUFFICIENCY_NOTICE', definitive:false, state:result.state,
    reason:result.code, note:'No se acreditan requisitos para una conclusión definitiva.',
  });
}

// Called only by the host. The checkpoint binding refers to the reviewed inventory
// digest as pinned by that host. A matching value is necessary, never sufficient.
export function assessPaicp(packet, verifiedCheckpoint) {
 if (!packet || typeof packet !== 'object' || !verifiedCheckpoint ||
     verifiedCheckpoint.case_id!==packet.caseId ||
     verifiedCheckpoint.manifest_sha256!==packet.manifestDigest ||
     packet.evidencePacket?.caseId!==packet.caseId)
   return disposition('INGESTION_PENDING','PAICP_SCOPE_BINDING_REQUIRED');
 try {
  const coverage=assessDocumentCoverage({inventory:packet.inventory,reviews:packet.documentReviews,
    duplicateReview:packet.duplicateReview});
  if (packet.inventory?.sourceSha256!==packet.manifestDigest)
    return disposition('INGESTION_PENDING','INVENTORY_BINDING_MISMATCH');
  const analysis=auditPaicpEvidence(packet.evidencePacket,packet.inventory);
  const chronology=reconstructDeclaredTimeline(packet.chronology,packet.evidencePacket);
  analysis.gaps.push(...chronology.gaps);
  const continuity={complete:verifiedCheckpoint.status==='BLOCKS_COMPLETE'};
  const result=resumeStage({caseId:packet.caseId,manifestDigest:packet.manifestDigest,coverage,analysis,continuity});
  return {...result, counts:{coverage:coverage.counts, evidence:analysis.counts},
    timeline:chronology.timeline, gaps:[...coverage.gaps,...analysis.gaps], trust:'STRUCTURAL_ONLY'};
 } catch {
  return disposition('EVIDENCE_INCOMPLETE','INVALID_REVIEW_PACKET');
 }
}
