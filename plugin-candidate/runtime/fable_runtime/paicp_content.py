"""Independent D06 content checks. Only for closed, bounded TEST packets.
The independently acquired reference is a separate trusted supervisor input;
it must never be constructed from the packet submitted by FABLE.
"""
from collections import defaultdict, deque
from datetime import datetime
import json
import re

from .core import canonical, sha256_bytes
from .data import calculate

MAX_BYTES=524288
MAX_ROWS=10000
CASE=re.compile(r"TEST-[A-Z0-9_-]{4,60}")
HASH=re.compile(r"[0-9a-f]{64}")
REVIEWED={"NATIVE_TEXT_VERIFIED","OCR_VERIFIED","OCR_CORRECTED_VERIFIED","NON_TEXT_VISUALLY_REVIEWED"}

class Invalid(ValueError):
    pass

def require(condition, code):
    if not condition:
        raise Invalid(code)

def hashed(value):
    return isinstance(value,str) and HASH.fullmatch(value) is not None

def indexed(rows,key):
    require(isinstance(rows,list) and len(rows)<=MAX_ROWS,"INVALID_UNIVERSE")
    out={}
    for row in rows:
        require(isinstance(row,dict) and key in row and type(row[key]) in (int,str),"INVALID_ROW")
        k=row[key]
        require(k not in out,"DUPLICATE_ID")
        out[k]=row
    return out

def refs(row,key,universe,min_items=0):
    a=row.get(key)
    require(isinstance(a,list) and min_items<=len(a)<=128 and all(isinstance(x,str) for x in a)
            and len(set(a))==len(a) and all(x in universe for x in a), "UNTRACEABLE_REFERENCE")
    return a

def time(x):
    require(isinstance(x,str) and x.endswith("Z"),"INVALID_DATE")
    return datetime.fromisoformat(x)

def verify_content(request, authority):
    """Reject inconsistent material; this stage never certifies operational readiness."""
    def reply(state, reason, counts=None):
        return {"protocol":"D06-PAICP-CONTENT-TEST/1","status":state,"reason":reason,"counts":counts or {},
                "full_legal_accreditation":False,"ready_for_cases":False}
    try:
        require(isinstance(request,dict) and set(request)=={"caseId","manifestSha256","packet"},"REQUEST_INVALID")
        case=request["caseId"]; manifest=request["manifestSha256"]; packet=request["packet"]
        require(isinstance(case,str) and CASE.fullmatch(case) and hashed(manifest),"TEST_SCOPE_REQUIRED")
        require(len(canonical(packet))<=MAX_BYTES,"RESOURCE_LIMIT")
        require(isinstance(authority,dict) and authority.get("caseId")==case and authority.get("manifestSha256")==manifest,
                "INDEPENDENT_AUTHORITY_REQUIRED")
        require(packet["caseId"]==case and packet["manifestDigest"]==manifest,"PACKET_SCOPE_MISMATCH")
        inventory=packet["inventory"]
        require(inventory["sourceSha256"]==manifest,"INVENTORY_REVISION_MISMATCH")
        expected=indexed(authority["documents"],"documentId")
        declared=indexed(inventory["documents"],"documentId")
        reviewed=indexed(packet["documentReviews"],"documentId")
        require(bool(expected) and expected.keys()==declared.keys()==reviewed.keys() and
                inventory["expectedDocumentCount"]==len(expected),"DOCUMENTS_MISSING_OR_EXTRA")
        pages={}
        for did,original in expected.items():
            review=reviewed[did];doc=declared[did];want=original["sha256"]
            require(hashed(want) and want==doc["sha256"]==review["sha256"]==review["original"]["sha256"],
                    "ORIGINAL_MISMATCH")
            require(original["sourceVersion"]==review["sourceVersion"]==inventory["sourceVersion"],
                    "DOCUMENT_VERSION_MISMATCH")
            e=indexed(original["pages"],"ordinal"); d=indexed(doc["pages"],"ordinal"); r=indexed(review["pages"],"ordinal")
            require(e and e.keys()==d.keys()==r.keys()==set(range(1,len(e)+1)),"MISSING_OR_EXTRA_PAGE")
            require(len(pages)+len(e)<=MAX_ROWS,"RESOURCE_LIMIT")
            for i,row in e.items():
                require(type(i) is int and hashed(row["sha256"]) and row["sha256"]==d[i]["sha256"]==r[i]["sha256"] and
                        row["printedFolio"]==d[i]["printedFolio"]==r[i]["printedFolio"],"PAGE_HASH_OR_FOLIO_MISMATCH")
                require(r[i]["reviewStatus"]=="EXAMINED" and r[i]["textStatus"] in REVIEWED and
                        r[i]["textStatus"]==row["textStatus"] and bool(r[i]["textReviewRef"]),"PAGE_REVIEW_INCOMPLETE")
                pages[(did,i)]=row
        require(inventory["expectedPageCount"]==len(pages),"PAGE_DENOMINATOR_MISMATCH")
        duplicates=packet["duplicateReview"]
        require(isinstance(duplicates,dict) and duplicates.get("inventorySourceSha256")==manifest and
                duplicates==authority["duplicateReview"],"DUPLICATE_REVIEW_NOT_CONFIRMED")
        ep=packet["evidencePacket"]; chron=packet["chronology"]
        require(ep["caseId"]==chron["caseId"]==case,"CROSS_CASE_CONTENT")
        groups={k:indexed(ep[k],"id") for k in ("evidence","claims","citations","calculations","contradictions","exculpatory","reviews")}
        ev=groups["evidence"];claims=groups["claims"]
        timelines={k:indexed(chron[k],"id") for k in ("actors","obligations","events","causalHypotheses")}
        for rows in [*groups.values(),*timelines.values()]:
            require(all(row.get("caseId")==case for row in rows.values()),"CROSS_CASE_CONTENT")
        auth_ev=indexed(authority["evidence"],"id")
        require(ev.keys()==auth_ev.keys(),"EVIDENCE_UNIVERSE_MISMATCH")
        for k,row in ev.items():
            source=auth_ev[k]
            projection=("documentId","pageOrdinal","sourceSha256","pageSha256","locator")
            require(all(row.get(field)==source[field] for field in projection),"LOCATOR_MISMATCH")
            p=pages.get((row["documentId"],row["pageOrdinal"]))
            require(p and p["sha256"]==row["pageSha256"] and
                    expected[row["documentId"]]["sha256"]==row["sourceSha256"],"EVIDENCE_PAGE_MISMATCH")
        require(bool(claims),"CLAIMS_MISSING")
        independent_claims=indexed(authority["claims"],"id")
        require(claims.keys()==independent_claims.keys(),"CLAIM_UNIVERSE_MISMATCH")
        dependents=defaultdict(list); degree={}
        for k,c in claims.items():
            expected_claim=independent_claims[k]
            for field in ("kind","proposition","material","legal","quantitative","evidenceIds","basisClaimIds","citationIds","calculationIds"):
                require(c.get(field)==expected_claim[field],"CLAIM_CONTENT_NOT_CONFIRMED")
            require(c["kind"] in {"FACT","INFERENCE","ASSUMPTION","CONCLUSION"} and
                    not (c["material"] and c["kind"]=="ASSUMPTION"),"CLAIM_TYPE_OR_ASSUMPTION")
            refs(c,"evidenceIds",ev,int(c["material"]))
            refs(c,"citationIds",groups["citations"],int(c["material"] and c["legal"]))
            refs(c,"calculationIds",groups["calculations"],int(c["material"] and c["quantitative"]))
            basis=refs(c,"basisClaimIds",claims,int(c["material"] and c["kind"] in ("INFERENCE","CONCLUSION")))
            degree[k]=len(basis)
            for parent in basis:
                dependents[parent].append(k)
        roots=deque(k for k,d in degree.items() if d==0); visited=0
        while roots:
            visited+=1
            for child in dependents[roots.popleft()]:
                degree[child]-=1
                if not degree[child]:
                    roots.append(child)
        require(visited==len(claims),"CYCLIC_REASONING")
        for category in ("contradictions","exculpatory","reviews"):
            external=indexed(authority[category],"id")
            require(external==groups[category],"ADVERSE_OR_REVIEW_MISSING_OR_CHANGED")
            for row in external.values():
                refs(row,"evidenceIds",ev,1)
                if category!="reviews":
                    refs(row,"claimIds",claims,1)
                    require(not row["material"] or row["state"]=="addressed","ADVERSE_FINDING_OPEN")
                else:
                    require(row["claimId"] in claims,"UNTRACEABLE_ADVERSARIAL_REVIEW")
        for name in timelines:
            require(indexed(authority[name],"id")==timelines[name],"TIMELINE_MISSING_OR_CHANGED")
            for row in timelines[name].values():
                refs(row,"evidenceIds",ev,1)
                if name=="events":
                    require(time(row["startUTC"])<=time(row["endUTC"]),"TIME_ORDER_INVALID")
        citations=indexed(authority["citations"],"id")
        require(citations==groups["citations"],"CITATION_NOT_CONFIRMED")
        for row in citations.values():
            at=time(row["applicableAt"])
            require(time(row["effectiveAt"])<=at and (row["effectiveUntil"] is None or at<time(row["effectiveUntil"])),
                    "CITATION_NOT_IN_FORCE")
        calculations=indexed(authority["calculations"],"id")
        require(calculations.keys()==groups["calculations"].keys(),"DATA_UNIVERSE_MISMATCH")
        for k,row in calculations.items():
            report=groups["calculations"][k]
            require(report["protocol"]=="FABLE-DATA/1","DATA_PROTOCOL_INVALID")
            refs(report,"evidenceIds",ev,1)
            inputs=row["request"]
            require(report["evidenceIds"]==row["evidenceIds"] and
                    sha256_bytes(canonical(inputs))==report["requestSha256"],"DATA_INPUT_NOT_CONFIRMED")
            result=calculate(inputs["operation"],inputs["values"])
            require(sha256_bytes(canonical(result))==report["resultSha256"],"DATA_REPRODUCTION_MISMATCH")
        return reply("CONTENT_CHECKED_TEST_ONLY","INDEPENDENT_REFERENCE_COMPARED",
            {"documents":len(expected),"pages":len(pages),"claims":len(claims),"data_recomputed":len(calculations)})
    except Invalid as error:
        return reply("REJECTED",str(error))
    except (ValueError,TypeError,KeyError,AttributeError,OverflowError,RecursionError):
        return reply("REJECTED","CONTENT_INVALID")
