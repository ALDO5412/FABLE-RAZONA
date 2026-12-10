"""Bounded metadata inventory through Google Drive v3. TEST-only; not a case admission gate."""
from collections import deque
from dataclasses import dataclass
from hashlib import sha256
import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, ProxyHandler, build_opener

ORIGIN = "https://www.googleapis.com/drive/v3/files"
SCOPE = "https://www.googleapis.com/auth/drive.metadata.readonly"
FOLDER = "application/vnd.google-apps.folder"
SHORTCUT = "application/vnd.google-apps.shortcut"
FILE_FIELDS = "id,version,mimeType,parents,trashed,ownedByMe,shared,size,sha256Checksum,appProperties"
MAX_RESPONSE = 1_000_000
MAX_ITEMS = 5_000
MAX_FOLDERS = 180
MAX_REQUESTS_PER_PASS = 800
MAX_DEPTH = 12
MAX_PDF_BYTES = 32 * 1024 * 1024
ID = re.compile(r"[A-Za-z0-9_-]{5,128}")
CASE = re.compile(r"TEST-[A-Z0-9_-]{4,60}")
DECIMAL = re.compile(r"0|[1-9][0-9]{0,29}")
HEX = re.compile(r"[a-f0-9]{64}")

class DriveFault(Exception):
    """An actionable code without source names, credentials, or provider response bodies."""

def stop(code):
    raise DriveFault(code)

def ident(value, pattern):
    return isinstance(value, str) and pattern.fullmatch(value) is not None

@dataclass(frozen=True)
class FixtureDestination:
    case_id: str
    root_id: str

@dataclass(frozen=True, repr=False)
class FixtureCredential:
    """Supplied by the trusted host, never by source content or conversational arguments."""
    token: str
    declared_scope: str

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def _google_metadata(path, params, credential, opener):
    # A fixed provider, GET only, never alt=media, no proxy, no forwarding across a redirect.
    if path and (not path.startswith("/") or not ident(path[1:], ID)):
        stop("DRIVE_PATH_INVALID")
    req = Request(ORIGIN + path + "?" + urlencode(params), headers={
        "Authorization": f"Bearer {credential.token}", "Accept": "application/json"
    }, method="GET")
    try:
        with opener.open(req, timeout=12) as response:
            if response.status != 200:
                stop("DRIVE_RESPONSE_INVALID")
            payload = response.read(MAX_RESPONSE + 1)
    except HTTPError as error:
        code = error.code
        error.close()
        if code in (401, 403):
            stop("DRIVE_ACCESS_DENIED")
        if code in (429, 500, 502, 503, 504):
            stop("DRIVE_TEMPORARILY_UNAVAILABLE")
        stop("DRIVE_RESPONSE_INVALID")
    except (URLError, TimeoutError, OSError):
        stop("DRIVE_TEMPORARILY_UNAVAILABLE")
    if len(payload) > MAX_RESPONSE:
        stop("DRIVE_RESPONSE_LIMIT")
    try:
        obj = json.loads(payload)
    except (ValueError, RecursionError):
        stop("DRIVE_RESPONSE_INVALID")
    if not isinstance(obj, dict):
        stop("DRIVE_RESPONSE_INVALID")
    return obj

def _core(row, parent=None):
    if not isinstance(row, dict):
        stop("DRIVE_METADATA_INVALID")
    mid, version, kind = (row.get(k) for k in ("id","version","mimeType"))
    if not ident(mid, ID) or not ident(version, DECIMAL) or version=="0" or not isinstance(kind,str) or len(kind)>160:
        stop("DRIVE_METADATA_INVALID")
    if row.get("trashed") is not False or row.get("ownedByMe") is not True or row.get("shared") is not False:
        stop("DRIVE_METADATA_OUTSIDE_SCOPE")
    if parent is not None and row.get("parents") != [parent]:
        stop("DRIVE_PARENT_MISMATCH")
    if kind == SHORTCUT:
        stop("DRIVE_SHORTCUT_UNRESOLVED")
    return mid, version, kind

def _inspect_fixture(host_get, target):
    if not isinstance(target, FixtureDestination) or not ident(target.case_id,CASE) or not ident(target.root_id,ID):
        stop("DRIVE_FIXTURE_REQUIRED")

    def one_pass():
        budget=0
        def request(path, params):
            nonlocal budget
            budget+=1
            if budget>MAX_REQUESTS_PER_PASS:
                stop("DRIVE_PAGINATION_LIMIT")
            return host_get(path, params)
        def root():
            r=request("/"+target.root_id,{"fields":FILE_FIELDS})
            rid,version,kind=_core(r)
            props=r.get("appProperties")
            if rid!=target.root_id or kind!=FOLDER or not isinstance(props,dict) or props.get("fable_fixture_case")!=target.case_id:
                stop("DRIVE_FIXTURE_REQUIRED")
            return (rid,version)
        initial=root()
        queue=deque([(target.root_id,0)])
        seen={target.root_id}; rows=[]; folders=1
        while queue:
            parent,depth=queue.popleft()
            token=None; tokens=set()
            while True:
                params={"q":f"'{parent}' in parents and trashed = false","spaces":"drive","corpora":"user",
                        "pageSize":"100","fields":f"nextPageToken,incompleteSearch,files({FILE_FIELDS})"}
                if token is not None:
                    params["pageToken"]=token
                response=request("",params)
                files=response.get("files")
                if response.get("incompleteSearch",False) is not False or not isinstance(files,list):
                    stop("DRIVE_LIST_INCOMPLETE")
                for row in files:
                    file_id,version,kind=_core(row,parent)
                    if file_id in seen:
                        stop("DRIVE_DUPLICATE_ID")
                    if len(seen)>=MAX_ITEMS:
                        stop("DRIVE_MANIFEST_LIMIT")
                    seen.add(file_id)
                    if kind==FOLDER:
                        folders+=1
                        if folders>MAX_FOLDERS or depth+1>MAX_DEPTH:
                            stop("DRIVE_TREE_LIMIT")
                        queue.append((file_id,depth+1))
                    size=row.get("size"); digest=row.get("sha256Checksum")
                    if (size is not None and not ident(size,DECIMAL)) or (digest is not None and not ident(digest,HEX)):
                        stop("DRIVE_METADATA_INVALID")
                    disposition=("FOLDER" if kind==FOLDER else "UNSUPPORTED_FORMAT" if kind!="application/pdf"
                                 else "DECLARED_SHA256_ONLY" if digest else "BYTE_HASH_REQUIRED")
                    rows.append(dict(id=file_id,parent=parent,version=version,mimeType=kind,bytes=size,
                                     declaredSha256=digest,disposition=disposition))
                token=response.get("nextPageToken")
                if token is None:
                    break
                if not isinstance(token,str) or not 0<len(token)<=4096 or token in tokens:
                    stop("DRIVE_PAGE_TOKEN_INVALID")
                tokens.add(token)
        if root()!=initial:
            stop("DRIVE_INVENTORY_CHANGED")
        return {"root":list(initial),"entries":sorted(rows,key=lambda x:x["id"])}
    initial=one_pass()
    if initial!=one_pass():
        stop("DRIVE_INVENTORY_CHANGED")
    digest=sha256(json.dumps([target.case_id,initial],sort_keys=True,separators=(",",":")).encode()).hexdigest()
    return {"case_id":target.case_id,"inventory":initial,"inventory_sha256":digest,
            "matching_listings":2,"atomic_snapshot_verified":False,"source_bytes_verified":False,
            "real_case_authorized":False}

def _transport(credential):
    if not isinstance(credential,FixtureCredential) or credential.declared_scope!=SCOPE or not ident(credential.token,re.compile(r"[A-Za-z0-9._~-]{20,8192}")):
        stop("DRIVE_METADATA_CREDENTIAL_REQUIRED")
    opener=build_opener(ProxyHandler({}),NoRedirect())
    return opener,lambda path,params:_google_metadata(path,params,credential,opener)

def list_fixture_from_google(target, credential):
    """Only configured private fixtures can list children. Never accept a case or credential from a document."""
    _, get = _transport(credential)
    return _inspect_fixture(get,target)

def _stream_fixture_pdf(opener, credential, doc_id, file):
    if not ident(doc_id,ID):
        stop("DRIVE_PATH_INVALID")
    req=Request(ORIGIN+"/"+doc_id+"?alt=media",headers={
        "Authorization":f"Bearer {credential.token}","Accept":"application/pdf"
    },method="GET")
    size=0; digest=sha256()
    try:
        with opener.open(req,timeout=20) as response,file.open("xb") as fp:
            if response.status!=200 or response.headers.get_content_type() not in ("application/pdf","application/octet-stream"):
                stop("DRIVE_PDF_RESPONSE_INVALID")
            while chunk:=response.read(64*1024):
                size+=len(chunk)
                if size>MAX_PDF_BYTES:
                    stop("DRIVE_PDF_SIZE_LIMIT")
                digest.update(chunk);fp.write(chunk)
    except HTTPError as error:
        code=error.code;error.close()
        if code in (401,403):
            stop("DRIVE_ACCESS_DENIED")
        stop("DRIVE_PDF_RESPONSE_INVALID")
    except (URLError,TimeoutError,OSError):
        stop("DRIVE_TEMPORARILY_UNAVAILABLE")
    return size,digest.hexdigest()

def _consume_fixture_pdf(host_get, streamed, target, doc_id, consume):
    inv=_inspect_fixture(host_get,target)["inventory"]
    by_id={row["id"]:row for row in inv["entries"]}
    doc=by_id.get(doc_id)
    if not doc or doc["mimeType"]!="application/pdf":
        stop("DRIVE_PDF_OUTSIDE_SCOPE")
    # Require a provider hint in this conservative first stage; still verify the actual bytes.
    if doc["declaredSha256"] is None or doc["bytes"] is None:
        stop("DRIVE_PDF_DIGEST_REQUIRED")
    if not 1<=int(doc["bytes"])<=MAX_PDF_BYTES:
        stop("DRIVE_PDF_SIZE_LIMIT")
    def verify_ancestry():
        cur=doc
        while True:
            m=host_get("/"+cur["id"],{"fields":FILE_FIELDS})
            mid,rev,kind=_core(m,cur["parent"])
            if (mid,rev,kind)!=(cur["id"],cur["version"],cur["mimeType"]):
                stop("DRIVE_INVENTORY_CHANGED")
            if cur is doc and (m.get("size")!=doc["bytes"] or m.get("sha256Checksum")!=doc["declaredSha256"]):
                stop("DRIVE_INVENTORY_CHANGED")
            if cur["parent"]==target.root_id:
                break
            cur=by_id[cur["parent"]]
        m=host_get("/"+target.root_id,{"fields":FILE_FIELDS})
        rid,rev,kind=_core(m)
        props=m.get("appProperties")
        if [rid,rev]!=inv["root"] or kind!=FOLDER or not isinstance(props,dict) or props.get("fable_fixture_case")!=target.case_id:
            stop("DRIVE_INVENTORY_CHANGED")
    verify_ancestry()
    with TemporaryDirectory(prefix="fable-drive-fixture-") as tmp:
        path=Path(tmp)/"source.pdf"
        size,digest=streamed(doc_id,path)
        if size!=int(doc["bytes"]) or digest!=doc["declaredSha256"]:
            stop("DRIVE_PDF_BYTES_MISMATCH")
        verify_ancestry()
        return consume(path,{"provider":"GOOGLE_DRIVE",
                        "fileId":"TEST-DRIVE-"+sha256(doc_id.encode()).hexdigest()[:32].upper(),
                        "version":doc["version"],"sha256":digest})

def consume_fixture_pdf_from_google(target, credential, doc_id, consume):
    """Process one verified, private TEST fixture; no reserved case execution surface."""
    # Drive metadata-only tokens cannot download media. This separate path requires
    # the per-file Google scope and a file explicitly authorized in that Google app.
    if not isinstance(credential,FixtureCredential) or credential.declared_scope!="https://www.googleapis.com/auth/drive.file":
        stop("DRIVE_FILE_CREDENTIAL_REQUIRED")
    if not ident(credential.token,re.compile(r"[A-Za-z0-9._~-]{20,8192}")):
        stop("DRIVE_FILE_CREDENTIAL_REQUIRED")
    opener=build_opener(ProxyHandler({}),NoRedirect())
    return _consume_fixture_pdf(lambda path,params:_google_metadata(path,params,credential,opener),
        lambda doc,path:_stream_fixture_pdf(opener,credential,doc,path),target,doc_id,consume)

def extract_fixture_chunk_from_google(target, credential, doc_id, *, language, start=1, count=16, expected=None):
    """One verified chunk using the existing PAICP extractor; no Drive or MEMORY writes."""
    from extract_pdf import extract
    if start!=1 and expected is None:
        stop("DRIVE_RESUME_SOURCE_REQUIRED")
    def consume(path,pin):
        if expected is not None:
            projection={k:expected.get(k) for k in pin} if isinstance(expected,dict) else None
            if projection!=pin or expected.get("language")!=language or expected.get("renderDpi")!=200:
                stop("DRIVE_RESUME_SOURCE_CHANGED")
        report=extract(path,lang=language,start=start,count=count,expected_sha256=pin["sha256"])
        descriptor={**pin,"language":report["language"],"renderDpi":report["renderDpi"],
                    "physicalPages":report["expectedPhysicalPages"]}
        if expected is not None and descriptor!=expected:
            stop("DRIVE_RESUME_SOURCE_CHANGED")
        return {"source":descriptor,"observations":report,"real_case_authorized":False}
    return consume_fixture_pdf_from_google(target,credential,doc_id,consume)
