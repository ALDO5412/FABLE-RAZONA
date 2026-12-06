"""Measure the isolated candidate. Localhost, synthetic material only."""
from concurrent.futures import ThreadPoolExecutor
from itertools import cycle, islice
from math import ceil
from time import perf_counter
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
import json
import sys

from fable_runtime.core import canonical, sha256_bytes
from fable_runtime.electrico import ROUTES
from test_d06_electrico_http import TRANSPORT, signed_request
from test_electrico import fixture, seal

def run(url, parallel, large):
    count = 128
    cases = []
    for i, route in enumerate(islice(cycle(ROUTES), count)):
        e = fixture(route)
        if large:
            for c in e["legal_citations"]:
                c["source_text"] += " lectura sintética neutral" * 3000
                c["source_sha256"] = sha256_bytes(c["source_text"].encode())
        seal(e)
        expected = "PASS"
        if i % 4 == 0:
            e["electrico_receipt"]["signature"] = "0" * 64
            expected = "FAIL"
        cases.append((canonical(signed_request(e)), expected))

    def one(row):
        b, expected = row
        req = Request(url + "/verify", data=b, headers={
            "Authorization":"Bearer "+TRANSPORT, "Content-Type":"application/json"
        })
        start = perf_counter()
        try:
            with urlopen(req, timeout=12) as rsp:
                out = json.load(rsp).get("legal_decision", {}).get("outcome")
                ok = rsp.status == 200 and out == expected
        except (HTTPError, TimeoutError, OSError, ValueError):
            ok = False
        return (perf_counter()-start)*1000, ok
    t = perf_counter()
    with ThreadPoolExecutor(parallel) as pool:
        measured = list(pool.map(one,cases))
    dt = perf_counter()-t
    times = sorted(pair[0] for pair in measured)
    return dict(concurrency=parallel, profile="large_synthetic" if large else "ordinary_synthetic",
                requests=count, mismatches=sum(not pair[1] for pair in measured),
                max_request_bytes=max(len(x[0]) for x in cases),
                elapsed_s=round(dt,3), requests_per_second=round(count/dt,1),
                p50_ms=round(times[ceil(.5*count)-1],1),
                p95_ms=round(times[ceil(.95*count)-1],1),
                max_ms=round(times[-1],1))

def main():
    endpoint = sys.argv[1]
    u = urlsplit(endpoint)
    if u.scheme != "http" or u.hostname != "127.0.0.1" or not u.port or u.username or u.password or u.path or u.query or u.fragment:
        raise SystemExit("Benchmark only accepts an isolated localhost endpoint")
    results = [run(endpoint, c, lg) for lg in (False, True) for c in (1, 4, 8)]
    print(json.dumps(results, indent=2))
    if any(r["mismatches"] for r in results):
        raise SystemExit("Unexpected HTTP response or legal disposition")
if __name__ == "__main__":
    main()
