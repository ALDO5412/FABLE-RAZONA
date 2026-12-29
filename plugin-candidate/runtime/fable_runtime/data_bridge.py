"""Transport-neutral DATA host protocol. No public endpoint or provider credentials."""
import hmac
import hashlib
import secrets
from .core import GateError, canonical, sha256_bytes
from .data import CAPABILITIES

class DataBridge:
    def __init__(self, exchange, key, authorize, verify_result):
        if not callable(exchange) or not callable(authorize) or not callable(verify_result):
            raise GateError("DATA_BRIDGE","trusted host callbacks required")
        if not isinstance(key,bytes) or len(key)<32:
            raise GateError("DATA_BRIDGE","host key required")
        self.exchange=exchange
        self.key=key
        self.authorize=authorize
        self.verify_result=verify_result

    def _sign(self, payload):
        return hmac.new(self.key,canonical(payload),hashlib.sha256).hexdigest()

    def __call__(self, case_id, capability, operation, source):
        if capability not in CAPABILITIES.values() or source.get("case_id")!=case_id:
            raise GateError("DATA_BRIDGE","invalid capability or case")
        if self.authorize(case_id,capability,operation,source.get("evidence_id")) is not True:
            raise GateError("DATA_ACCESS","host dispatch denied")
        # Only an opaque evidence reference crosses the protocol boundary.
        request={"protocol":"FABLE-DATA/1","nonce":secrets.token_hex(32),
                 "case_id":case_id,"capability":capability,"operation":operation,
                 "evidence_id":source["evidence_id"],"source_sha256":source["sha256"],
                 "source_version":source["version"]}
        response=self.exchange({"request":request,"signature":self._sign(request)})
        if not isinstance(response,dict) or not isinstance(response.get("payload"),dict):
            raise GateError("DATA_BRIDGE","invalid response")
        payload=response["payload"]
        signature=response.get("signature")
        if not isinstance(signature,str) or not hmac.compare_digest(signature,self._sign(payload)):
            raise GateError("DATA_BRIDGE","response authentication failed")
        if payload.get("request_sha256")!=sha256_bytes(canonical(request)):
            raise GateError("DATA_BRIDGE","response not bound to request")
        if payload.get("status")!="COMPLETED" or "result" not in payload:
            raise GateError("DATA_UNAVAILABLE","host capability did not complete")
        if self.verify_result(request,payload) is not True:
            raise GateError("DATA_VERIFICATION","independent verification required")
        return payload["result"]
