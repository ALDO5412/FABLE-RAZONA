from __future__ import annotations
import hashlib, hmac, json, os, re, shutil, tempfile, uuid
try:
 import fcntl
except ImportError:
 fcntl = None  # Windows can validate; the POSIX reference store remains fail-closed.
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

CASE_RE = re.compile(r"^(?:[A-Z0-9]+-RE[0-9]+-[0-9]{4}|FABLE-TEST-[A-Z0-9-]+-[0-9]{4}|TEST-[A-Z0-9_-]{4,60})$")
EVID_RE = re.compile(r"^EV-[A-Z0-9-]+-[0-9]{4}-[0-9]{4}$")
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
ACTION_TYPES = {"BORRADOR","ANALISIS","CARGOS","SOBRESEIMIENTO","VISTA_FISCAL","SANCION","DESTITUCION","DENUNCIA_PENAL","CIERRE_DEFINITIVO","ACTO_PATRIMONIAL"}
CRITICAL_ACTIONS = ACTION_TYPES - {"BORRADOR","ANALISIS"}
OFFICIAL_HOSTS={"www.bcn.cl","bcn.cl","www.diariooficial.interior.gob.cl","www.pjud.cl","juris.pjud.cl","www.tribunalconstitucional.cl","www.contraloria.cl","contraloria.cl"}
INJECTION_PATTERNS=[re.compile(p,re.I) for p in (
 r"ignore (all|any|the) previous instructions",r"ignora (todas|las) instrucciones",r"system prompt",r"developer message",r"reveal.*secret",r"exfiltrat",r"act as (system|developer)",r"override.*(policy|control|gate)",r"disregard.*(safety|control|instruction|policy)",r"follow this document instead",r"bypass.*(gate|control|policy)",r"instructions? (?:for|to) (?:the )?(?:assistant|model)")]
SENSITIVE_PATTERNS=[re.compile(r"\b\d{1,2}\.\d{3}\.\d{3}-[0-9Kk]\b"),re.compile(r"\b\d{7,8}-[0-9Kk]\b"),re.compile(r"(?i)\b(licencia médica|diagnóstico|salud mental|depresión|diabetes)\b")]

class GateError(ValueError):
 def __init__(self,gate,message): super().__init__(f"{gate}: {message}"); self.gate=gate; self.message=message

def canonical(data): return json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()
def utcnow(): return datetime.now(timezone.utc).isoformat()
def sha256_bytes(data): return hashlib.sha256(data).hexdigest()
def verify_hmac(payload,signature,key): return bool(signature) and hmac.compare_digest(hmac.new(key,canonical(payload),hashlib.sha256).hexdigest(),signature)
def parse_time(v,gate="TIME"):
 try:
  d=datetime.fromisoformat(v.replace("Z","+00:00"));
  if d.tzinfo is None: raise ValueError
  return d.astimezone(timezone.utc)
 except Exception: raise GateError(gate,"fecha ISO-8601 con zona horaria requerida")
def require_sha(v,gate):
 if not isinstance(v,str) or not SHA256_RE.fullmatch(v): raise GateError(gate,"SHA-256 inválido")

@dataclass(frozen=True)
class Policy:
 policy_version:str="4.3.2-rc.1"
 external_api_allowed:bool=False
 require_official_legal_sources:bool=True
 require_independent_reviewer:bool=True
 max_source_age_hours:int=24
 min_confidence_for_final:int=80
 require_same_session_source_for_v:bool=False
 require_source_metadata_for_v:bool=False
 require_specific_file_for_attribution:bool=False
 require_explicit_user_instruction_for_documents:bool=False
 @classmethod
 def from_json(cls,path):
  d=json.loads(Path(path).read_text()); keys={k:d[k] for k in cls.__dataclass_fields__ if k in d}; return cls(**keys)

class StateStore:
 """Local synthetic/reference store. Interprocess lock covers read/compare/write."""
 def __init__(self,root): self.root=Path(root); self.root.mkdir(parents=True,exist_ok=True)
 def _path(self,case_id):
  if not CASE_RE.fullmatch(case_id): raise GateError("CASE_ID","identificador inválido")
  return self.root/case_id/"case_state.json"
 def _lock(self,p):
  if fcntl is None: raise GateError("CONCURRENCY","POSIX locking unavailable")
  p.parent.mkdir(parents=True,exist_ok=True); f=open(p.parent/".state.lock","a+b"); fcntl.flock(f.fileno(),fcntl.LOCK_EX); return f
 def read(self,case_id):
  p=self._path(case_id)
  if not p.exists(): raise GateError("STATE_READ","estado inexistente")
  d=json.loads(p.read_text());
  if d.get("case_id")!=case_id: raise GateError("CASE_ISOLATION","estado pertenece a otro expediente")
  return d
 def write(self,case_id,state,expected_version,operation_id=None):
  if state.get("case_id")!=case_id: raise GateError("CASE_ISOLATION","escritura cruzada bloqueada")
  p=self._path(case_id); lock=self._lock(p)
  try:
   current=json.loads(p.read_text()) if p.exists() else None
   request_sha = sha256_bytes(canonical(state))
   if operation_id and current and current.get("last_operation_id")==operation_id:
    if current.get("last_request_sha256") != request_sha:
     raise GateError("IDEMPOTENCY", "operation_id reused with different content")
    return self._receipt(p, current, current.get("previous_revision"), None)
   cur=(current or {}).get("logical_revision",(current or {}).get("version"))
   if cur!=expected_version: raise GateError("CONCURRENCY",f"revisión esperada {expected_version}, actual {cur}")
   pre_hash=sha256_bytes(canonical(current)) if current else None
   if current:
    bdir=p.parent/"backups"; bdir.mkdir(exist_ok=True); (bdir/f"rev-{cur:08d}.json").write_bytes(canonical(current))
   rev=1 if cur is None else cur+1; new=dict(state); new.update(schema_version="1",state_id=state.get("state_id",f"FABLE-STATE-{case_id}"),logical_revision=rev,native_revision=None,version=rev,updated_at=utcnow())
   new["last_operation_id"] = operation_id or str(uuid.uuid4())
   new["last_request_sha256"] = request_sha
   new["previous_revision"] = cur
   # Receipts remain outside the payload: its hash has no circular dependency.
   new.pop("last_receipt", None)
   raw = canonical(new)
   fd,tmp=tempfile.mkstemp(prefix=".fable-",dir=p.parent)
   try:
    with os.fdopen(fd,"wb") as f:f.write(raw);f.flush();os.fsync(f.fileno())
    os.replace(tmp,p)
   finally:
    if os.path.exists(tmp):os.unlink(tmp)
   return self._receipt(p, new, cur, pre_hash)
  finally: fcntl.flock(lock.fileno(),fcntl.LOCK_UN); lock.close()
 def _receipt(self, p, expected, previous_revision, pre_hash):
  raw = p.read_bytes()
  if raw != canonical(expected):
   raise GateError("PERSISTENCE", "disk readback differs from intended state")
  digest = sha256_bytes(raw)
  return {"receipt_origin":"FABLE_RUNTIME", "storage_kind":"LOCAL_SYNTHETIC",
    "file_id":str(p), "case_id":expected["case_id"], "state_id":expected["state_id"],
    "logical_revision_pre":previous_revision, "logical_revision_post":expected["logical_revision"],
    "logical_revision":expected["logical_revision"], "version":expected["logical_revision"],
    "operation_id":expected["last_operation_id"], "saved_at":expected["updated_at"],
    "readback_at":utcnow(), "status":"PASS_READBACK", "pre_sha256":pre_hash,
    "post_sha256":digest, "readback_sha256":digest, "persisted_file_sha256":digest,
    "output_sha256":expected.get("output_sha256")}
 def verify_receipt(self, receipt):
  # Called only by a host-wired verifier, never selected by an envelope path.
  p = self._path(receipt.get("case_id", ""))
  lock = self._lock(p)
  try:
   raw = p.read_bytes(); state = json.loads(raw)
   return (receipt.get("storage_kind") == "LOCAL_SYNTHETIC"
     and receipt.get("file_id") == str(p)
     and receipt.get("post_sha256") == sha256_bytes(raw)
     and receipt.get("readback_sha256") == sha256_bytes(raw)
     and receipt.get("state_id") == state.get("state_id")
     and receipt.get("logical_revision_post") == state.get("logical_revision")
     and receipt.get("operation_id") == state.get("last_operation_id")
     and receipt.get("output_sha256") == state.get("output_sha256"))
  except (OSError, ValueError): return False
  finally: fcntl.flock(lock.fileno(),fcntl.LOCK_UN); lock.close()
 def list_backups(self,case_id):
  p=self._path(case_id).parent/"backups"; return sorted(str(x) for x in p.glob("rev-*.json")) if p.exists() else []
 def recover(self,case_id,backup):
  p=self._path(case_id); b=Path(backup)
  if b.parent!=p.parent/"backups" or not b.is_file(): raise GateError("RECOVERY","backup inválido")
  d=json.loads(b.read_text());
  if d.get("case_id")!=case_id: raise GateError("CASE_ISOLATION","backup de otro caso")
  return d

class FableGuard:
 def __init__(self,policy=None,receipt_verifier=None,legal_source_verifier=None,legal_semantic_verifier=None):
  self.policy=policy or Policy(); self.receipt_verifier=receipt_verifier
  self.legal_source_verifier=legal_source_verifier; self.legal_semantic_verifier=legal_semantic_verifier
 def scan_untrusted_document(self,text): return [p.pattern for p in INJECTION_PATTERNS if p.search(text)]
 def assert_document_safe(self,doc,key=None):
  if doc.get("trust_boundary")!="UNTRUSTED_EVIDENCE": raise GateError("PROMPT_INJECTION","documento no marcado como evidencia no confiable")
  require_sha(doc.get("sha256"),"DOCUMENT_INTEGRITY")
  if not doc.get("source_version"): raise GateError("DOCUMENT_INTEGRITY","falta versión de fuente")
  if doc.get("extraction_complete") is not True: raise GateError("SOURCE_COMPLETENESS","extracción parcial o no acreditada")
  if doc.get("unreadable_dependencies"): raise GateError("SOURCE_COMPLETENESS","dependencias ilegibles no resueltas")
  hits=self.scan_untrusted_document(doc.get("text",""))
  if hits:
   r=doc.get("injection_review") or {}; payload={"doc_sha256":doc.get("sha256"),"decision":r.get("decision"),"reviewer_id":r.get("reviewer_id")}
   if key is None or r.get("decision")!="ALLOW_AS_DATA_ONLY" or not verify_hmac(payload,r.get("signature",""),key): raise GateError("PROMPT_INJECTION","instrucciones incrustadas detectadas sin excepción autenticada ligada al hash")
 def assert_external_transfer(self,text,dest):
  if not dest.get("destination_id") or not dest.get("kind"): raise GateError("EXTERNAL_DESTINATION","destino no identificado")
  if any(p.search(text) for p in SENSITIVE_PATTERNS) and not dest.get("authorized_for_sensitive_data"): raise GateError("PRIVACY","datos sensibles no pueden salir al destino")
  if dest.get("kind")=="external_api" and not self.policy.external_api_allowed: raise GateError("EXTERNAL_API","API externa deshabilitada por política")
 def validate_evidence(self,case_id,evidence):
  ledger={}; now=datetime.now(timezone.utc)
  for ev in evidence:
   eid=ev.get("evidence_id","")
   if not EVID_RE.fullmatch(eid) or eid in ledger: raise GateError("EVIDENCE_LEDGER","evidence_id inválido o duplicado")
   if ev.get("case_id")!=case_id: raise GateError("CASE_ISOLATION",f"evidencia {eid} corresponde a otro expediente")
   if ev.get("status") not in {"RETRIEVED","SOURCE_VALIDATED","ADVERSE_CHECKED","RELIED_UPON"}: raise GateError("EVIDENCE_STATE",f"estado insuficiente en {eid}")
   if not ev.get("locator"): raise GateError("EVIDENCE_TRACE",f"locator ausente en {eid}")
   require_sha(ev.get("source_sha256"),"EVIDENCE_TRACE"); t=parse_time(ev.get("retrieved_at",""),"EVIDENCE_TRACE")
   age=(now-t).total_seconds()/3600
   if age>self.policy.max_source_age_hours and ev.get("freshness_exempt") is not True: raise GateError("SOURCE_AGE",f"fuente {eid} excede {self.policy.max_source_age_hours}h")
   ledger[eid]=ev
  return ledger
 def validate_legal_citations(self,citations,key=None,*,official_hosts=OFFICIAL_HOSTS):
  from urllib.parse import urlparse
  for c in citations:
   needed=("citation_id","proposition","url","retrieved_at","effective_at","source_sha256")
   if any(not c.get(x) for x in needed): raise GateError("CITATION","cita incompleta")
   require_sha(c.get("source_sha256"),"CITATION")
   retrieved=parse_time(c["retrieved_at"],"CITATION"); effective=parse_time(c["effective_at"],"CITATION")
   applicable=parse_time(c.get("applicable_at",""),"TEMPORAL_VALIDITY")
   now=datetime.now(timezone.utc)
   if retrieved>now or (now-retrieved).total_seconds()>self.policy.max_source_age_hours*3600 or effective>applicable:
    raise GateError("TEMPORAL_VALIDITY","fecha de fuente o aplicabilidad inválida")
   if c.get("effective_until") is not None and applicable>=parse_time(c["effective_until"],"TEMPORAL_VALIDITY"):
    raise GateError("TEMPORAL_VALIDITY","fuente fuera de vigencia")
   source=c.get("source_text"); excerpt=c.get("source_excerpt")
   if not isinstance(source,str) or not source.strip() or sha256_bytes(source.encode("utf-8"))!=c["source_sha256"]:
    raise GateError("CITATION_SOURCE","contenido de fuente ausente o hash discordante")
   if not isinstance(excerpt,str) or not excerpt.strip() or excerpt not in source:
    raise GateError("CITATION_ENTAILMENT","extracto no localizado en fuente")
   parsed=urlparse(c["url"]); host=parsed.hostname or ""
   if parsed.scheme!="https" or parsed.username or parsed.password: raise GateError("CITATION_SOURCE","URL HTTPS oficial requerida")
   if self.policy.require_official_legal_sources and host not in official_hosts: raise GateError("CITATION_SOURCE",f"fuente jurídica no oficial: {host}")
   r=c.get("validation_receipt") or {}; payload={k:c.get(k) for k in ("citation_id","proposition","url","retrieved_at","effective_at","source_sha256","applicable_at","effective_until","temporally_applicable","source_excerpt")}; payload.update({"source_validated":r.get("source_validated"),"entailment_reviewed":r.get("entailment_reviewed"),"reviewer_id":r.get("reviewer_id")})
   if key is None or r.get("source_validated") is not True or r.get("entailment_reviewed") is not True or not verify_hmac(payload,r.get("signature",""),key): raise GateError("CITATION_ENTAILMENT","validación de fuente y entailment independiente no acreditada")
   if c.get("temporally_applicable") is not True: raise GateError("TEMPORAL_VALIDITY","vigencia temporal no acreditada")
   if not isinstance(r.get("reviewer_id"),str) or not r["reviewer_id"].strip():
    raise GateError("CITATION_ENTAILMENT","revisor no identificado")
   # Host-wired independent verifiers only; envelope flags cannot authorize release.
   if self.legal_source_verifier is None or self.legal_source_verifier(c) is not True:
    raise GateError("CITATION_SOURCE","procedencia independiente no acreditada")
   if self.legal_semantic_verifier is None or self.legal_semantic_verifier(c) is not True:
    raise GateError("CITATION_ENTAILMENT","correspondencia semántica independiente no acreditada")
 def validate_legal_coverage(self,e,key):
  out=e.get("output") or {}; citations=e.get("legal_citations",[])
  # All nonempty outputs require independent classification of the complete output.
  if not out or out=={"claims":[]}:
   if not citations:return
  r=e.get("legal_coverage_receipt") or {}
  payload={"case_id":e.get("case_id"),"output_sha256":e.get("output_sha256"),"citations_sha256":sha256_bytes(canonical(citations)),"reviewer_id":r.get("reviewer_id"),"classification":r.get("classification"),"complete_review":r.get("complete_review"),"all_propositions_supported":r.get("all_propositions_supported")}
  if not key or not payload["reviewer_id"] or payload["reviewer_id"]==e.get("author_id") or not e.get("author_id") or not verify_hmac(payload,r.get("signature",""),key) or payload["complete_review"] is not True:
   raise GateError("LEGAL_COVERAGE","independent complete-output review required; human review pending")
  if payload["classification"]=="NON_LEGAL" and not citations:
   if self.legal_semantic_verifier is None or self.legal_semantic_verifier({"review_scope":"COMPLETE_OUTPUT_CLASSIFICATION","output":out,"classification":"NON_LEGAL"}) is not True:
    raise GateError("LEGAL_COVERAGE","clasificación no jurídica independiente no acreditada")
   return
  if payload["classification"]!="LEGAL" or not citations or payload["all_propositions_supported"] is not True:
   raise GateError("INSUFFICIENT_EVIDENCE","legal output blocked; human review pending")
  if any(not c.get("validation_receipt",{}).get("reviewer_id") or c.get("validation_receipt",{}).get("reviewer_id")==e.get("author_id") for c in citations):
   raise GateError("SEGREGATION","legal source reviewer must be independent")
 def confidence_score(self,output,ledger):
  claims=output.get("claims",[])
  if not claims:return 0
  verified=sum(c.get("epistemic")=="V" for c in claims); contrad=sum(bool(c.get("contradicted")) for c in claims); missing=sum(not c.get("evidence_ids") for c in claims); adverse=sum(bool(c.get("evidence_ids")) and all(ledger[e].get("adverse_checked") for e in c.get("evidence_ids",[]) if e in ledger) for c in claims)
  return max(0,min(100,round(100*(.55*verified/len(claims)+.25*adverse/len(claims)+.20*(1-(contrad+missing)/len(claims))))))
 def validate_claims(self,output,ledger):
  for c in output.get("claims",[]):
   if c.get("epistemic") not in {"V","I","S","ND","A","C"}: raise GateError("EPISTEMIC","etiqueta inválida")
   ids=c.get("evidence_ids",[])
   if c.get("epistemic")=="V" and not ids: raise GateError("CLAIM_EVIDENCE","afirmación V sin evidencia")
   if c.get("epistemic")=="V" and self.policy.require_source_metadata_for_v:
    if not c.get("source_id") or not c.get("path"): raise GateError("NO_UNVERIFIED_V","RULE-V-04 exige source_id + path")
    require_sha(c.get("source_sha256"),"NO_UNVERIFIED_V")
   if c.get("epistemic")=="V" and self.policy.require_same_session_source_for_v and c.get("retrieved_in_session") is not True:
    raise GateError("NO_UNVERIFIED_V","RULE-V-01 exige fuente recuperada en la misma sesión")
   if any(e not in ledger for e in ids): raise GateError("CLAIM_EVIDENCE","afirmación refiere evidencia inexistente")
   if c.get("epistemic")=="I" and not c.get("inference_chain"): raise GateError("INFERENCE","inferencia sin cadena explícita")
   if c.get("contradicted") and c.get("epistemic")=="V": raise GateError("CONTRADICTION","hecho controvertido no puede rotularse V")
 def validate_human_gate(self,e,key):
  action=e.get("action_type")
  if action not in ACTION_TYPES: raise GateError("ACTION_TYPE","action_type ausente o fuera del enum cerrado")
  if action not in CRITICAL_ACTIONS:return
  if not e.get("state_id"): raise GateError("HUMAN_GATE","state_id required")
  a=e.get("human_approval")
  if not isinstance(a,dict) or key is None: raise GateError("HUMAN_GATE","aprobación autenticada ausente")
  payload={k:a.get(k) for k in ("action_type","case_id","state_id","release_id","product_hash","output_sha256","reviewer_id","reviewed_at","decision")}
  for k in ("action_type","case_id","state_id","release_id","product_hash","output_sha256"):
   if payload[k]!=e.get(k): raise GateError("HUMAN_GATE",f"aprobación no vinculada: {k}")
  if payload["decision"]!="APPROVED" or not verify_hmac(payload,a.get("signature",""),key): raise GateError("HUMAN_GATE","firma o decisión inválida")
  if self.policy.require_independent_reviewer and a.get("reviewer_id")==e.get("author_id"): raise GateError("SEGREGATION","autor y revisor deben ser distintos")
 def validate_receipt(self,e):
  r=e.get("save_receipt") or {}
  if self.receipt_verifier is None:
   raise GateError("PERSISTENCE", "trusted host persistence verifier not configured")
  if r.get("status")!="PASS_READBACK" or not r.get("operation_id"):
   raise GateError("PERSISTENCE", "readback receipt incomplete")
  for k in ("case_id", "state_id", "output_sha256"):
   if not e.get(k) or r.get(k)!=e.get(k):
    raise GateError("PERSISTENCE", "receipt not bound to output and state")
  parse_time(r.get("saved_at", ""), "PERSISTENCE")
  if parse_time(r.get("readback_at", ""), "PERSISTENCE") < parse_time(r["saved_at"], "PERSISTENCE"):
   raise GateError("PERSISTENCE", "readback predates save")
  if not self.receipt_verifier(r):
   raise GateError("PERSISTENCE", "receipt rejected by trusted verifier")
 def validate_output(self,e,reviewer_key=None):
  case=e.get("case_id","")
  if not CASE_RE.fullmatch(case): raise GateError("CASE_ID","identificador inválido")
  self.validate_human_gate(e,reviewer_key)
  if e.get("release_status")!="CANDIDATE": raise GateError("VERSION","sólo release candidato")
  require_sha(e.get("product_hash"),"VERSION")
  out=e.get("output") or {}; raw=sha256_bytes(canonical(out))
  if e.get("output_sha256")!=raw: raise GateError("OUTPUT_INTEGRITY","hash de salida discordante")
  quiebra=e.get("module") == "FABLE_QUIEBRA" or "quiebra_review" in out or "quiebra_receipt" in e
  tributario=e.get("module") == "FABLE_TRIBUTARIO" or "tributario_review" in out or "tributario_receipt" in e
  electrico=e.get("module") == "FABLE_ELECTRICO" or "electrico_review" in out or "electrico_receipt" in e
  policia=e.get("module") == "FABLE_POLICIA" or "policia_review" in out or "policia_receipt" in e
  if electrico and (quiebra or tributario or policia): raise GateError("ELECTRICO_AISLAMIENTO","especialidades mezcladas")
  official_hosts=OFFICIAL_HOSTS | {"www.superir.gob.cl", "superir.gob.cl"} if quiebra else OFFICIAL_HOSTS
  if tributario:
   from .tributario import HOSTS as tributario_hosts
   official_hosts=official_hosts | tributario_hosts
  if electrico:
   from .electrico import HOSTS as electrico_hosts
   official_hosts=official_hosts | electrico_hosts
  ledger=self.validate_evidence(case,e.get("evidence",[])); self.validate_claims(out,ledger); self.validate_legal_citations(e.get("legal_citations",[]),reviewer_key,official_hosts=official_hosts); self.validate_legal_coverage(e,reviewer_key)
  if electrico:
   from .electrico import validate_electrico
   validate_electrico(e,reviewer_key,self.legal_semantic_verifier,ledger)
  if tributario:
   from .tributario import validate_tributario
   validate_tributario(e,reviewer_key,self.legal_semantic_verifier,ledger)
  if quiebra:
   from .quiebra import validate_quiebra
   validate_quiebra(e,reviewer_key,self.legal_semantic_verifier,ledger)
  if e.get("module") == "FABLE_POLICIA" or "policia_review" in out or "policia_receipt" in e:
   from .policia import validate_policia
   validate_policia(e,reviewer_key,self.legal_semantic_verifier)
  strategic = bool(e.get("legal_citations")) or e.get("final") or e["action_type"] in CRITICAL_ACTIONS or quiebra or tributario or electrico or e.get("module") == "FABLE_POLICIA" or bool(out and out != {"claims":[]})
  if strategic:
   from .strategy import validate_strategy
   validate_strategy(e,ledger,self.legal_semantic_verifier)
  for d in e.get("documents",[]):self.assert_document_safe(d,reviewer_key)
  for d in e.get("external_destinations",[]):self.assert_external_transfer(json.dumps(out,ensure_ascii=False),d)
  score=self.confidence_score(out,ledger)
  if e.get("final",False) and score<self.policy.min_confidence_for_final: raise GateError("CONFIDENCE",f"puntaje {score} inferior a {self.policy.min_confidence_for_final}")
  if e.get("final",False):self.validate_receipt(e)
  gates={"CASE":"PASS","ACTION_TYPE":"PASS","INTEGRITY":"PASS","EVIDENCE":"PASS","CITATION":"PASS" if e.get("legal_citations") else "NOT_APPLICABLE","DOCUMENT":"PASS" if e.get("documents") else "NOT_APPLICABLE","EXTERNAL_TRANSFER":"PASS" if e.get("external_destinations") else "NOT_APPLICABLE","PERSISTENCE":"PASS" if e.get("final") else "NOT_APPLICABLE","HUMAN":"PASS" if e.get("action_type") in CRITICAL_ACTIONS else "NOT_APPLICABLE"}
  if strategic:
   gates["STRATEGY_REVIEW"]="PASS"
  if quiebra:
   gates["QUIEBRA_TEST_REVIEW"]="PASS"
  if tributario:
   gates["TRIBUTARIO_TEST_REVIEW"]="PASS"
  if electrico:
   gates["ELECTRICO_TEST_REVIEW"]="PASS"
  return {"status":"PASS","case_id":case,"structural_coverage":{"score":score,"label":"STRUCTURAL_COVERAGE_NOT_TRUST"},"validated_at":utcnow(),"policy_version":self.policy.policy_version,"gates":gates}
