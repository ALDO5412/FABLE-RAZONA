from copy import deepcopy
from unittest import TestCase
from fable_runtime.core import canonical, sha256_bytes
from fable_runtime.data import calculate
from fable_runtime.paicp_content import verify_content

CASE="TEST-CASE-D06-CONTENT"
H=lambda x:x*64

def sample():
    row=lambda id,**kw:dict(caseId=CASE,id=id,**kw)
    calculation={"operation":"sum","values":["120.50","79.50"]}
    # The independent fixture defines the original pages and decisions separately.
    original={"documentId":"ORIGINAL","sourceVersion":"v1","sha256":H("b"),"pages":[
        {"ordinal":1,"sha256":H("c"),"printedFolio":"41","textStatus":"NATIVE_TEXT_VERIFIED"},
        {"ordinal":2,"sha256":H("d"),"printedFolio":"42","textStatus":"OCR_CORRECTED_VERIFIED"}]}
    evidence=[row("F1",documentId="ORIGINAL",pageOrdinal=1,sourceSha256=H("b"),pageSha256=H("c"),locator="foja 41"),
              row("F2",documentId="ORIGINAL",pageOrdinal=2,sourceSha256=H("b"),pageSha256=H("d"),locator="foja 42")]
    claim=row("C1",kind="FACT",proposition="La suma sintética cotejada es de doscientos.",material=True,
        legal=True,quantitative=True,evidenceIds=["F1","F2"],basisClaimIds=[],citationIds=["N1"],calculationIds=["M1"])
    adverse=row("X1",material=True,state="addressed",evidenceIds=["F2"],claimIds=["C1"],disposition="No es constancia de pago.")
    cite=row("N1",applicableAt="2024-02-29T00:00:00Z",effectiveAt="2024-01-01T00:00:00Z",effectiveUntil=None)
    event=row("EV1",startUTC="2024-02-29T00:00:00Z",endUTC="2024-02-29T00:00:00Z",evidenceIds=["F1"])
    dupe=dict(inventorySourceSha256=H("a"),exactGroups=[],partialCandidates=[])
    authority=dict(duplicateReview=dupe,caseId=CASE,manifestSha256=H("a"),documents=[original],evidence=evidence,claims=[claim],
        citations=[cite],exculpatory=[adverse],contradictions=[],reviews=[],actors=[],obligations=[],
        events=[event],causalHypotheses=[],calculations=[{"id":"M1","request":calculation,"evidenceIds":["F1","F2"]}])
    o=deepcopy(original)
    review={"documentId":"ORIGINAL","sourceVersion":"v1","sha256":H("b"),"original":{"sha256":H("b")},
            "pages":[dict(p,reviewStatus="EXAMINED",textReviewRef="REF-TEXT") for p in o["pages"]]}
    data=row("M1",protocol="FABLE-DATA/1",evidenceIds=["F1","F2"],requestSha256=sha256_bytes(canonical(calculation)),
        resultSha256=sha256_bytes(canonical(calculate("sum",calculation["values"]))))
    packet=dict(duplicateReview=deepcopy(dupe),caseId=CASE,manifestDigest=H("a"),inventory=dict(sourceSha256=H("a"),sourceVersion="v1",
        expectedDocumentCount=1,expectedPageCount=2,documents=[o]),documentReviews=[review],
        evidencePacket=deepcopy(dict(caseId=CASE,evidence=evidence,claims=[claim],citations=[cite],
          exculpatory=[adverse],contradictions=[],reviews=[],calculations=[data])),
        chronology=deepcopy(dict(caseId=CASE,actors=[],obligations=[],events=[event],causalHypotheses=[])))
    return dict(caseId=CASE,manifestSha256=H("a"),packet=packet),authority

class ContentTests(TestCase):
    def test_counts_independent_originals_and_recomputes_data(self):
        request,authority=sample()
        answer=verify_content(request,authority)
        self.assertEqual(answer["status"],"CONTENT_CHECKED_TEST_ONLY",answer)
        self.assertEqual(answer["counts"],{"documents":1,"pages":2,"claims":1,"data_recomputed":1})
        self.assertFalse(answer["ready_for_cases"])
        self.assertFalse(answer["full_legal_accreditation"])

    def test_unchanged_manifest_digest_does_not_hide_content_losses(self):
        for code,edit in [
          ("MISSING_OR_EXTRA_PAGE",lambda p:p["documentReviews"][0]["pages"].pop()),
          ("PAGE_HASH_OR_FOLIO_MISMATCH",lambda p:p["documentReviews"][0]["pages"][1].update(printedFolio="99")),
          ("PAGE_REVIEW_INCOMPLETE",lambda p:p["documentReviews"][0]["pages"][1].update(reviewStatus="PENDING")),
          ("ADVERSE_OR_REVIEW_MISSING_OR_CHANGED",lambda p:p["evidencePacket"]["exculpatory"].clear()),
          ("CLAIM_CONTENT_NOT_CONFIRMED",lambda p:p["evidencePacket"]["claims"][0].update(proposition="Pago total acreditado.")),
          ("LOCATOR_MISMATCH",lambda p:p["evidencePacket"]["evidence"][0].update(locator="foja 99")),
          ("DATA_REPRODUCTION_MISMATCH",lambda p:p["evidencePacket"]["calculations"][0].update(resultSha256=H("0"))),
          ("CROSS_CASE_CONTENT",lambda p:p["chronology"]["events"][0].update(caseId="TEST-OTHER-CASE")),
         ]:
            with self.subTest(code=code):
                request,authority=sample()
                edit(request["packet"])
                self.assertEqual(verify_content(request,authority)["reason"],code)

    def test_authority_required_separately(self):
        request,authority=sample()
        self.assertEqual(verify_content(request,None)["reason"],"INDEPENDENT_AUTHORITY_REQUIRED")
        authority["manifestSha256"]=H("f")
        self.assertEqual(verify_content(request,authority)["reason"],"INDEPENDENT_AUTHORITY_REQUIRED")

    def test_even_matching_content_must_pass_logic_and_time(self):
        request,authority=sample()
        request["packet"]["evidencePacket"]["claims"][0]["basisClaimIds"]=["C1"]
        authority["claims"][0]["basisClaimIds"]=["C1"]
        self.assertEqual(verify_content(request,authority)["reason"],"CYCLIC_REASONING")
        request,authority=sample()
        request["packet"]["evidencePacket"]["citations"][0]["effectiveUntil"]="2024-02-29T00:00:00Z"
        authority["citations"][0]["effectiveUntil"]="2024-02-29T00:00:00Z"
        self.assertEqual(verify_content(request,authority)["reason"],"CITATION_NOT_IN_FORCE")
