import {createHash} from "node:crypto";
import {issueD06, canonical} from "../issue_d06.js";

const REQUIRED = [
  "CANONICAL_PROBE_MODE",
  "CANONICAL_PROBE_CASE_ID",
  "CANONICAL_PROBE_STATE_ID",
  "CANONICAL_WORKER_NAME",
  "D06_SIGNING_KEY",
  "GITHUB_RUN_ID",
];

const sha256 = value => createHash("sha256").update(value).digest("hex");
const now = () => Math.floor(Date.now() / 1000);
const assert = (ok, code) => {
  if (!ok) throw Error(code);
};

const env = process.env;
for (const name of REQUIRED) assert(Boolean(env[name]), `MISSING_${name}`);

const mode = env.CANONICAL_PROBE_MODE;
assert(mode === "write" || mode === "recover", "INVALID_CANONICAL_PROBE_MODE");
assert(/^TEST-[A-Z0-9_-]{4,60}$/.test(env.CANONICAL_PROBE_CASE_ID), "INVALID_CASE_ID");
assert(/^TEST-[A-Z0-9_-]{4,60}$/.test(env.CANONICAL_PROBE_STATE_ID), "INVALID_STATE_ID");
assert(/^[a-z0-9][a-z0-9-]{1,62}$/.test(env.CANONICAL_WORKER_NAME), "INVALID_WORKER_NAME");
assert(Buffer.byteLength(env.D06_SIGNING_KEY) >= 32, "INVALID_SIGNING_KEY");
if (mode === "recover") assert(/^[0-9]{5,20}$/.test(env.CANONICAL_EXPECTED_PREVIOUS_RUN_ID || ""), "MISSING_EXPECTED_PREVIOUS_RUN_ID");

const readJson = async response => {
  const raw = await response.text();
  assert(Buffer.byteLength(raw, "utf8") <= 1_048_576, "RESPONSE_LIMIT");
  return raw ? JSON.parse(raw) : {};
};

const parseJwt = token => {
  const parts = token.split(".");
  assert(parts.length === 3, "MALFORMED_ACCESS_JWT");
  const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  assert(typeof claims.sub === "string" && claims.sub.length > 0, "ACCESS_JWT_SUB_MISSING");
  return claims;
};

const serviceTokenConfigured = Boolean(env.ACCESS_CLIENT_ID || env.ACCESS_CLIENT_SECRET);
if (serviceTokenConfigured) {
  assert(Boolean(env.ACCESS_CLIENT_ID) === Boolean(env.ACCESS_CLIENT_SECRET), "ACCESS_SERVICE_TOKEN_INCOMPLETE");
}

const normalizeOrigin = value => {
  if (!value) return null;
  const parsed = new URL(value);
  assert(parsed.protocol === "https:", "CANONICAL_ORIGIN_PROTOCOL_INVALID");
  assert(!parsed.username && !parsed.password && !parsed.search && !parsed.hash, "CANONICAL_ORIGIN_SHAPE_INVALID");
  return parsed.origin;
};

const workerRouteCandidates = workerName => {
  const candidates = new Set();
  const configured = normalizeOrigin(env.CANONICAL_MEMORY_ORIGIN);
  if (configured) candidates.add(configured);
  const staging = "fable-razona-staging.aldofloresp.workers.dev";
  candidates.add(`https://${staging}`);
  const suffix = staging.split(".").slice(1).join(".");
  candidates.add(`https://${workerName}.${suffix}`);
  candidates.add(`https://${workerName}.workers.dev`);
  return [...candidates];
};

const resolveOrigin = async (workerName, probeHeaders) => {
  const candidates = workerRouteCandidates(workerName);
  for (const origin of candidates) {
    try {
      const response = await fetch(`${origin}/healthz`, {
        method: "GET",
        headers: probeHeaders,
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) continue;
      const body = await readJson(response);
      if (body?.ok === true && body?.readyForCases === false) return origin;
    } catch {}
  }
  throw Error("CANONICAL_WORKER_UNREACHABLE");
};

const getIdentityViaServiceToken = async origin => {
  if (!serviceTokenConfigured) return null;
  const response = await fetch(`${origin}/cdn-cgi/access/get-identity`, {
    method: "GET",
    headers: {
      "CF-Access-Client-Id": env.ACCESS_CLIENT_ID,
      "CF-Access-Client-Secret": env.ACCESS_CLIENT_SECRET,
    },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return null;
  const body = await readJson(response);
  const source = body?.identity ?? body;
  const principalSub = source?.sub ?? source?.user_uuid ?? source?.id ?? source?.uuid ?? null;
  const jwt = body?.token ?? body?.jwt ?? source?.token ?? source?.jwt ?? null;
  if (typeof principalSub !== "string" || principalSub.length === 0) return null;
  return {principalSub, jwt: typeof jwt === "string" && jwt.length > 0 ? jwt : null};
};

const resolveAuth = async origin => {
  if (env.STAGING_ACCESS_JWT) {
    try {
      const claims = parseJwt(env.STAGING_ACCESS_JWT);
      if (Number.isFinite(claims.exp) && claims.exp > now() + 60) {
        return {principalSub: claims.sub, jwt: env.STAGING_ACCESS_JWT};
      }
    } catch {}
  }
  const fallback = await getIdentityViaServiceToken(origin);
  assert(fallback?.principalSub, "ACCESS_IDENTITY_UNAVAILABLE");
  return fallback;
};

const buildProbeHeaders = () => {
  const headers = new Headers();
  if (env.STAGING_ACCESS_JWT) {
    try {
      const claims = parseJwt(env.STAGING_ACCESS_JWT);
      if (Number.isFinite(claims.exp) && claims.exp > now() + 60) {
        headers.set("cf-access-jwt-assertion", env.STAGING_ACCESS_JWT);
      }
    } catch {}
  }
  if (serviceTokenConfigured) {
    headers.set("CF-Access-Client-Id", env.ACCESS_CLIENT_ID);
    headers.set("CF-Access-Client-Secret", env.ACCESS_CLIENT_SECRET);
  }
  return headers;
};
const runId = env.GITHUB_RUN_ID;
const caseId = env.CANONICAL_PROBE_CASE_ID;
const stateId = env.CANONICAL_PROBE_STATE_ID;

const origin = await resolveOrigin(env.CANONICAL_WORKER_NAME, buildProbeHeaders());
const auth = await resolveAuth(origin);
const principalSub = auth.principalSub;
const memoryUrl = new URL("/v2/memory", origin);
memoryUrl.searchParams.set("case_id", caseId);
memoryUrl.searchParams.set("state_id", stateId);

const signAndFetch = async ({request, permissions}) => {
  const output = {
    mode,
    run_id: runId,
    method: request.method,
    path: new URL(request.url).pathname,
    case_id: caseId,
    state_id: stateId,
  };
  const envelope = {
    case_id: caseId,
    action_type: "ANALISIS",
    release_status: "CANDIDATE",
    product_hash: "a".repeat(64),
    output,
    output_sha256: sha256(canonical(output)),
    legal_citations: [],
  };
  const token = await issueD06(request, {
    principalSub,
    envelope,
    memoryGrant: {principal_sub: principalSub, case_id: caseId, permissions},
    signingKey: env.D06_SIGNING_KEY,
  });
  const headers = new Headers(request.headers);
  if (auth.jwt) headers.set("cf-access-jwt-assertion", auth.jwt);
  if (env.ACCESS_CLIENT_ID && env.ACCESS_CLIENT_SECRET) {
    headers.set("CF-Access-Client-Id", env.ACCESS_CLIENT_ID);
    headers.set("CF-Access-Client-Secret", env.ACCESS_CLIENT_SECRET);
  }
  headers.set("x-fable-verification", JSON.stringify(token));
  return fetch(request.url, {
    method: request.method,
    headers,
    body: request.method === "GET" ? undefined : await request.text(),
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
};

const readCurrent = async () => {
  const request = new Request(memoryUrl, {method: "GET"});
  const response = await signAndFetch({request, permissions: ["MEMORY_READ"]});
  const body = await readJson(response);
  if (response.status === 404) return null;
  assert(response.ok && body?.ok === true, `READ_FAILED_${response.status}`);
  assert(typeof body?.value === "string", "READ_VALUE_INVALID");
  assert(typeof body?.receipt?.revision === "number", "READ_RECEIPT_INVALID");
  return body;
};

const markerRegex = /^synthetic:CANONICAL RUN ([0-9]{5,20}) DIGEST ([a-f0-9]{24})$/;

if (mode === "write") {
  const current = await readCurrent();
  const expectedRevision = current?.receipt?.revision ?? 0;
  const digest = sha256(`${caseId}:${stateId}:${runId}:${Date.now()}`).slice(0, 24);
  const value = `synthetic:CANONICAL RUN ${runId} DIGEST ${digest}`;
  assert(markerRegex.test(value), "WRITE_VALUE_INVALID");
  const operationId = `TEST-OP-CANONICAL-${runId}`;
  const payload = JSON.stringify({
    case_id: caseId,
    state_id: stateId,
    operation_id: operationId,
    expected_revision: expectedRevision,
    value,
  });
  const request = new Request(memoryUrl.origin + "/v2/memory", {
    method: "POST",
    headers: {"content-type": "application/json"},
    body: payload,
  });
  const writeResponse = await signAndFetch({request, permissions: ["MEMORY_WRITE"]});
  const writeBody = await readJson(writeResponse);
  assert(writeResponse.ok && writeBody?.ok === true, `WRITE_FAILED_${writeResponse.status}`);
  const recovered = await readCurrent();
  assert(recovered && recovered.value === value, "WRITE_READBACK_MISMATCH");
  console.log(JSON.stringify({
    probe: "canonical_memory_continuity",
    mode,
    outcome: "PASS",
    origin,
    case_id: caseId,
    state_id: stateId,
    run_id: runId,
    operation_id: operationId,
    expected_revision: expectedRevision,
    persisted_revision: recovered.receipt.revision,
    marker_value: value,
  }));
  process.exit(0);
}

const recovered = await readCurrent();
assert(recovered, "RECOVER_NOT_FOUND");
const parsed = markerRegex.exec(recovered.value);
assert(parsed, "RECOVER_VALUE_FORMAT_INVALID");
const observedPreviousRun = parsed[1];
assert(observedPreviousRun === env.CANONICAL_EXPECTED_PREVIOUS_RUN_ID, "RECOVER_PREVIOUS_RUN_MISMATCH");
console.log(JSON.stringify({
  probe: "canonical_memory_continuity",
  mode,
  outcome: "PASS",
  origin,
  case_id: caseId,
  state_id: stateId,
  run_id: runId,
  expected_previous_run_id: env.CANONICAL_EXPECTED_PREVIOUS_RUN_ID,
  recovered_previous_run_id: observedPreviousRun,
  recovered_digest: parsed[2],
  persisted_revision: recovered.receipt.revision,
  marker_value: recovered.value,
}));
