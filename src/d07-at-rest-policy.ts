// Fail-closed metadata policy. Invoke after ACL resolution, before OAuth or network.
export class AtRestPolicyError extends Error {
  readonly code = "POLICY_VIOLATION";
  readonly status = 403;
  constructor() { super("POLICY_VIOLATION"); }
}
export function enforceAtRestPolicy(row: unknown): void {
  if (!row || typeof row !== "object") throw new AtRestPolicyError();
  const value = (row as Record<string, unknown>).at_rest;
  if (value === undefined || value === false) return;
  if (value !== true) throw new AtRestPolicyError();
  const record = row as Record<string, unknown>;
  if (record.algorithm !== "A256GCM" ||
      typeof record.key_id !== "string" ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(record.key_id) ||
      !["active", "rotating"].includes(String(record.status))) {
    throw new AtRestPolicyError();
  }
}
