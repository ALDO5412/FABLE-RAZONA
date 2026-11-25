# Unified memory contract (synthetic candidate)
Status: VALIDATION_PENDING; READY_FOR_CASES=false.
One physical D1 store: heads, immutable encrypted operations, grants and audit. Three disjoint logical SQL views classify state IDs: TEST-SEM-* semantic, TEST-EPI-* episodic, all remaining synthetic IDs operational (including legacy fixtures). No second write path.
GET /v2/memory?case_id=TEST-CASE-0001 returns bounded context of up to 100 revision-pinned records through Access and D06. Each record is decrypted and authenticated by the canonical service and audited. No partial response on failure. This is not a globally atomic snapshot across concurrent writes.
POST and historical GET retain the existing contract. Classification is bound to state_id in authenticated receipts. This is typed categorization and retrieval, not semantic similarity search or automatic conversation integration.
No legacy removal before inventory and parity. No remote deployment authorized. Fresh isolated synthetic schema only; migration and rollback for existing databases are not yet accredited.
