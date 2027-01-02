import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

// Synthetic fetch stub: no network, no real memory.
const stub = join(mkdtempSync(join(tmpdir(), "probe-")), "stub.mjs");
writeFileSync(stub, `
let value = process.env.STUB_VALUE || null;
const json = (body, status = 200) => new Response(JSON.stringify(body), {status});
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input);
  const headers = new Headers(init.headers);
  console.error("REQ " + url.host + url.pathname);
  if (process.env.STUB_MODE === "redirect") return new Response(null, {status: 302, headers: {location: "https://x.invalid/"}});
  if (headers.get("cf-access-token") !== process.env.STAGING_ACCESS_JWT) return json({ok: false}, 401);
  if (url.pathname === "/healthz") return json(process.env.STUB_MODE === "other" ? {ok: true} : {ok: true, readyForCases: false});
  if (init.method === "POST") { value = JSON.parse(init.body).value; return json({ok: true}); }
  return value ? json({ok: true, value, receipt: {revision: 1}}) : json({ok: false}, 404);
};
`);
const jwt = claims => ["e30", Buffer.from(JSON.stringify(claims)).toString("base64url"), "sig"].join(".");
const fresh = jwt({sub: "TEST-SUB", exp: Math.floor(Date.now() / 1000) + 600});
const run = extra => spawnSync(process.execPath, ["--import", pathToFileURL(stub).href, "scripts/fable-open/canonical_memory_probe.mjs"], {
  encoding: "utf8",
  env: {PATH: process.env.PATH, CANONICAL_PROBE_MODE: "write", CANONICAL_PROBE_CASE_ID: "TEST-CASE-0001",
    CANONICAL_PROBE_STATE_ID: "TEST-STATE-0001", D06_SIGNING_KEY: "k".repeat(40), GITHUB_RUN_ID: "123456",
    CANONICAL_MEMORY_ORIGIN: "https://test.aldofloresp.workers.dev", STAGING_ACCESS_JWT: fresh, ...extra},
});

test("write and independent recover pass", () => {
  const write = run({});
  assert.equal(write.status, 0, write.stderr);
  const {marker_value} = JSON.parse(write.stdout);
  const read = run({CANONICAL_PROBE_MODE: "recover", GITHUB_RUN_ID: "123457", CANONICAL_EXPECTED_PREVIOUS_RUN_ID: "123456", STUB_VALUE: marker_value});
  assert.equal(read.status, 0, read.stderr);
});
test("expired JWT and foreign origin never send a request", () => {
  for (const [extra, code] of [
    [{STAGING_ACCESS_JWT: jwt({sub: "TEST-SUB", exp: 1})}, /ACCESS_JWT_EXPIRED/],
    [{STAGING_ACCESS_JWT: jwt({sub: "", exp: 9999999999})}, /ACCESS_JWT|MALFORMED/],
    [{CANONICAL_MEMORY_ORIGIN: "https://fable-memory-v2-canonical.workers.dev"}, /CANONICAL_ORIGIN_NOT_ALLOWED/],
  ]) {
    const result = run(extra);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, code);
    assert.doesNotMatch(result.stderr, /^REQ /m);
  }
});
test("redirect and non-memory worker fail closed", () => {
  assert.match(run({STUB_MODE: "redirect"}).stderr, /CANONICAL_ACCESS_REDIRECT/);
  assert.match(run({STUB_MODE: "other"}).stderr, /CANONICAL_HEALTH_CONTRACT_MISMATCH/);
});
