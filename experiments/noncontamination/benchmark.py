"""Measured processing of synthetic per-page records, never PDF/OCR throughput."""
from argparse import ArgumentParser
from json import dumps
from resource import getrusage, RUSAGE_SELF
import sqlite3
from time import perf_counter

from aux_protocol import generate,rows_of,query,sandbox_connection,oracle,digest,SQL


def main(engine,n):
    s=perf_counter();data=generate(n);rows=rows_of(data,data["case_id"])
    ready=perf_counter();prior=oracle(rows);expected=perf_counter()
    if engine=="duckdb":
        conn=sandbox_connection()
        try:
            actual=query(conn,rows)
        finally:
            conn.close()
    else:
        with sqlite3.connect(":memory:") as conn:
            conn.execute("CREATE TABLE ledger(ordinal INTEGER, piece INTEGER, kind TEXT, amount INTEGER)")
            conn.executemany("INSERT INTO ledger VALUES(?,?,?,?)",(x[1:] for x in rows))
            actual=[[k,c,str(a),p] for k,c,a,p in conn.execute(SQL)]
    end=perf_counter()
    if actual!=prior:
        raise RuntimeError("AUX_RESULT_MISMATCH")
    return {"engine":engine,"rows":n,"synthetic_record_only":True,"time_sec":end-ready,
            "engine_sec":end-expected,"oracle_sec":expected-ready,"prepare_sec":ready-s,
            "peak_rss_kib":getrusage(RUSAGE_SELF).ru_maxrss,"source_sha256":data["source_sha256"],
            "result_sha256":digest(actual),"coverage":sum(x[1] for x in actual),"aggregate_exact":True}


if __name__=="__main__":
    p=ArgumentParser();p.add_argument("engine",choices=["duckdb","sqlite"]);p.add_argument("n",type=int)
    a=p.parse_args()
    print(dumps(main(a.engine,a.n),sort_keys=True))
