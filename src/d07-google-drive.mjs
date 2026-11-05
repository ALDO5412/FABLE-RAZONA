import {sealAtRest,openAtRest,requireMasterKey} from './at-rest.js';
// Private, TEST-only D07 v2 provider. Deliberately incompatible with the v1
// bytes_base64/SQLite gateway: native Docs revisions are not blob revisions.
export class DriveStorageError extends Error {
  constructor(code, status = 503) { super(code); this.code = code; this.status = status; }
}
const fail = (code, status) => { throw new DriveStorageError(code, status); };
const json = value => JSON.stringify(value);
const same = (a, b) => json(a) === json(b);
const preserved = ({content, operations, logical_revision, updated_at, ...fields}) => fields;
const utf8 = value => new TextEncoder().encode(value);
async function digest(text) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(text))), n => n.toString(16).padStart(2, '0')).join('');
}
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(id);
// Docs tab IDs include dotted identifiers such as t.0; file/operation IDs remain strict.
export const validDocsTabId = id => typeof id === 'string' && id.length <= 200 && /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(id);

export class GoogleDriveTransport {
  // accessToken must refresh/revoke through the private OAuth credential store.
  // No caller-selected hosts; redirects must never receive bearer credentials.
  constructor({accessToken, fetcher = (url, options) => fetch(url, options), timeoutMs = 10000}) {
    this.accessToken = accessToken; this.fetcher = fetcher; this.timeoutMs = timeoutMs;
  }
  async request(api, path, {method = 'GET', body, missing = false} = {}) {
    const origin = api === 'docs' ? 'https://docs.googleapis.com/v1/' : 'https://www.googleapis.com/drive/v3/';
    try {
      const token = await this.accessToken();
      if (!token) fail('GOOGLE_AUTH_REQUIRED', 401);
      const response = await this.fetcher(origin + path, {
        method, redirect: 'manual', signal: AbortSignal.timeout(this.timeoutMs),
        headers: {authorization: `Bearer ${token}`, 'content-type': 'application/json'},
        ...(body === undefined ? {} : {body: json(body)})
      });
      if (missing && response.status === 404) return null;
      if (response.status === 401 || response.status === 403) fail('GOOGLE_ACCESS_DENIED', 403);
      if (response.status === 400 || response.status === 409 || response.status === 412) fail('GOOGLE_CONFLICT', 409);
      if (!response.ok) fail('GOOGLE_UNAVAILABLE');
      const text = await response.text();
      if (utf8(text).length > 2 * 1024 * 1024) fail('GOOGLE_RESPONSE_TOO_LARGE');
      return JSON.parse(text);
    } catch (error) {
      if (error instanceof DriveStorageError) throw error;
      // A transport error can occur after a committed mutation. Never retry it here.
      fail('GOOGLE_RESULT_UNKNOWN');
    }
  }
  doc(id) { return this.request('docs', `documents/${encodeURIComponent(id)}?includeTabsContent=true`); }
  batch(id, body) { return this.request('docs', `documents/${encodeURIComponent(id)}:batchUpdate`, {method: 'POST', body}); }
  metadata(id) { return this.request('drive', `files/${encodeURIComponent(id)}?fields=id,mimeType,trashed,capabilities(canEdit)`); }
  async reserveReceipt() {
    const result = await this.request('drive', 'files/generateIds?count=1&space=drive&type=files');
    if (result.ids?.length !== 1 || !validId(result.ids[0])) fail('INVALID_RECEIPT_ID');
    return result.ids[0];
  }
  receipt(id) { return this.request('drive', `files/${encodeURIComponent(id)}?alt=media`, {missing: true}); }
  async createReceipt(id, receipt) {
    // One multipart create with a preassigned ID. Never PATCH receipt bytes.
    const boundary = 'fable_' + crypto.randomUUID().replaceAll('-', '');
    const metadata = {id, name: 'FABLE-TEST-receipt', mimeType: 'application/json'};
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${json(metadata)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${json(receipt)}\r\n--${boundary}--`;
    try {
      const token = await this.accessToken();
      if (!token) fail('GOOGLE_AUTH_REQUIRED', 401);
      const response = await this.fetcher('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(this.timeoutMs),
        headers: {authorization: `Bearer ${token}`, 'content-type': `multipart/related; boundary=${boundary}`}, body
      });
      if (!response.ok) fail('RECEIPT_PENDING');
    } catch { fail('RECEIPT_PENDING'); }
  }
}

export class GoogleDriveMemoryStorage {
  kind = 'GOOGLE_DRIVE';
  contractVersion = 2;
  constructor({transport, binding, receiptKey, encryptionKey, now = () => new Date().toISOString()}) {
    // binding is resolved by trusted Access/D06/ACL code, never request JSON.
    if (!((binding?.case_id?.startsWith('TEST-') && binding?.state_id?.startsWith('TEST-')) ||
          (binding?.case_id === 'FABLE-TEST-PROD-2026' && binding?.state_id === 'FABLE-TEST-STATE-2026')) ||
        !validId(binding.file_id) || !validDocsTabId(binding.tab_id) || !binding.actor_sub || !receiptKey) fail('INVALID_TEST_BINDING', 403);
    this.transport = transport; this.binding = Object.freeze(Object.fromEntries(['case_id','state_id','file_id','tab_id','actor_sub'].map(field => [field,binding[field]])));
    try { requireMasterKey(encryptionKey); } catch { fail('MEMORY_ENCRYPTION_REQUIRED'); }
    this.encryptionKey = encryptionKey;
    this.receiptKey = receiptKey; this.now = now;
  }
  encryptionContext() { const b=this.binding; return ['D07_GOOGLE_DOCS_V2',b.case_id,b.state_id,b.file_id,b.tab_id].join(':'); }
  async encrypt(state) { try { return await sealAtRest(state,this.encryptionKey,this.encryptionContext()); } catch { fail('MEMORY_ENCRYPTION_FAILED'); } }
  async decrypt(text) { try { return await openAtRest(text,this.encryptionKey,this.encryptionContext()); } catch { fail('MEMORY_DECRYPTION_FAILED'); } }
  async sign(payload) {
    const signature = await crypto.subtle.sign('HMAC', this.receiptKey, utf8(json(payload)));
    return {payload, signature: Array.from(new Uint8Array(signature), n => n.toString(16).padStart(2, '0')).join('')};
  }
  async verify(receipt) {
    if (!receipt?.payload || !/^[a-f0-9]{64}$/.test(receipt.signature || '')) fail('INVALID_RECEIPT');
    const signature = Uint8Array.from(receipt.signature.match(/../g), n => parseInt(n, 16));
    if (!await crypto.subtle.verify('HMAC', this.receiptKey, signature, utf8(json(receipt.payload)))) fail('INVALID_RECEIPT');
  }
  intentPayload(state) {
    // Authenticate the complete intended state before CAS. A mutable Doc ledger
    // must never supply its own integrity evidence during missing-receipt recovery.
    const last = state.operations.at(-1);
    const {intent_signature, ...unsignedOperation} = last;
    const {case_id, state_id, file_id, tab_id} = this.binding;
    return {purpose: 'FABLE_D07_WRITE_INTENT_V1', case_id, state_id, file_id, tab_id,
      actor_sub: last.actor_sub,
      state: {...state, operations: [...state.operations.slice(0, -1), unsignedOperation]}};
  }
  async snapshot() {
    const b = this.binding;
    const meta = await this.transport.metadata(b.file_id);
    if (meta.id !== b.file_id || meta.mimeType !== 'application/vnd.google-apps.document' || meta.trashed || meta.capabilities?.canEdit !== true) fail('DRIVE_IDENTITY_OR_PERMISSION');
    const doc = await this.transport.doc(b.file_id);
    if (doc.documentId !== b.file_id || !doc.revisionId || doc.tabs?.length !== 1) fail('INCOMPLETE_DOC');
    const tab = doc.tabs[0];
    if (tab.tabProperties?.tabId !== b.tab_id || tab.childTabs?.length) fail('UNEXPECTED_TAB');
    const parts = tab.documentTab?.body?.content;
    if (!Array.isArray(parts)) fail('INCOMPLETE_DOC');
    let text = '', cursor = 1;
    for (const part of parts) {
      if (part.sectionBreak && (part.startIndex ?? 0) === 0 && part.endIndex === 1) continue;
      if (!part.paragraph || !Array.isArray(part.paragraph.elements)) fail('UNEXPECTED_DOC_CONTENT');
      for (const element of part.paragraph.elements) {
        if (!element.textRun || element.startIndex !== cursor || element.endIndex !== cursor + element.textRun.content?.length || Object.keys(element).some(k => !['startIndex', 'endIndex', 'textRun'].includes(k))) fail('UNEXPECTED_DOC_CONTENT');
        text += element.textRun.content; cursor = element.endIndex;
      }
    }
    if (!text.endsWith('\n')) fail('INCOMPLETE_DOC');
    // Detect legacy plaintext only to quarantine it. Never expose or migrate its contents.
    const stored = text.slice(0,-1);
    let legacy = false;
    try {
      const header = JSON.parse(stored);
      legacy = header !== null && typeof header === 'object' &&
        header.schema_version === 2 && typeof header.case_id === 'string' &&
        typeof header.state_id === 'string' && Array.isArray(header.operations) &&
        Object.hasOwn(header, 'content');
    } catch { /* Ciphertext envelopes are JSON; malformed input is rejected by decrypt. */ }
    if (legacy) fail('LEGACY_PLAINTEXT_DOC', 409);
    const state = await this.decrypt(stored);
    if (state.schema_version !== 2 || state.case_id !== b.case_id || state.state_id !== b.state_id ||
        !Number.isSafeInteger(state.logical_revision) || state.logical_revision < 0 || !state.created_at ||
        !Array.isArray(state.operations) || !state.content || typeof state.content !== 'object') fail('STATE_IDENTITY');
    const ids = state.operations.map(op => op.operation_id);
    if (new Set(ids).size !== ids.length) fail('AMBIGUOUS_OPERATIONS');
    if (state.logical_revision !== state.operations.length || state.operations.some((op, i) =>
        !validId(op.operation_id) || !validId(op.receipt_file_id) || op.logical_revision !== i + 1 ||
        !/^[a-f0-9]{64}$/.test(op.request_sha256) || !/^[a-f0-9]{64}$/.test(op.content_sha256) ||
        !/^[a-f0-9]{64}$/.test(op.preserved_fields_sha256 || '') || !op.actor_sub || !op.native_revision_before || !op.saved_at)) fail('INVALID_LEDGER');
    return {state, native_revision: doc.revisionId, text, snapshot_sha256: await digest(text),
      snapshot_representation: 'DOCS_SINGLE_TAB_TEXT_UTF8_V1', file_id: b.file_id, tab_id: b.tab_id, readback_at: this.now()};
  }
  async receipt(op) {
    const receipt = await this.transport.receipt(op.receipt_file_id);
    if (!receipt) return null;
    await this.verify(receipt);
    const p = receipt.payload, b = this.binding;
    if (p.operation_id !== op.operation_id || p.request_sha256 !== op.request_sha256 ||
        p.case_id !== b.case_id || p.state_id !== b.state_id || p.file_id !== b.file_id ||
        p.receipt_file_id !== op.receipt_file_id || p.actor_sub !== op.actor_sub ||
        p.preserved_fields_sha256 !== op.preserved_fields_sha256 || p.logical_revision !== op.logical_revision || p.content_sha256 !== op.content_sha256 ||
        p.tab_id !== b.tab_id || p.schema_version !== 2 || p.storage_kind !== 'GOOGLE_DRIVE' || p.saved_at !== op.saved_at ||
        p.snapshot_representation !== 'DOCS_SINGLE_TAB_TEXT_UTF8_V1' || !p.native_revision_after ||
        !/^[a-f0-9]{64}$/.test(p.snapshot_sha256 || '') || !p.readback_at || p.preserved_fields !== true ||
        p.native_revision_before !== op.native_revision_before || p.status !== 'PASS_READBACK') fail('RECEIPT_BINDING');
    return receipt;
  }
  async read() {
    const snapshot = await this.snapshot();
    for (const op of snapshot.state.operations) {
      const receipt = await this.receipt(op);
      if (!receipt) fail('RECEIPT_PENDING');
      if (op === snapshot.state.operations.at(-1) && receipt.payload.snapshot_sha256 !== snapshot.snapshot_sha256) fail('UNATTESTED_STATE');
    }
    return snapshot; // Fresh native revision is evidence of this read, not a historical receipt revision.
  }
  async finish(snapshot, op) {
    const existing = await this.receipt(op);
    // A replay of the latest operation must not attest an externally modified Doc.
    // Historical receipts remain valid independently of later authorized writes.
    if (existing) {
      if (snapshot.state.operations.at(-1)?.operation_id === op.operation_id &&
          existing.payload.snapshot_sha256 !== snapshot.snapshot_sha256) fail('UNATTESTED_STATE');
      return existing;
    }
    if (snapshot.state.operations.at(-1)?.operation_id !== op.operation_id ||
        snapshot.state.logical_revision !== op.logical_revision ||
        await digest(json(snapshot.state.content)) !== op.content_sha256 ||
        await digest(json(preserved(snapshot.state))) !== op.preserved_fields_sha256) fail('RECONCILIATION_REQUIRED');
    // Legacy completed operations remain readable through their signed receipts.
    // A legacy pending operation lacks a trusted write intent: quarantine it.
    if (!op.intent_signature) fail('RECONCILIATION_REQUIRED');
    try { await this.verify({payload: this.intentPayload(snapshot.state), signature: op.intent_signature}); }
    catch { fail('INVALID_WRITE_INTENT'); }
    const receipt = await this.sign({schema_version: 2, storage_kind: 'GOOGLE_DRIVE', ...this.binding, ...op,
      native_revision_after: snapshot.native_revision, saved_at: op.saved_at,
      readback_at: snapshot.readback_at, snapshot_sha256: snapshot.snapshot_sha256,
      snapshot_representation: snapshot.snapshot_representation, preserved_fields: true, status: 'PASS_READBACK'});
    try { await this.transport.createReceipt(op.receipt_file_id, receipt); }
    catch { /* Reconcile lost responses using the same canonical file ID. */ }
    const readback = await this.receipt(op);
    if (!readback || !same(readback, receipt)) fail('RECEIPT_PENDING');
    return readback;
  }
  async write({operation_id, expected_native_revision, expected_logical_revision, content}) {
    if (!validId(operation_id) || !expected_native_revision || !Number.isSafeInteger(expected_logical_revision) ||
        !content || typeof content !== 'object' || Array.isArray(content)) fail('INVALID_WRITE', 400);
    const contentText = json(content);
    if (utf8(contentText).length > 65536) fail('STATE_TOO_LARGE', 413);
    const request_sha256 = await digest(json({binding: this.binding, operation_id, expected_native_revision, expected_logical_revision, content}));
    const before = await this.snapshot();
    const old = before.state.operations.find(op => op.operation_id === operation_id);
    if (old) {
      if (old.request_sha256 !== request_sha256) fail('OPERATION_CONFLICT', 409);
      return this.finish(before, old);
    }
    for (const op of before.state.operations) {
      const receipt = await this.receipt(op);
      if (!receipt) fail('RECEIPT_PENDING');
      if (op === before.state.operations.at(-1) && receipt.payload.snapshot_sha256 !== before.snapshot_sha256) fail('UNATTESTED_STATE');
    }
    if (before.native_revision !== expected_native_revision || before.state.logical_revision !== expected_logical_revision) fail('REVISION_CONFLICT', 409);
    const op = {operation_id, request_sha256, receipt_file_id: await this.transport.reserveReceipt(),
      actor_sub: this.binding.actor_sub, logical_revision: before.state.logical_revision + 1,
      preserved_fields_sha256: await digest(json(preserved(before.state))),
      native_revision_before: before.native_revision, content_sha256: await digest(contentText), saved_at: this.now()};
    const next = {...before.state, content: JSON.parse(contentText), logical_revision: op.logical_revision,
      updated_at: op.saved_at, operations: [...before.state.operations, op]};
    op.intent_signature = (await this.sign(this.intentPayload(next))).signature;
    const text = await this.encrypt(next);
    if (utf8(text).length > 262144) fail('LEDGER_FULL', 413);
    // Docs offsets count UTF-16 code units; preserve the document's final newline.
    const endIndex = before.text.length; // content begins at index 1
    const requests = [];
    if (endIndex > 1) requests.push({deleteContentRange: {range: {tabId: this.binding.tab_id, startIndex: 1, endIndex}}});
    requests.push({insertText: {location: {tabId: this.binding.tab_id, index: 1}, text}});
    await this.transport.batch(this.binding.file_id, {writeControl: {requiredRevisionId: before.native_revision}, requests});
    const after = await this.snapshot();
    if (!same(after.state, next) || after.native_revision === before.native_revision) fail('STATE_READBACK_MISMATCH');
    return this.finish(after, op);
  }
}
