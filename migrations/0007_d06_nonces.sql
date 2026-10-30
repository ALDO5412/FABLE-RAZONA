-- Global atomic replay protection. Only digests and expiration are stored; no identity/token.
CREATE TABLE d06_nonces (
 nonce_hash TEXT PRIMARY KEY NOT NULL CHECK(length(nonce_hash)=64 AND nonce_hash NOT GLOB '*[^a-f0-9]*'),
 expires_at REAL NOT NULL CHECK(expires_at>0)
);
