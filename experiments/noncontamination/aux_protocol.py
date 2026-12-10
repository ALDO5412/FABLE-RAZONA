"""FABLE synthetic-only auxiliary contract; no network, sources, or writes to FABLE."""
from collections import defaultdict
from hashlib import sha256
import json
import re

ID=re.compile(r"TEST-[A-Z0-9-]{4,60}")
DIGEST=re.compile(r"[a-f0-9]{64}")
LIMIT=100000
KINDS={"invoice","credit","receipt"}
CONTRACT="FABLE-AUX-ACCOUNTING/1"
BUNDLE="DUCKDB-PAGE-LEDGER/1"
VERSION="1.5.6"
SQL="""SELECT kind, count(*), SUM(amount), count(DISTINCT piece) FROM ledger
    GROUP BY kind ORDER BY kind"""
BANS={"enable_external_access":"false","autoinstall_known_extensions":"false",
      "autoload_known_extensions":"false","allow_unsigned_extensions":"false",
      "allow_community_extensions":"false","lock_configuration":"true"}


def digest(x):
    return sha256(json.dumps(x,ensure_ascii=True,separators=(",",":"),sort_keys=True,
                             allow_nan=False).encode()).hexdigest()


def _match(pattern,v):
    return type(v) is str and pattern.fullmatch(v) is not None


def rows_of(data, scope):
    if (not _match(ID,scope) or type(data) is not dict or
        set(data)!={"contract","case_id","rows","source_sha256"} or data["contract"]!=CONTRACT or
        data["case_id"]!=scope or not _match(DIGEST,data["source_sha256"])):
        raise ValueError("AUX_SCOPE_OR_CONTRACT")
    rows=data["rows"]
    if type(rows) is not list or not 1<=len(rows)<=LIMIT:
        raise ValueError("AUX_CARDINALITY")
    for i,row in enumerate(rows,1):
        if (type(row) is not list or len(row)!=5 or row[0]!=scope or
            type(row[1]) is not int or row[1]!=i or type(row[2]) is not int or
            not 1<=row[2]<=LIMIT or type(row[3]) is not str or row[3] not in KINDS or
            type(row[4]) is not int or not 0<=row[4]<=10**12):
            raise ValueError("AUX_ROW_INVALID")
    if digest(rows)!=data["source_sha256"]:
        raise ValueError("AUX_SOURCE_HASH")
    return rows


def oracle(rows):
    count=defaultdict(int); totals=defaultdict(int); unique=defaultdict(set)
    for _,_,piece,kind,amount in rows:
        count[kind]+=1;totals[kind]+=amount;unique[kind].add(piece)
    return [[k,count[k],str(totals[k]),len(unique[k])] for k in sorted(count)]


def result(scope, source_sha, grouped):
    return {"contract":CONTRACT,"component":BUNDLE,"engine_version":VERSION,"case_id":scope,
            "source_sha256":source_sha,"sql_sha256":sha256(SQL.encode()).hexdigest(),
            "categories":grouped,"result_sha256":digest(grouped),
            "authority":"TECHNICAL_CANDIDATE","verified_evidence":False,
            "ready_for_cases":False,"canonical_writes":False}


def verify_response(data,scope,response):
    rows=rows_of(data,scope)
    expected=result(scope,data["source_sha256"],oracle(rows))
    # Avoid bool==0 or float==int equality when validating a wire contract.
    if type(response) is not dict or digest(response)!=digest(expected):
        raise ValueError("AUX_RESULT_MISMATCH")
    return expected


def sandbox_connection():
    import duckdb
    if duckdb.__version__!=VERSION:
        raise RuntimeError("AUX_ENGINE_VERSION")
    conn=duckdb.connect(":memory:",config={
        "enable_external_access":"false","autoinstall_known_extensions":"false",
        "autoload_known_extensions":"false","allow_unsigned_extensions":"false",
        "allow_community_extensions":"false","threads":1,"memory_limit":"128MB",
        "temp_directory":"","max_temp_directory_size":"0MB",
    })
    try:
        conn.execute("SET lock_configuration = true")
        actual={k:str(conn.execute("SELECT current_setting(?)",[k]).fetchone()[0]).lower() for k in BANS}
        if actual!=BANS:
            raise RuntimeError("AUX_SANDBOX_FLAGS")
        return conn
    except BaseException:
        conn.close()
        raise


def query(conn,rows):
    conn.execute("CREATE TABLE ledger(ordinal INTEGER, piece INTEGER, kind VARCHAR, amount BIGINT)")
    for start in range(0,len(rows),4096):
        columns=tuple(zip(*(row[1:] for row in rows[start:start+4096])))
        conn.execute("INSERT INTO ledger SELECT unnest(?),unnest(?),unnest(?),unnest(?)",
                     [list(x) for x in columns])
    return [[k,n,str(s),p] for k,n,s,p in conn.execute(SQL).fetchall()]


def evaluate(data,scope,enabled=False):
    if enabled is not True:
        # Disabled path never imports or invokes the auxiliary.
        return {"status":"AUX_UNAVAILABLE","reason":"DISABLED","canonical_writes":False}
    rows=rows_of(data,scope)
    conn=sandbox_connection()
    try:
        report=result(scope,data["source_sha256"],query(conn,rows))
        return verify_response(data,scope,report)
    finally:
        conn.close()


def generate(size,scope="TEST-AUX-SCALING"):
    if type(size) is not int or not 1<=size<=LIMIT or not _match(ID,scope):
        raise ValueError("AUX_FIXTURE_SIZE")
    classes=tuple(sorted(KINDS))
    rows=[[scope,i,1+(i//3 if i%19==0 else i)-1,classes[i%3],(i*7919)%1000000]
          for i in range(1,size+1)]
    # The repeated piece IDs are deliberate and not presumed monetary duplicates.
    return {"contract":CONTRACT,"case_id":scope,"rows":rows,"source_sha256":digest(rows)}
