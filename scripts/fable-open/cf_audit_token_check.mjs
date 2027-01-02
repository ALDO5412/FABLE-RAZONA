const REQUIRED = ["CF_AUDIT_TOKEN", "CF_ACCOUNT_ID"];
const assert = (ok, code) => {
  if (!ok) throw Error(code);
};

const env = process.env;
for (const name of REQUIRED) assert(Boolean(env[name]), `MISSING_${name}`);

const cfApi = async path => {
  const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${env.CF_AUDIT_TOKEN}`,
      Accept: "application/json",
    },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  let body = {};
  try {
    body = await response.json();
  } catch {}
  assert(response.ok, `CF_API_HTTP_${response.status}`);
  assert(body?.success === true, "CF_API_SUCCESS_FALSE");
  return body.result;
};

const account = env.CF_ACCOUNT_ID;

const tokenInfo = await cfApi("/user/tokens/verify");
assert(tokenInfo?.status === "active", "CF_AUDIT_TOKEN_INACTIVE");

await cfApi(`/accounts/${account}/workers/scripts`);
await cfApi(`/accounts/${account}/workers/scripts/fable-memory-v2-canonical/settings`);
await cfApi(`/accounts/${account}/d1/database`);

console.log(JSON.stringify({
  check: "CF_AUDIT_TOKEN_CAPABILITY_PASS",
  scope: "workers_settings_and_d1_inventory",
}));
