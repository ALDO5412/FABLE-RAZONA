// src/version.ts
var WORKER_VERSION = "4.3.2-rc.1";

// node_modules/jose/dist/browser/runtime/webcrypto.js
var webcrypto_default = crypto;
var isCryptoKey = (key) => key instanceof CryptoKey;

// node_modules/jose/dist/browser/lib/buffer_utils.js
var encoder = new TextEncoder();
var decoder = new TextDecoder();
var MAX_INT32 = 2 ** 32;
function concat(...buffers) {
  const size = buffers.reduce((acc, { length }) => acc + length, 0);
  const buf = new Uint8Array(size);
  let i = 0;
  for (const buffer of buffers) {
    buf.set(buffer, i);
    i += buffer.length;
  }
  return buf;
}

// node_modules/jose/dist/browser/runtime/base64url.js
var decodeBase64 = (encoded) => {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};
var decode = (input) => {
  let encoded = input;
  if (encoded instanceof Uint8Array) {
    encoded = decoder.decode(encoded);
  }
  encoded = encoded.replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
  try {
    return decodeBase64(encoded);
  } catch {
    throw new TypeError("The input to be decoded is not correctly encoded.");
  }
};

// node_modules/jose/dist/browser/util/errors.js
var JOSEError = class extends Error {
  constructor(message2, options) {
    super(message2, options);
    this.code = "ERR_JOSE_GENERIC";
    this.name = this.constructor.name;
    Error.captureStackTrace?.(this, this.constructor);
  }
};
JOSEError.code = "ERR_JOSE_GENERIC";
var JWTClaimValidationFailed = class extends JOSEError {
  constructor(message2, payload, claim = "unspecified", reason = "unspecified") {
    super(message2, { cause: { claim, reason, payload } });
    this.code = "ERR_JWT_CLAIM_VALIDATION_FAILED";
    this.claim = claim;
    this.reason = reason;
    this.payload = payload;
  }
};
JWTClaimValidationFailed.code = "ERR_JWT_CLAIM_VALIDATION_FAILED";
var JWTExpired = class extends JOSEError {
  constructor(message2, payload, claim = "unspecified", reason = "unspecified") {
    super(message2, { cause: { claim, reason, payload } });
    this.code = "ERR_JWT_EXPIRED";
    this.claim = claim;
    this.reason = reason;
    this.payload = payload;
  }
};
JWTExpired.code = "ERR_JWT_EXPIRED";
var JOSEAlgNotAllowed = class extends JOSEError {
  constructor() {
    super(...arguments);
    this.code = "ERR_JOSE_ALG_NOT_ALLOWED";
  }
};
JOSEAlgNotAllowed.code = "ERR_JOSE_ALG_NOT_ALLOWED";
var JOSENotSupported = class extends JOSEError {
  constructor() {
    super(...arguments);
    this.code = "ERR_JOSE_NOT_SUPPORTED";
  }
};
JOSENotSupported.code = "ERR_JOSE_NOT_SUPPORTED";
var JWEDecryptionFailed = class extends JOSEError {
  constructor(message2 = "decryption operation failed", options) {
    super(message2, options);
    this.code = "ERR_JWE_DECRYPTION_FAILED";
  }
};
JWEDecryptionFailed.code = "ERR_JWE_DECRYPTION_FAILED";
var JWEInvalid = class extends JOSEError {
  constructor() {
    super(...arguments);
    this.code = "ERR_JWE_INVALID";
  }
};
JWEInvalid.code = "ERR_JWE_INVALID";
var JWSInvalid = class extends JOSEError {
  constructor() {
    super(...arguments);
    this.code = "ERR_JWS_INVALID";
  }
};
JWSInvalid.code = "ERR_JWS_INVALID";
var JWTInvalid = class extends JOSEError {
  constructor() {
    super(...arguments);
    this.code = "ERR_JWT_INVALID";
  }
};
JWTInvalid.code = "ERR_JWT_INVALID";
var JWKInvalid = class extends JOSEError {
  constructor() {
    super(...arguments);
    this.code = "ERR_JWK_INVALID";
  }
};
JWKInvalid.code = "ERR_JWK_INVALID";
var JWKSInvalid = class extends JOSEError {
  constructor() {
    super(...arguments);
    this.code = "ERR_JWKS_INVALID";
  }
};
JWKSInvalid.code = "ERR_JWKS_INVALID";
var JWKSNoMatchingKey = class extends JOSEError {
  constructor(message2 = "no applicable key found in the JSON Web Key Set", options) {
    super(message2, options);
    this.code = "ERR_JWKS_NO_MATCHING_KEY";
  }
};
JWKSNoMatchingKey.code = "ERR_JWKS_NO_MATCHING_KEY";
var JWKSMultipleMatchingKeys = class extends JOSEError {
  constructor(message2 = "multiple matching keys found in the JSON Web Key Set", options) {
    super(message2, options);
    this.code = "ERR_JWKS_MULTIPLE_MATCHING_KEYS";
  }
};
JWKSMultipleMatchingKeys.code = "ERR_JWKS_MULTIPLE_MATCHING_KEYS";
var JWKSTimeout = class extends JOSEError {
  constructor(message2 = "request timed out", options) {
    super(message2, options);
    this.code = "ERR_JWKS_TIMEOUT";
  }
};
JWKSTimeout.code = "ERR_JWKS_TIMEOUT";
var JWSSignatureVerificationFailed = class extends JOSEError {
  constructor(message2 = "signature verification failed", options) {
    super(message2, options);
    this.code = "ERR_JWS_SIGNATURE_VERIFICATION_FAILED";
  }
};
JWSSignatureVerificationFailed.code = "ERR_JWS_SIGNATURE_VERIFICATION_FAILED";

// node_modules/jose/dist/browser/lib/crypto_key.js
function unusable(name, prop = "algorithm.name") {
  return new TypeError(`CryptoKey does not support this operation, its ${prop} must be ${name}`);
}
function isAlgorithm(algorithm, name) {
  return algorithm.name === name;
}
function getHashLength(hash) {
  return parseInt(hash.name.slice(4), 10);
}
function getNamedCurve(alg) {
  switch (alg) {
    case "ES256":
      return "P-256";
    case "ES384":
      return "P-384";
    case "ES512":
      return "P-521";
    default:
      throw new Error("unreachable");
  }
}
function checkUsage(key, usages) {
  if (usages.length && !usages.some((expected) => key.usages.includes(expected))) {
    let msg = "CryptoKey does not support this operation, its usages must include ";
    if (usages.length > 2) {
      const last = usages.pop();
      msg += `one of ${usages.join(", ")}, or ${last}.`;
    } else if (usages.length === 2) {
      msg += `one of ${usages[0]} or ${usages[1]}.`;
    } else {
      msg += `${usages[0]}.`;
    }
    throw new TypeError(msg);
  }
}
function checkSigCryptoKey(key, alg, ...usages) {
  switch (alg) {
    case "HS256":
    case "HS384":
    case "HS512": {
      if (!isAlgorithm(key.algorithm, "HMAC"))
        throw unusable("HMAC");
      const expected = parseInt(alg.slice(2), 10);
      const actual = getHashLength(key.algorithm.hash);
      if (actual !== expected)
        throw unusable(`SHA-${expected}`, "algorithm.hash");
      break;
    }
    case "RS256":
    case "RS384":
    case "RS512": {
      if (!isAlgorithm(key.algorithm, "RSASSA-PKCS1-v1_5"))
        throw unusable("RSASSA-PKCS1-v1_5");
      const expected = parseInt(alg.slice(2), 10);
      const actual = getHashLength(key.algorithm.hash);
      if (actual !== expected)
        throw unusable(`SHA-${expected}`, "algorithm.hash");
      break;
    }
    case "PS256":
    case "PS384":
    case "PS512": {
      if (!isAlgorithm(key.algorithm, "RSA-PSS"))
        throw unusable("RSA-PSS");
      const expected = parseInt(alg.slice(2), 10);
      const actual = getHashLength(key.algorithm.hash);
      if (actual !== expected)
        throw unusable(`SHA-${expected}`, "algorithm.hash");
      break;
    }
    case "EdDSA": {
      if (key.algorithm.name !== "Ed25519" && key.algorithm.name !== "Ed448") {
        throw unusable("Ed25519 or Ed448");
      }
      break;
    }
    case "Ed25519": {
      if (!isAlgorithm(key.algorithm, "Ed25519"))
        throw unusable("Ed25519");
      break;
    }
    case "ES256":
    case "ES384":
    case "ES512": {
      if (!isAlgorithm(key.algorithm, "ECDSA"))
        throw unusable("ECDSA");
      const expected = getNamedCurve(alg);
      const actual = key.algorithm.namedCurve;
      if (actual !== expected)
        throw unusable(expected, "algorithm.namedCurve");
      break;
    }
    default:
      throw new TypeError("CryptoKey does not support this operation");
  }
  checkUsage(key, usages);
}

// node_modules/jose/dist/browser/lib/invalid_key_input.js
function message(msg, actual, ...types2) {
  types2 = types2.filter(Boolean);
  if (types2.length > 2) {
    const last = types2.pop();
    msg += `one of type ${types2.join(", ")}, or ${last}.`;
  } else if (types2.length === 2) {
    msg += `one of type ${types2[0]} or ${types2[1]}.`;
  } else {
    msg += `of type ${types2[0]}.`;
  }
  if (actual == null) {
    msg += ` Received ${actual}`;
  } else if (typeof actual === "function" && actual.name) {
    msg += ` Received function ${actual.name}`;
  } else if (typeof actual === "object" && actual != null) {
    if (actual.constructor?.name) {
      msg += ` Received an instance of ${actual.constructor.name}`;
    }
  }
  return msg;
}
var invalid_key_input_default = (actual, ...types2) => {
  return message("Key must be ", actual, ...types2);
};
function withAlg(alg, actual, ...types2) {
  return message(`Key for the ${alg} algorithm must be `, actual, ...types2);
}

// node_modules/jose/dist/browser/runtime/is_key_like.js
var is_key_like_default = (key) => {
  if (isCryptoKey(key)) {
    return true;
  }
  return key?.[Symbol.toStringTag] === "KeyObject";
};
var types = ["CryptoKey"];

// node_modules/jose/dist/browser/lib/is_disjoint.js
var isDisjoint = (...headers2) => {
  const sources = headers2.filter(Boolean);
  if (sources.length === 0 || sources.length === 1) {
    return true;
  }
  let acc;
  for (const header of sources) {
    const parameters = Object.keys(header);
    if (!acc || acc.size === 0) {
      acc = new Set(parameters);
      continue;
    }
    for (const parameter of parameters) {
      if (acc.has(parameter)) {
        return false;
      }
      acc.add(parameter);
    }
  }
  return true;
};
var is_disjoint_default = isDisjoint;

// node_modules/jose/dist/browser/lib/is_object.js
function isObjectLike(value) {
  return typeof value === "object" && value !== null;
}
function isObject(input) {
  if (!isObjectLike(input) || Object.prototype.toString.call(input) !== "[object Object]") {
    return false;
  }
  if (Object.getPrototypeOf(input) === null) {
    return true;
  }
  let proto = input;
  while (Object.getPrototypeOf(proto) !== null) {
    proto = Object.getPrototypeOf(proto);
  }
  return Object.getPrototypeOf(input) === proto;
}

// node_modules/jose/dist/browser/runtime/check_key_length.js
var check_key_length_default = (alg, key) => {
  if (alg.startsWith("RS") || alg.startsWith("PS")) {
    const { modulusLength } = key.algorithm;
    if (typeof modulusLength !== "number" || modulusLength < 2048) {
      throw new TypeError(`${alg} requires key modulusLength to be 2048 bits or larger`);
    }
  }
};

// node_modules/jose/dist/browser/lib/is_jwk.js
function isJWK(key) {
  return isObject(key) && typeof key.kty === "string";
}
function isPrivateJWK(key) {
  return key.kty !== "oct" && typeof key.d === "string";
}
function isPublicJWK(key) {
  return key.kty !== "oct" && typeof key.d === "undefined";
}
function isSecretJWK(key) {
  return isJWK(key) && key.kty === "oct" && typeof key.k === "string";
}

// node_modules/jose/dist/browser/runtime/jwk_to_key.js
function subtleMapping(jwk) {
  let algorithm;
  let keyUsages;
  switch (jwk.kty) {
    case "RSA": {
      switch (jwk.alg) {
        case "PS256":
        case "PS384":
        case "PS512":
          algorithm = { name: "RSA-PSS", hash: `SHA-${jwk.alg.slice(-3)}` };
          keyUsages = jwk.d ? ["sign"] : ["verify"];
          break;
        case "RS256":
        case "RS384":
        case "RS512":
          algorithm = { name: "RSASSA-PKCS1-v1_5", hash: `SHA-${jwk.alg.slice(-3)}` };
          keyUsages = jwk.d ? ["sign"] : ["verify"];
          break;
        case "RSA-OAEP":
        case "RSA-OAEP-256":
        case "RSA-OAEP-384":
        case "RSA-OAEP-512":
          algorithm = {
            name: "RSA-OAEP",
            hash: `SHA-${parseInt(jwk.alg.slice(-3), 10) || 1}`
          };
          keyUsages = jwk.d ? ["decrypt", "unwrapKey"] : ["encrypt", "wrapKey"];
          break;
        default:
          throw new JOSENotSupported('Invalid or unsupported JWK "alg" (Algorithm) Parameter value');
      }
      break;
    }
    case "EC": {
      switch (jwk.alg) {
        case "ES256":
          algorithm = { name: "ECDSA", namedCurve: "P-256" };
          keyUsages = jwk.d ? ["sign"] : ["verify"];
          break;
        case "ES384":
          algorithm = { name: "ECDSA", namedCurve: "P-384" };
          keyUsages = jwk.d ? ["sign"] : ["verify"];
          break;
        case "ES512":
          algorithm = { name: "ECDSA", namedCurve: "P-521" };
          keyUsages = jwk.d ? ["sign"] : ["verify"];
          break;
        case "ECDH-ES":
        case "ECDH-ES+A128KW":
        case "ECDH-ES+A192KW":
        case "ECDH-ES+A256KW":
          algorithm = { name: "ECDH", namedCurve: jwk.crv };
          keyUsages = jwk.d ? ["deriveBits"] : [];
          break;
        default:
          throw new JOSENotSupported('Invalid or unsupported JWK "alg" (Algorithm) Parameter value');
      }
      break;
    }
    case "OKP": {
      switch (jwk.alg) {
        case "Ed25519":
          algorithm = { name: "Ed25519" };
          keyUsages = jwk.d ? ["sign"] : ["verify"];
          break;
        case "EdDSA":
          algorithm = { name: jwk.crv };
          keyUsages = jwk.d ? ["sign"] : ["verify"];
          break;
        case "ECDH-ES":
        case "ECDH-ES+A128KW":
        case "ECDH-ES+A192KW":
        case "ECDH-ES+A256KW":
          algorithm = { name: jwk.crv };
          keyUsages = jwk.d ? ["deriveBits"] : [];
          break;
        default:
          throw new JOSENotSupported('Invalid or unsupported JWK "alg" (Algorithm) Parameter value');
      }
      break;
    }
    default:
      throw new JOSENotSupported('Invalid or unsupported JWK "kty" (Key Type) Parameter value');
  }
  return { algorithm, keyUsages };
}
var parse = async (jwk) => {
  if (!jwk.alg) {
    throw new TypeError('"alg" argument is required when "jwk.alg" is not present');
  }
  const { algorithm, keyUsages } = subtleMapping(jwk);
  const rest = [
    algorithm,
    jwk.ext ?? false,
    jwk.key_ops ?? keyUsages
  ];
  const keyData = { ...jwk };
  delete keyData.alg;
  delete keyData.use;
  return webcrypto_default.subtle.importKey("jwk", keyData, ...rest);
};
var jwk_to_key_default = parse;

// node_modules/jose/dist/browser/runtime/normalize_key.js
var exportKeyValue = (k) => decode(k);
var privCache;
var pubCache;
var isKeyObject = (key) => {
  return key?.[Symbol.toStringTag] === "KeyObject";
};
var importAndCache = async (cache, key, jwk, alg, freeze = false) => {
  let cached = cache.get(key);
  if (cached?.[alg]) {
    return cached[alg];
  }
  const cryptoKey = await jwk_to_key_default({ ...jwk, alg });
  if (freeze)
    Object.freeze(key);
  if (!cached) {
    cache.set(key, { [alg]: cryptoKey });
  } else {
    cached[alg] = cryptoKey;
  }
  return cryptoKey;
};
var normalizePublicKey = (key, alg) => {
  if (isKeyObject(key)) {
    let jwk = key.export({ format: "jwk" });
    delete jwk.d;
    delete jwk.dp;
    delete jwk.dq;
    delete jwk.p;
    delete jwk.q;
    delete jwk.qi;
    if (jwk.k) {
      return exportKeyValue(jwk.k);
    }
    pubCache || (pubCache = /* @__PURE__ */ new WeakMap());
    return importAndCache(pubCache, key, jwk, alg);
  }
  if (isJWK(key)) {
    if (key.k)
      return decode(key.k);
    pubCache || (pubCache = /* @__PURE__ */ new WeakMap());
    const cryptoKey = importAndCache(pubCache, key, key, alg, true);
    return cryptoKey;
  }
  return key;
};
var normalizePrivateKey = (key, alg) => {
  if (isKeyObject(key)) {
    let jwk = key.export({ format: "jwk" });
    if (jwk.k) {
      return exportKeyValue(jwk.k);
    }
    privCache || (privCache = /* @__PURE__ */ new WeakMap());
    return importAndCache(privCache, key, jwk, alg);
  }
  if (isJWK(key)) {
    if (key.k)
      return decode(key.k);
    privCache || (privCache = /* @__PURE__ */ new WeakMap());
    const cryptoKey = importAndCache(privCache, key, key, alg, true);
    return cryptoKey;
  }
  return key;
};
var normalize_key_default = { normalizePublicKey, normalizePrivateKey };

// node_modules/jose/dist/browser/key/import.js
async function importJWK(jwk, alg) {
  if (!isObject(jwk)) {
    throw new TypeError("JWK must be an object");
  }
  alg || (alg = jwk.alg);
  switch (jwk.kty) {
    case "oct":
      if (typeof jwk.k !== "string" || !jwk.k) {
        throw new TypeError('missing "k" (Key Value) Parameter value');
      }
      return decode(jwk.k);
    case "RSA":
      if ("oth" in jwk && jwk.oth !== void 0) {
        throw new JOSENotSupported('RSA JWK "oth" (Other Primes Info) Parameter value is not supported');
      }
    case "EC":
    case "OKP":
      return jwk_to_key_default({ ...jwk, alg });
    default:
      throw new JOSENotSupported('Unsupported "kty" (Key Type) Parameter value');
  }
}

// node_modules/jose/dist/browser/lib/check_key_type.js
var tag = (key) => key?.[Symbol.toStringTag];
var jwkMatchesOp = (alg, key, usage) => {
  if (key.use !== void 0 && key.use !== "sig") {
    throw new TypeError("Invalid key for this operation, when present its use must be sig");
  }
  if (key.key_ops !== void 0 && key.key_ops.includes?.(usage) !== true) {
    throw new TypeError(`Invalid key for this operation, when present its key_ops must include ${usage}`);
  }
  if (key.alg !== void 0 && key.alg !== alg) {
    throw new TypeError(`Invalid key for this operation, when present its alg must be ${alg}`);
  }
  return true;
};
var symmetricTypeCheck = (alg, key, usage, allowJwk) => {
  if (key instanceof Uint8Array)
    return;
  if (allowJwk && isJWK(key)) {
    if (isSecretJWK(key) && jwkMatchesOp(alg, key, usage))
      return;
    throw new TypeError(`JSON Web Key for symmetric algorithms must have JWK "kty" (Key Type) equal to "oct" and the JWK "k" (Key Value) present`);
  }
  if (!is_key_like_default(key)) {
    throw new TypeError(withAlg(alg, key, ...types, "Uint8Array", allowJwk ? "JSON Web Key" : null));
  }
  if (key.type !== "secret") {
    throw new TypeError(`${tag(key)} instances for symmetric algorithms must be of type "secret"`);
  }
};
var asymmetricTypeCheck = (alg, key, usage, allowJwk) => {
  if (allowJwk && isJWK(key)) {
    switch (usage) {
      case "sign":
        if (isPrivateJWK(key) && jwkMatchesOp(alg, key, usage))
          return;
        throw new TypeError(`JSON Web Key for this operation be a private JWK`);
      case "verify":
        if (isPublicJWK(key) && jwkMatchesOp(alg, key, usage))
          return;
        throw new TypeError(`JSON Web Key for this operation be a public JWK`);
    }
  }
  if (!is_key_like_default(key)) {
    throw new TypeError(withAlg(alg, key, ...types, allowJwk ? "JSON Web Key" : null));
  }
  if (key.type === "secret") {
    throw new TypeError(`${tag(key)} instances for asymmetric algorithms must not be of type "secret"`);
  }
  if (usage === "sign" && key.type === "public") {
    throw new TypeError(`${tag(key)} instances for asymmetric algorithm signing must be of type "private"`);
  }
  if (usage === "decrypt" && key.type === "public") {
    throw new TypeError(`${tag(key)} instances for asymmetric algorithm decryption must be of type "private"`);
  }
  if (key.algorithm && usage === "verify" && key.type === "private") {
    throw new TypeError(`${tag(key)} instances for asymmetric algorithm verifying must be of type "public"`);
  }
  if (key.algorithm && usage === "encrypt" && key.type === "private") {
    throw new TypeError(`${tag(key)} instances for asymmetric algorithm encryption must be of type "public"`);
  }
};
function checkKeyType(allowJwk, alg, key, usage) {
  const symmetric = alg.startsWith("HS") || alg === "dir" || alg.startsWith("PBES2") || /^A\d{3}(?:GCM)?KW$/.test(alg);
  if (symmetric) {
    symmetricTypeCheck(alg, key, usage, allowJwk);
  } else {
    asymmetricTypeCheck(alg, key, usage, allowJwk);
  }
}
var check_key_type_default = checkKeyType.bind(void 0, false);
var checkKeyTypeWithJwk = checkKeyType.bind(void 0, true);

// node_modules/jose/dist/browser/lib/validate_crit.js
function validateCrit(Err, recognizedDefault, recognizedOption, protectedHeader, joseHeader) {
  if (joseHeader.crit !== void 0 && protectedHeader?.crit === void 0) {
    throw new Err('"crit" (Critical) Header Parameter MUST be integrity protected');
  }
  if (!protectedHeader || protectedHeader.crit === void 0) {
    return /* @__PURE__ */ new Set();
  }
  if (!Array.isArray(protectedHeader.crit) || protectedHeader.crit.length === 0 || protectedHeader.crit.some((input) => typeof input !== "string" || input.length === 0)) {
    throw new Err('"crit" (Critical) Header Parameter MUST be an array of non-empty strings when present');
  }
  let recognized;
  if (recognizedOption !== void 0) {
    recognized = new Map([...Object.entries(recognizedOption), ...recognizedDefault.entries()]);
  } else {
    recognized = recognizedDefault;
  }
  for (const parameter of protectedHeader.crit) {
    if (!recognized.has(parameter)) {
      throw new JOSENotSupported(`Extension Header Parameter "${parameter}" is not recognized`);
    }
    if (joseHeader[parameter] === void 0) {
      throw new Err(`Extension Header Parameter "${parameter}" is missing`);
    }
    if (recognized.get(parameter) && protectedHeader[parameter] === void 0) {
      throw new Err(`Extension Header Parameter "${parameter}" MUST be integrity protected`);
    }
  }
  return new Set(protectedHeader.crit);
}
var validate_crit_default = validateCrit;

// node_modules/jose/dist/browser/lib/validate_algorithms.js
var validateAlgorithms = (option, algorithms) => {
  if (algorithms !== void 0 && (!Array.isArray(algorithms) || algorithms.some((s) => typeof s !== "string"))) {
    throw new TypeError(`"${option}" option must be an array of strings`);
  }
  if (!algorithms) {
    return void 0;
  }
  return new Set(algorithms);
};
var validate_algorithms_default = validateAlgorithms;

// node_modules/jose/dist/browser/runtime/subtle_dsa.js
function subtleDsa(alg, algorithm) {
  const hash = `SHA-${alg.slice(-3)}`;
  switch (alg) {
    case "HS256":
    case "HS384":
    case "HS512":
      return { hash, name: "HMAC" };
    case "PS256":
    case "PS384":
    case "PS512":
      return { hash, name: "RSA-PSS", saltLength: alg.slice(-3) >> 3 };
    case "RS256":
    case "RS384":
    case "RS512":
      return { hash, name: "RSASSA-PKCS1-v1_5" };
    case "ES256":
    case "ES384":
    case "ES512":
      return { hash, name: "ECDSA", namedCurve: algorithm.namedCurve };
    case "Ed25519":
      return { name: "Ed25519" };
    case "EdDSA":
      return { name: algorithm.name };
    default:
      throw new JOSENotSupported(`alg ${alg} is not supported either by JOSE or your javascript runtime`);
  }
}

// node_modules/jose/dist/browser/runtime/get_sign_verify_key.js
async function getCryptoKey(alg, key, usage) {
  if (usage === "sign") {
    key = await normalize_key_default.normalizePrivateKey(key, alg);
  }
  if (usage === "verify") {
    key = await normalize_key_default.normalizePublicKey(key, alg);
  }
  if (isCryptoKey(key)) {
    checkSigCryptoKey(key, alg, usage);
    return key;
  }
  if (key instanceof Uint8Array) {
    if (!alg.startsWith("HS")) {
      throw new TypeError(invalid_key_input_default(key, ...types));
    }
    return webcrypto_default.subtle.importKey("raw", key, { hash: `SHA-${alg.slice(-3)}`, name: "HMAC" }, false, [usage]);
  }
  throw new TypeError(invalid_key_input_default(key, ...types, "Uint8Array", "JSON Web Key"));
}

// node_modules/jose/dist/browser/runtime/verify.js
var verify = async (alg, key, signature, data) => {
  const cryptoKey = await getCryptoKey(alg, key, "verify");
  check_key_length_default(alg, cryptoKey);
  const algorithm = subtleDsa(alg, cryptoKey.algorithm);
  try {
    return await webcrypto_default.subtle.verify(algorithm, cryptoKey, signature, data);
  } catch {
    return false;
  }
};
var verify_default = verify;

// node_modules/jose/dist/browser/jws/flattened/verify.js
async function flattenedVerify(jws, key, options) {
  if (!isObject(jws)) {
    throw new JWSInvalid("Flattened JWS must be an object");
  }
  if (jws.protected === void 0 && jws.header === void 0) {
    throw new JWSInvalid('Flattened JWS must have either of the "protected" or "header" members');
  }
  if (jws.protected !== void 0 && typeof jws.protected !== "string") {
    throw new JWSInvalid("JWS Protected Header incorrect type");
  }
  if (jws.payload === void 0) {
    throw new JWSInvalid("JWS Payload missing");
  }
  if (typeof jws.signature !== "string") {
    throw new JWSInvalid("JWS Signature missing or incorrect type");
  }
  if (jws.header !== void 0 && !isObject(jws.header)) {
    throw new JWSInvalid("JWS Unprotected Header incorrect type");
  }
  let parsedProt = {};
  if (jws.protected) {
    try {
      const protectedHeader = decode(jws.protected);
      parsedProt = JSON.parse(decoder.decode(protectedHeader));
    } catch {
      throw new JWSInvalid("JWS Protected Header is invalid");
    }
  }
  if (!is_disjoint_default(parsedProt, jws.header)) {
    throw new JWSInvalid("JWS Protected and JWS Unprotected Header Parameter names must be disjoint");
  }
  const joseHeader = {
    ...parsedProt,
    ...jws.header
  };
  const extensions = validate_crit_default(JWSInvalid, /* @__PURE__ */ new Map([["b64", true]]), options?.crit, parsedProt, joseHeader);
  let b642 = true;
  if (extensions.has("b64")) {
    b642 = parsedProt.b64;
    if (typeof b642 !== "boolean") {
      throw new JWSInvalid('The "b64" (base64url-encode payload) Header Parameter must be a boolean');
    }
  }
  const { alg } = joseHeader;
  if (typeof alg !== "string" || !alg) {
    throw new JWSInvalid('JWS "alg" (Algorithm) Header Parameter missing or invalid');
  }
  const algorithms = options && validate_algorithms_default("algorithms", options.algorithms);
  if (algorithms && !algorithms.has(alg)) {
    throw new JOSEAlgNotAllowed('"alg" (Algorithm) Header Parameter value not allowed');
  }
  if (b642) {
    if (typeof jws.payload !== "string") {
      throw new JWSInvalid("JWS Payload must be a string");
    }
  } else if (typeof jws.payload !== "string" && !(jws.payload instanceof Uint8Array)) {
    throw new JWSInvalid("JWS Payload must be a string or an Uint8Array instance");
  }
  let resolvedKey = false;
  if (typeof key === "function") {
    key = await key(parsedProt, jws);
    resolvedKey = true;
    checkKeyTypeWithJwk(alg, key, "verify");
    if (isJWK(key)) {
      key = await importJWK(key, alg);
    }
  } else {
    checkKeyTypeWithJwk(alg, key, "verify");
  }
  const data = concat(encoder.encode(jws.protected ?? ""), encoder.encode("."), typeof jws.payload === "string" ? encoder.encode(jws.payload) : jws.payload);
  let signature;
  try {
    signature = decode(jws.signature);
  } catch {
    throw new JWSInvalid("Failed to base64url decode the signature");
  }
  const verified = await verify_default(alg, key, signature, data);
  if (!verified) {
    throw new JWSSignatureVerificationFailed();
  }
  let payload;
  if (b642) {
    try {
      payload = decode(jws.payload);
    } catch {
      throw new JWSInvalid("Failed to base64url decode the payload");
    }
  } else if (typeof jws.payload === "string") {
    payload = encoder.encode(jws.payload);
  } else {
    payload = jws.payload;
  }
  const result = { payload };
  if (jws.protected !== void 0) {
    result.protectedHeader = parsedProt;
  }
  if (jws.header !== void 0) {
    result.unprotectedHeader = jws.header;
  }
  if (resolvedKey) {
    return { ...result, key };
  }
  return result;
}

// node_modules/jose/dist/browser/jws/compact/verify.js
async function compactVerify(jws, key, options) {
  if (jws instanceof Uint8Array) {
    jws = decoder.decode(jws);
  }
  if (typeof jws !== "string") {
    throw new JWSInvalid("Compact JWS must be a string or Uint8Array");
  }
  const { 0: protectedHeader, 1: payload, 2: signature, length } = jws.split(".");
  if (length !== 3) {
    throw new JWSInvalid("Invalid Compact JWS");
  }
  const verified = await flattenedVerify({ payload, protected: protectedHeader, signature }, key, options);
  const result = { payload: verified.payload, protectedHeader: verified.protectedHeader };
  if (typeof key === "function") {
    return { ...result, key: verified.key };
  }
  return result;
}

// node_modules/jose/dist/browser/lib/epoch.js
var epoch_default = (date) => Math.floor(date.getTime() / 1e3);

// node_modules/jose/dist/browser/lib/secs.js
var minute = 60;
var hour = minute * 60;
var day = hour * 24;
var week = day * 7;
var year = day * 365.25;
var REGEX = /^(\+|\-)? ?(\d+|\d+\.\d+) ?(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|years?|yrs?|y)(?: (ago|from now))?$/i;
var secs_default = (str) => {
  const matched = REGEX.exec(str);
  if (!matched || matched[4] && matched[1]) {
    throw new TypeError("Invalid time period format");
  }
  const value = parseFloat(matched[2]);
  const unit = matched[3].toLowerCase();
  let numericDate;
  switch (unit) {
    case "sec":
    case "secs":
    case "second":
    case "seconds":
    case "s":
      numericDate = Math.round(value);
      break;
    case "minute":
    case "minutes":
    case "min":
    case "mins":
    case "m":
      numericDate = Math.round(value * minute);
      break;
    case "hour":
    case "hours":
    case "hr":
    case "hrs":
    case "h":
      numericDate = Math.round(value * hour);
      break;
    case "day":
    case "days":
    case "d":
      numericDate = Math.round(value * day);
      break;
    case "week":
    case "weeks":
    case "w":
      numericDate = Math.round(value * week);
      break;
    default:
      numericDate = Math.round(value * year);
      break;
  }
  if (matched[1] === "-" || matched[4] === "ago") {
    return -numericDate;
  }
  return numericDate;
};

// node_modules/jose/dist/browser/lib/jwt_claims_set.js
var normalizeTyp = (value) => value.toLowerCase().replace(/^application\//, "");
var checkAudiencePresence = (audPayload, audOption) => {
  if (typeof audPayload === "string") {
    return audOption.includes(audPayload);
  }
  if (Array.isArray(audPayload)) {
    return audOption.some(Set.prototype.has.bind(new Set(audPayload)));
  }
  return false;
};
var jwt_claims_set_default = (protectedHeader, encodedPayload, options = {}) => {
  let payload;
  try {
    payload = JSON.parse(decoder.decode(encodedPayload));
  } catch {
  }
  if (!isObject(payload)) {
    throw new JWTInvalid("JWT Claims Set must be a top-level JSON object");
  }
  const { typ } = options;
  if (typ && (typeof protectedHeader.typ !== "string" || normalizeTyp(protectedHeader.typ) !== normalizeTyp(typ))) {
    throw new JWTClaimValidationFailed('unexpected "typ" JWT header value', payload, "typ", "check_failed");
  }
  const { requiredClaims = [], issuer, subject, audience, maxTokenAge } = options;
  const presenceCheck = [...requiredClaims];
  if (maxTokenAge !== void 0)
    presenceCheck.push("iat");
  if (audience !== void 0)
    presenceCheck.push("aud");
  if (subject !== void 0)
    presenceCheck.push("sub");
  if (issuer !== void 0)
    presenceCheck.push("iss");
  for (const claim of new Set(presenceCheck.reverse())) {
    if (!(claim in payload)) {
      throw new JWTClaimValidationFailed(`missing required "${claim}" claim`, payload, claim, "missing");
    }
  }
  if (issuer && !(Array.isArray(issuer) ? issuer : [issuer]).includes(payload.iss)) {
    throw new JWTClaimValidationFailed('unexpected "iss" claim value', payload, "iss", "check_failed");
  }
  if (subject && payload.sub !== subject) {
    throw new JWTClaimValidationFailed('unexpected "sub" claim value', payload, "sub", "check_failed");
  }
  if (audience && !checkAudiencePresence(payload.aud, typeof audience === "string" ? [audience] : audience)) {
    throw new JWTClaimValidationFailed('unexpected "aud" claim value', payload, "aud", "check_failed");
  }
  let tolerance;
  switch (typeof options.clockTolerance) {
    case "string":
      tolerance = secs_default(options.clockTolerance);
      break;
    case "number":
      tolerance = options.clockTolerance;
      break;
    case "undefined":
      tolerance = 0;
      break;
    default:
      throw new TypeError("Invalid clockTolerance option type");
  }
  const { currentDate } = options;
  const now = epoch_default(currentDate || /* @__PURE__ */ new Date());
  if ((payload.iat !== void 0 || maxTokenAge) && typeof payload.iat !== "number") {
    throw new JWTClaimValidationFailed('"iat" claim must be a number', payload, "iat", "invalid");
  }
  if (payload.nbf !== void 0) {
    if (typeof payload.nbf !== "number") {
      throw new JWTClaimValidationFailed('"nbf" claim must be a number', payload, "nbf", "invalid");
    }
    if (payload.nbf > now + tolerance) {
      throw new JWTClaimValidationFailed('"nbf" claim timestamp check failed', payload, "nbf", "check_failed");
    }
  }
  if (payload.exp !== void 0) {
    if (typeof payload.exp !== "number") {
      throw new JWTClaimValidationFailed('"exp" claim must be a number', payload, "exp", "invalid");
    }
    if (payload.exp <= now - tolerance) {
      throw new JWTExpired('"exp" claim timestamp check failed', payload, "exp", "check_failed");
    }
  }
  if (maxTokenAge) {
    const age = now - payload.iat;
    const max = typeof maxTokenAge === "number" ? maxTokenAge : secs_default(maxTokenAge);
    if (age - tolerance > max) {
      throw new JWTExpired('"iat" claim timestamp check failed (too far in the past)', payload, "iat", "check_failed");
    }
    if (age < 0 - tolerance) {
      throw new JWTClaimValidationFailed('"iat" claim timestamp check failed (it should be in the past)', payload, "iat", "check_failed");
    }
  }
  return payload;
};

// node_modules/jose/dist/browser/jwt/verify.js
async function jwtVerify(jwt, key, options) {
  const verified = await compactVerify(jwt, key, options);
  if (verified.protectedHeader.crit?.includes("b64") && verified.protectedHeader.b64 === false) {
    throw new JWTInvalid("JWTs MUST NOT use unencoded payload");
  }
  const payload = jwt_claims_set_default(verified.protectedHeader, verified.payload, options);
  const result = { payload, protectedHeader: verified.protectedHeader };
  if (typeof key === "function") {
    return { ...result, key: verified.key };
  }
  return result;
}

// node_modules/jose/dist/browser/jwks/local.js
function getKtyFromAlg(alg) {
  switch (typeof alg === "string" && alg.slice(0, 2)) {
    case "RS":
    case "PS":
      return "RSA";
    case "ES":
      return "EC";
    case "Ed":
      return "OKP";
    default:
      throw new JOSENotSupported('Unsupported "alg" value for a JSON Web Key Set');
  }
}
function isJWKSLike(jwks) {
  return jwks && typeof jwks === "object" && Array.isArray(jwks.keys) && jwks.keys.every(isJWKLike);
}
function isJWKLike(key) {
  return isObject(key);
}
function clone(obj) {
  if (typeof structuredClone === "function") {
    return structuredClone(obj);
  }
  return JSON.parse(JSON.stringify(obj));
}
var LocalJWKSet = class {
  constructor(jwks) {
    this._cached = /* @__PURE__ */ new WeakMap();
    if (!isJWKSLike(jwks)) {
      throw new JWKSInvalid("JSON Web Key Set malformed");
    }
    this._jwks = clone(jwks);
  }
  async getKey(protectedHeader, token) {
    const { alg, kid } = { ...protectedHeader, ...token?.header };
    const kty = getKtyFromAlg(alg);
    const candidates = this._jwks.keys.filter((jwk2) => {
      let candidate = kty === jwk2.kty;
      if (candidate && typeof kid === "string") {
        candidate = kid === jwk2.kid;
      }
      if (candidate && typeof jwk2.alg === "string") {
        candidate = alg === jwk2.alg;
      }
      if (candidate && typeof jwk2.use === "string") {
        candidate = jwk2.use === "sig";
      }
      if (candidate && Array.isArray(jwk2.key_ops)) {
        candidate = jwk2.key_ops.includes("verify");
      }
      if (candidate) {
        switch (alg) {
          case "ES256":
            candidate = jwk2.crv === "P-256";
            break;
          case "ES256K":
            candidate = jwk2.crv === "secp256k1";
            break;
          case "ES384":
            candidate = jwk2.crv === "P-384";
            break;
          case "ES512":
            candidate = jwk2.crv === "P-521";
            break;
          case "Ed25519":
            candidate = jwk2.crv === "Ed25519";
            break;
          case "EdDSA":
            candidate = jwk2.crv === "Ed25519" || jwk2.crv === "Ed448";
            break;
        }
      }
      return candidate;
    });
    const { 0: jwk, length } = candidates;
    if (length === 0) {
      throw new JWKSNoMatchingKey();
    }
    if (length !== 1) {
      const error = new JWKSMultipleMatchingKeys();
      const { _cached } = this;
      error[Symbol.asyncIterator] = async function* () {
        for (const jwk2 of candidates) {
          try {
            yield await importWithAlgCache(_cached, jwk2, alg);
          } catch {
          }
        }
      };
      throw error;
    }
    return importWithAlgCache(this._cached, jwk, alg);
  }
};
async function importWithAlgCache(cache, jwk, alg) {
  const cached = cache.get(jwk) || cache.set(jwk, {}).get(jwk);
  if (cached[alg] === void 0) {
    const key = await importJWK({ ...jwk, ext: true }, alg);
    if (key instanceof Uint8Array || key.type !== "public") {
      throw new JWKSInvalid("JSON Web Key Set members must be public keys");
    }
    cached[alg] = key;
  }
  return cached[alg];
}
function createLocalJWKSet(jwks) {
  const set = new LocalJWKSet(jwks);
  const localJWKSet = async (protectedHeader, token) => set.getKey(protectedHeader, token);
  Object.defineProperties(localJWKSet, {
    jwks: {
      value: () => clone(set._jwks),
      enumerable: true,
      configurable: false,
      writable: false
    }
  });
  return localJWKSet;
}

// node_modules/jose/dist/browser/runtime/fetch_jwks.js
var fetchJwks = async (url, timeout, options) => {
  let controller;
  let id;
  let timedOut = false;
  if (typeof AbortController === "function") {
    controller = new AbortController();
    id = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeout);
  }
  const response = await fetch(url.href, {
    signal: controller ? controller.signal : void 0,
    redirect: "manual",
    headers: options.headers
  }).catch((err) => {
    if (timedOut)
      throw new JWKSTimeout();
    throw err;
  });
  if (id !== void 0)
    clearTimeout(id);
  if (response.status !== 200) {
    throw new JOSEError("Expected 200 OK from the JSON Web Key Set HTTP response");
  }
  try {
    return await response.json();
  } catch {
    throw new JOSEError("Failed to parse the JSON Web Key Set HTTP response as JSON");
  }
};
var fetch_jwks_default = fetchJwks;

// node_modules/jose/dist/browser/jwks/remote.js
function isCloudflareWorkers() {
  return typeof WebSocketPair !== "undefined" || typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers" || typeof EdgeRuntime !== "undefined" && EdgeRuntime === "vercel";
}
var USER_AGENT;
if (typeof navigator === "undefined" || !navigator.userAgent?.startsWith?.("Mozilla/5.0 ")) {
  const NAME = "jose";
  const VERSION = "v5.10.0";
  USER_AGENT = `${NAME}/${VERSION}`;
}
var jwksCache = /* @__PURE__ */ Symbol();
function isFreshJwksCache(input, cacheMaxAge) {
  if (typeof input !== "object" || input === null) {
    return false;
  }
  if (!("uat" in input) || typeof input.uat !== "number" || Date.now() - input.uat >= cacheMaxAge) {
    return false;
  }
  if (!("jwks" in input) || !isObject(input.jwks) || !Array.isArray(input.jwks.keys) || !Array.prototype.every.call(input.jwks.keys, isObject)) {
    return false;
  }
  return true;
}
var RemoteJWKSet = class {
  constructor(url, options) {
    if (!(url instanceof URL)) {
      throw new TypeError("url must be an instance of URL");
    }
    this._url = new URL(url.href);
    this._options = { agent: options?.agent, headers: options?.headers };
    this._timeoutDuration = typeof options?.timeoutDuration === "number" ? options?.timeoutDuration : 5e3;
    this._cooldownDuration = typeof options?.cooldownDuration === "number" ? options?.cooldownDuration : 3e4;
    this._cacheMaxAge = typeof options?.cacheMaxAge === "number" ? options?.cacheMaxAge : 6e5;
    if (options?.[jwksCache] !== void 0) {
      this._cache = options?.[jwksCache];
      if (isFreshJwksCache(options?.[jwksCache], this._cacheMaxAge)) {
        this._jwksTimestamp = this._cache.uat;
        this._local = createLocalJWKSet(this._cache.jwks);
      }
    }
  }
  coolingDown() {
    return typeof this._jwksTimestamp === "number" ? Date.now() < this._jwksTimestamp + this._cooldownDuration : false;
  }
  fresh() {
    return typeof this._jwksTimestamp === "number" ? Date.now() < this._jwksTimestamp + this._cacheMaxAge : false;
  }
  async getKey(protectedHeader, token) {
    if (!this._local || !this.fresh()) {
      await this.reload();
    }
    try {
      return await this._local(protectedHeader, token);
    } catch (err) {
      if (err instanceof JWKSNoMatchingKey) {
        if (this.coolingDown() === false) {
          await this.reload();
          return this._local(protectedHeader, token);
        }
      }
      throw err;
    }
  }
  async reload() {
    if (this._pendingFetch && isCloudflareWorkers()) {
      this._pendingFetch = void 0;
    }
    const headers2 = new Headers(this._options.headers);
    if (USER_AGENT && !headers2.has("User-Agent")) {
      headers2.set("User-Agent", USER_AGENT);
      this._options.headers = Object.fromEntries(headers2.entries());
    }
    this._pendingFetch || (this._pendingFetch = fetch_jwks_default(this._url, this._timeoutDuration, this._options).then((json3) => {
      this._local = createLocalJWKSet(json3);
      if (this._cache) {
        this._cache.uat = Date.now();
        this._cache.jwks = json3;
      }
      this._jwksTimestamp = Date.now();
      this._pendingFetch = void 0;
    }).catch((err) => {
      this._pendingFetch = void 0;
      throw err;
    }));
    await this._pendingFetch;
  }
};
function createRemoteJWKSet(url, options) {
  const set = new RemoteJWKSet(url, options);
  const remoteJWKSet = async (protectedHeader, token) => set.getKey(protectedHeader, token);
  Object.defineProperties(remoteJWKSet, {
    coolingDown: {
      get: () => set.coolingDown(),
      enumerable: true,
      configurable: false
    },
    fresh: {
      get: () => set.fresh(),
      enumerable: true,
      configurable: false
    },
    reload: {
      value: () => set.reload(),
      enumerable: true,
      configurable: false,
      writable: false
    },
    reloading: {
      get: () => !!set._pendingFetch,
      enumerable: true,
      configurable: false
    },
    jwks: {
      value: () => set._local?.jwks(),
      enumerable: true,
      configurable: false,
      writable: false
    }
  });
  return remoteJWKSet;
}

// src/project-memory.ts
var PROJECT_MEMORY = Object.freeze({
  schemaVersion: 1,
  version: "2026-10-20.1",
  scope: "PROJECT_CONFIGURATION",
  project: "FABLE RAZONA",
  owner: "Aldo Enrique Flores Puentes",
  role: "Fiscal Instructor",
  language: "es",
  rules: Object.freeze([
    "Acceso exclusivo a aldofloresp@gmail.com, validado en servidor.",
    "No incorporar expedientes reservados en esta etapa.",
    "No modificar otros proyectos.",
    "Separar cada expediente por case_id y state_id; no mezclar sus antecedentes.",
    "Usar [V] verificado, [I] inferido, [S] supuesto y [ND] no determinado.",
    "No reconstruir hechos desde memoria ni inventar fuentes o resultados.",
    "Drive es el repositorio operativo de estados y evidencias de expedientes.",
    "Los actos cr\xEDticos requieren revisi\xF3n y aprobaci\xF3n autenticada del Fiscal.",
    "No guardar claves, declaraciones ni documentos de expedientes en GitHub."
  ]),
  caseMemory: Object.freeze({
    enabled: false,
    status: "NOT_CONNECTED",
    canonicalStore: "GOOGLE_DRIVE",
    reason: "Pendiente integraci\xF3n, aislamiento, concurrencia y verificaci\xF3n de guardado."
  })
});
function memoryStatus() {
  return {
    projectRules: { enabled: true, mode: "VERSIONED_READ_ONLY", version: PROJECT_MEMORY.version },
    caseMemory: PROJECT_MEMORY.caseMemory,
    conversationHistory: { enabled: false, status: "NOT_IMPLEMENTED" }
  };
}

// src/at-rest.js
var enc = new TextEncoder();
var b64 = (b) => {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
};
var unb64 = (s) => {
  if (typeof s !== "string" || s.length > 1048576) throw Error("AT_REST_DENIED");
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};
function rawKey(secret) {
  if (typeof secret !== "string" || !/^[a-fA-F0-9]{64}$/.test(secret)) throw Error("AT_REST_DENIED");
  return Uint8Array.from(secret.match(/../g), (x) => parseInt(x, 16));
}
async function sealAtRest(value, secret, context) {
  try {
    if (typeof context !== "string" || !context || context.length > 1024) throw Error();
    const key = await crypto.subtle.importKey("raw", rawKey(secret), "AES-GCM", false, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = enc.encode(JSON.stringify(value));
    if (plaintext.length > 262144) throw Error();
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode("FABLE:at-rest:v1:" + context), tagLength: 128 }, key, plaintext);
    return JSON.stringify({ v: 1, alg: "A256GCM", iv: b64(iv), data: b64(new Uint8Array(data)) });
  } catch {
    throw Error("AT_REST_DENIED");
  }
}
async function openAtRest(text, secret, context) {
  try {
    if (typeof text !== "string" || text.length > 524288 || typeof context !== "string" || !context || context.length > 1024) throw Error();
    const e = JSON.parse(text);
    if (e.v !== 1 || e.alg !== "A256GCM" || Object.keys(e).sort().join(",") !== "alg,data,iv,v") throw Error();
    const iv = unb64(e.iv), data = unb64(e.data);
    if (iv.length !== 12 || data.length < 16) throw Error();
    const key = await crypto.subtle.importKey("raw", rawKey(secret), "AES-GCM", false, ["decrypt"]);
    const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: enc.encode("FABLE:at-rest:v1:" + context), tagLength: 128 }, key, data);
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw Error("AT_REST_DENIED");
  }
}
async function privateIndex(value, secret, context) {
  try {
    const material = await crypto.subtle.importKey("raw", rawKey(secret), "HKDF", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("FABLE:index:v1"), info: enc.encode(context) }, material, { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign"]);
    return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(value))), (x) => x.toString(16).padStart(2, "0")).join("");
  } catch {
    throw Error("AT_REST_DENIED");
  }
}
function requireMasterKey(secret) {
  rawKey(secret);
}

// src/google-drive.js
var GD_RELEASE = "2026-10-20.6";
var GD_ORIGIN = "https://fable-razona.aldofloresp.workers.dev";
function gdOrigin(env) {
  const origin = env.GOOGLE_OAUTH_ORIGIN || GD_ORIGIN;
  if (![GD_ORIGIN, "https://fable-razona-staging.aldofloresp.workers.dev", "https://fable-razona-prod.aldofloresp.workers.dev"].includes(origin)) throw Error("INVALID_OAUTH_ORIGIN");
  return origin;
}
var GD_SCOPE = "https://www.googleapis.com/auth/drive.file";
var GD_OWNER = "aldofloresp@gmail.com";
var GD_COOKIE = "__Host-fable_google_oauth";
var gdHeaders = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-fable-release": GD_RELEASE,
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; form-action 'self'; frame-ancestors 'none'"
};
function gdJson(value, status = 200, extra = {}) {
  return new Response(JSON.stringify({ release: GD_RELEASE, ...value }), { status, headers: { ...gdHeaders, "content-type": "application/json; charset=utf-8", ...extra } });
}
var GD_FORM_COOKIE = "__Host-fable_drive_form";
var GD_FORM_TTL = 6e5;
function gdCookieValue(request, name) {
  return (request.headers.get("cookie") || "").split(";").map((v) => v.trim()).find((v) => v.startsWith(name + "="))?.slice(name.length + 1);
}
async function gdForm(action, label, notice, env, fields = "") {
  const token = gdB64(new TextEncoder().encode(await gdSeal({
    purpose: "drive-form",
    action,
    nonce: gdRandom(),
    createdAt: Date.now()
  }, env.GOOGLE_CLIENT_SECRET)));
  const html = '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FABLE RAZONA \u2014 Drive</title><main><h1>FABLE RAZONA</h1><h2>Conexi\xF3n con Google Drive</h2><p>' + notice + '</p><form method="post" action="' + action + '"><input type="hidden" name="_csrf" value="' + token + '">' + fields + '<button type="submit">' + label + '</button></form><p><a href="/">Volver al inicio</a></p><small>Versi\xF3n ' + GD_RELEASE + "</small></main></html>";
  return new Response(html, { headers: {
    ...gdHeaders,
    "referrer-policy": "same-origin",
    "content-type": "text/html; charset=utf-8",
    "content-security-policy": action === "/oauth/google/start" ? "default-src 'none'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'" : gdHeaders["content-security-policy"],
    "set-cookie": GD_FORM_COOKIE + "=" + token + "; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=600"
  } });
}
async function gdValidateForm(request, env, action) {
  const origin = request.headers.get("origin");
  if (origin && origin !== "null" && origin !== gdOrigin(env) || request.headers.get("sec-fetch-site") === "cross-site")
    return { status: 403, error: "ORIGIN_MISMATCH" };
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/x-www-form-urlencoded"))
    return { status: 400, error: "FORM_REQUIRED" };
  if (Number(request.headers.get("content-length") || 0) > 4096) return { status: 413, error: "FORM_TOO_LARGE" };
  const reader = request.body?.getReader(), chunks = [];
  let length = 0;
  if (reader) {
    for (; ; ) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > 4096) {
        await reader.cancel();
        return { status: 413, error: "FORM_TOO_LARGE" };
      }
      chunks.push(part.value);
    }
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  const params = new URLSearchParams(new TextDecoder().decode(bytes));
  const allowedFields = action === "/api/drive/review-state" ? ["_csrf", "case_id", "state_id", "file_id"] : ["_csrf"];
  if ([...params.keys()].some((key) => !allowedFields.includes(key)) || allowedFields.some((key) => params.getAll(key).length > 1))
    return { status: 400, error: "BODY_NOT_ALLOWED" };
  const token = params.get("_csrf"), cookie = gdCookieValue(request, GD_FORM_COOKIE);
  if (!token || token.length > 2048 || !cookie || token !== cookie) return { status: 403, error: "FORM_SESSION_INVALID" };
  try {
    const payload = await gdOpen(new TextDecoder().decode(gdUnb64(token)), env.GOOGLE_CLIENT_SECRET);
    if (payload.purpose !== "drive-form" || payload.action !== action || typeof payload.createdAt !== "number" || !/^[A-Za-z0-9_-]{43}$/.test(payload.nonce) || Date.now() - payload.createdAt > GD_FORM_TTL || payload.createdAt > Date.now())
      return { status: 403, error: "FORM_SESSION_EXPIRED" };
  } catch {
    return { status: 403, error: "FORM_SESSION_INVALID" };
  }
  return action === "/api/drive/review-state" ? { fields: Object.fromEntries(params) } : null;
}
function gdB64(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function gdUnb64(s) {
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}
function gdRandom() {
  return gdB64(crypto.getRandomValues(new Uint8Array(32)));
}
async function gdKey(secret) {
  const enc2 = new TextEncoder();
  const input = await crypto.subtle.importKey("raw", enc2.encode(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: enc2.encode("FABLE-RAZONA-DRIVE-v1"), info: enc2.encode("oauth-vault") },
    input,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
async function gdSeal(value, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await gdKey(secret), new TextEncoder().encode(JSON.stringify(value)));
  return JSON.stringify({ v: 1, iv: gdB64(iv), data: gdB64(new Uint8Array(bytes)) });
}
async function gdOpen(value, secret) {
  const envelope = JSON.parse(value);
  if (envelope.v !== 1) throw new Error("VAULT_FORMAT");
  const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: gdUnb64(envelope.iv) }, await gdKey(secret), gdUnb64(envelope.data));
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function gdGet(env, key) {
  const raw = await env.FABLE_AUTH_KV.get(key);
  return raw ? openAtRest(raw, env.ENCRYPTION_MASTER_KEY, "KV:" + key) : null;
}
async function gdPut(env, key, value, options) {
  await env.FABLE_AUTH_KV.put(key, await sealAtRest(value, env.ENCRYPTION_MASTER_KEY, "KV:" + key), options);
}
function gdConfig(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.FABLE_AUTH_KV?.get && env.FABLE_AUTH_KV?.put && env.FABLE_AUTH_KV?.delete);
}
async function gdGoogle(url, init) {
  let response;
  try {
    response = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(15e3) });
  } catch {
    const failure = new Error("GOOGLE_NETWORK_FAILED");
    failure.safeReason = "GOOGLE_NETWORK_FAILED";
    throw failure;
  }
  if (!response.ok) {
    const failure = new Error("GOOGLE_REQUEST_FAILED");
    failure.safeReason = "GOOGLE_REQUEST_FAILED";
    failure.googleHttpStatus = response.status;
    const allowed = /* @__PURE__ */ new Set(["invalid_client", "invalid_grant", "access_denied", "unauthorized_client", "invalid_scope", "redirect_uri_mismatch"]);
    try {
      const payload = await response.json();
      if (typeof payload.error === "string" && allowed.has(payload.error)) failure.safeReason = payload.error;
    } catch {
    }
    throw failure;
  }
  return response;
}
async function gdToken(env, params) {
  const response = await gdGoogle("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params })
  });
  const data = await response.json();
  if (typeof data.access_token !== "string" || !data.access_token) throw new Error("TOKEN_MISSING");
  return data;
}
async function gdIdentity(token) {
  const response = await gdGoogle("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: "Bearer " + token } });
  const user = await response.json();
  if (user.email_verified !== true || typeof user.email !== "string" || user.email.toLowerCase() !== GD_OWNER) throw new Error("WRONG_GOOGLE_ACCOUNT");
  return user.email.toLowerCase();
}
async function gdRefresh(env, connection) {
  const token = await gdToken(env, { grant_type: "refresh_token", refresh_token: connection.refresh_token });
  await gdIdentity(token.access_token);
  return token.access_token;
}
var gdClear = { "set-cookie": GD_COOKIE + "=; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=0" };
function inspectCaseState(document, expected) {
  const fail = (error) => ({ ok: false, error, readyForCases: false });
  if (!expected || !/^[A-Za-z0-9_-]{1,160}$/.test(expected.case_id || "") || !/^[A-Za-z0-9_-]{1,160}$/.test(expected.state_id || "") || !/^[A-Za-z0-9_-]{10,160}$/.test(expected.file_id || "")) return fail("INVALID_CASE_REFERENCE");
  if (document?.documentId !== expected.file_id) return fail("SOURCE_ID_MISMATCH");
  if (typeof document.revisionId !== "string" || !document.revisionId) return fail("NATIVE_REVISION_MISSING");
  const chunks = [];
  function elements(items) {
    for (const item of items || []) {
      for (const e of item.paragraph?.elements || []) if (typeof e.textRun?.content === "string") chunks.push(e.textRun.content);
      for (const row of item.table?.tableRows || []) for (const cell of row.tableCells || []) elements(cell.content);
    }
  }
  function tabs(items) {
    for (const tab of items || []) {
      elements(tab.documentTab?.body?.content);
      tabs(tab.childTabs);
    }
  }
  if (document.tabs?.length) tabs(document.tabs);
  else elements(document.body?.content);
  const text = chunks.join("").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!text || text.length > 2e5) return fail("STATE_CONTENT_UNAVAILABLE_OR_TOO_LARGE");
  function fields(key) {
    return text.split("\n").filter((line) => line.startsWith(key + ":")).map((line) => line.slice(key.length + 1).trim());
  }
  for (const key of ["case_id", "state_id"]) {
    const values = fields(key);
    if (values.length !== 1 || values[0] !== expected[key]) return fail("CASE_IDENTITY_MISMATCH");
  }
  const logical = fields("logical_revision");
  const logicalRevision = logical.length === 1 && /^[1-9][0-9]*$/.test(logical[0]) && Number.isSafeInteger(Number(logical[0])) ? Number(logical[0]) : null;
  const counts = {};
  for (const name of ["OBJECTIVE", "PENDING", "NEXT_STEP"]) {
    counts[name] = text.split("\n").filter((line) => line.trim() === name).length;
  }
  const issues = [];
  if (logicalRevision === null) issues.push("LOGICAL_REVISION_UNRESOLVED");
  if (fields("updated_at").length !== 1 || !/^\d{4}-\d{2}-\d{2}/.test(fields("updated_at")[0] || "")) issues.push("UPDATED_AT_UNRESOLVED");
  for (const [name, count] of Object.entries(counts)) if (count !== 1) issues.push(name + "_NOT_UNIQUE");
  if (/^historical_aliases:|ALIAS_IDENTITY_VERIFIED|NEXT_STEP_ALIAS_HISTORY/m.test(text)) issues.push("ALIAS_RECONCILIATION_REQUIRED");
  return {
    ok: true,
    status: "SOURCE_IDENTITY_READ",
    case_id: expected.case_id,
    state_id: expected.state_id,
    file_id: document.documentId,
    native_revision: document.revisionId,
    logical_revision: logicalRevision,
    section_counts: counts,
    issues,
    readyForCases: false,
    caseMemoryEnabled: false,
    mutation: "NOT_EXECUTED",
    evidenceValidation: "NOT_EXECUTED"
  };
}
async function handleGoogleDrive(request, env, principalSub = void 0) {
  const GD_ORIGIN2 = gdOrigin(env), GD_CALLBACK = GD_ORIGIN2 + "/oauth/google/callback";
  let stage = "REQUEST";
  const url = new URL(request.url);
  let reviewFields;
  if (url.origin !== GD_ORIGIN2) return gdJson({ ok: false, error: "WRONG_ORIGIN" }, 400);
  if (url.pathname === "/api/drive/diagnostics" && request.method === "GET") {
    return gdJson({ ok: true, configuration: {
      clientIdPresent: Boolean(env.GOOGLE_CLIENT_ID),
      clientSecretPresent: Boolean(env.GOOGLE_CLIENT_SECRET),
      vaultBound: Boolean(env.FABLE_AUTH_KV?.get && env.FABLE_AUTH_KV?.put && env.FABLE_AUTH_KV?.delete)
    }, readyForCases: false });
  }
  try {
    requireMasterKey(env.ENCRYPTION_MASTER_KEY);
  } catch {
    return gdJson({ ok: false, error: "AT_REST_KEY_REQUIRED", readyForCases: false }, 403);
  }
  if (!gdConfig(env)) return gdJson({ ok: false, error: "DRIVE_SETUP_REQUIRED", required: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "FABLE_AUTH_KV"], readyForCases: false }, 503);
  try {
    if (request.method === "POST") {
      stage = "FORM_VALIDATION";
      const failure = await gdValidateForm(request, env, url.pathname);
      if (failure?.fields) reviewFields = failure.fields;
      if (failure?.error) return gdJson({ ok: false, error: failure.error, notice: "Abre de nuevo la pantalla de conexi\xF3n y pulsa su bot\xF3n.", retry: GD_ORIGIN2 + (url.pathname === "/api/drive/test" ? "/api/drive/test" : "/oauth/google/start") }, failure.status);
    }
    if (url.pathname === "/oauth/google/start" && request.method === "GET") {
      stage = "FORM_RENDER";
      return await gdForm(
        "/oauth/google/start",
        "Conectar mi Google Drive",
        "Autoriza \xFAnicamente tu cuenta aldofloresp@gmail.com. Se solicitar\xE1 acceso a archivos creados o seleccionados para esta aplicaci\xF3n. Los expedientes y el historial siguen deshabilitados.",
        env
      );
    }
    if (url.pathname === "/oauth/google/start" && request.method === "POST") {
      const state = gdRandom(), verifier = gdRandom();
      stage = "OAUTH_STATE_SAVE";
      await gdPut(env, "oauth-state:" + state, { verifier, access_sub: principalSub, createdAt: Date.now() }, { expirationTtl: 600 });
      const challenge = gdB64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
      const destination = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      destination.search = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        redirect_uri: GD_CALLBACK,
        response_type: "code",
        scope: "openid email " + GD_SCOPE,
        access_type: "offline",
        prompt: "consent",
        login_hint: GD_OWNER,
        state,
        code_challenge: challenge,
        code_challenge_method: "S256"
      }).toString();
      return new Response(null, { status: 303, headers: {
        ...gdHeaders,
        location: destination.href,
        "set-cookie": GD_COOKIE + "=" + state + "; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=600"
      } });
    }
    if (url.pathname === "/oauth/google/callback" && request.method === "GET") {
      const state = url.searchParams.get("state");
      const cookie = (request.headers.get("cookie") || "").split(";").map((v) => v.trim()).find((v) => v.startsWith(GD_COOKIE + "="))?.slice(GD_COOKIE.length + 1);
      if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state) || cookie !== state) return gdJson({ ok: false, error: "INVALID_OAUTH_STATE" }, 400, gdClear);
      stage = "OAUTH_STATE_READ";
      const pending = await gdGet(env, "oauth-state:" + state);
      if (!pending || pending.access_sub !== principalSub || Date.now() - pending.createdAt > 6e5 || Date.now() < pending.createdAt) return gdJson({ ok: false, error: "EXPIRED_OAUTH_STATE" }, 400, gdClear);
      stage = "OAUTH_STATE_CONSUME";
      await env.FABLE_AUTH_KV.delete("oauth-state:" + state);
      if (url.searchParams.has("error")) return gdJson({ ok: false, error: "CONSENT_NOT_GRANTED" }, 400, gdClear);
      const code = url.searchParams.get("code");
      if (!code) return gdJson({ ok: false, error: "OAUTH_CODE_MISSING" }, 400, gdClear);
      stage = "TOKEN_EXCHANGE";
      const token = await gdToken(env, { grant_type: "authorization_code", code, redirect_uri: GD_CALLBACK, code_verifier: pending.verifier });
      stage = "GOOGLE_IDENTITY";
      const email = await gdIdentity(token.access_token);
      if (typeof token.scope !== "string" || !token.scope.split(" ").includes(GD_SCOPE) || token.scope.split(" ").includes("https://www.googleapis.com/auth/drive"))
        return gdJson({ ok: false, error: "UNEXPECTED_DRIVE_SCOPE" }, 400, gdClear);
      if (typeof token.refresh_token !== "string" || !token.refresh_token) return gdJson({ ok: false, error: "OFFLINE_CONSENT_REQUIRED" }, 400, gdClear);
      stage = "VAULT_SAVE";
      await gdPut(env, "google-connection", { refresh_token: token.refresh_token, email, access_sub: principalSub, connectedAt: (/* @__PURE__ */ new Date()).toISOString() });
      return new Response(null, { status: 303, headers: { ...gdHeaders, ...gdClear, location: GD_ORIGIN2 + "/api/drive" } });
    }
    if (url.pathname === "/api/drive" && request.method === "GET") {
      stage = "VAULT_READ";
      const connection = await gdGet(env, "google-connection");
      if (!connection) return gdJson({ ok: true, connected: false, status: "CONSENT_REQUIRED", start: GD_ORIGIN2 + "/oauth/google/start", readyForCases: false });
      stage = "TOKEN_REFRESH";
      await gdRefresh(env, connection);
      return gdJson({
        ok: true,
        connected: true,
        account: connection.email,
        status: "GOOGLE_IDENTITY_VERIFIED",
        scope: GD_SCOPE,
        connectedAt: connection.connectedAt,
        storageTest: "NOT_EXECUTED_BY_STATUS",
        test: GD_ORIGIN2 + "/api/drive/test",
        readyForCases: false,
        caseMemoryEnabled: false,
        conversationHistoryEnabled: false
      });
    }
    if (url.pathname === "/api/drive/review-state" && request.method === "GET") {
      return await gdForm(
        "/api/drive/review-state",
        "Revisar identidad del estado",
        "Lectura de un \xFAnico CASE STATE previamente seleccionado para esta aplicaci\xF3n. No guarda ni modifica expedientes. No env\xEDa datos a DeepSeek.",
        env,
        '<p><label>CASE_ID <input required name="case_id" maxlength="160" pattern="[A-Za-z0-9_-]+"></label></p><p><label>STATE_ID <input required name="state_id" maxlength="160" pattern="[A-Za-z0-9_-]+"></label></p><p><label>ID del Google Doc <input required name="file_id" maxlength="160" pattern="[A-Za-z0-9_-]+"></label></p>'
      );
    }
    if (url.pathname === "/api/drive/review-state" && request.method === "POST") {
      const reference = { case_id: reviewFields?.case_id, state_id: reviewFields?.state_id, file_id: reviewFields?.file_id };
      if (!/^[A-Za-z0-9_-]{10,160}$/.test(reference.file_id || "") || !/^[A-Za-z0-9_-]{1,160}$/.test(reference.case_id || "") || !/^[A-Za-z0-9_-]{1,160}$/.test(reference.state_id || ""))
        return gdJson({ ok: false, error: "INVALID_CASE_REFERENCE", readyForCases: false }, 400);
      stage = "VAULT_READ";
      const connection = await gdGet(env, "google-connection");
      if (!connection) return gdJson({ ok: false, error: "CONSENT_REQUIRED", readyForCases: false }, 409);
      stage = "TOKEN_REFRESH";
      const access = await gdRefresh(env, connection);
      stage = "CASE_STATE_READ";
      let response;
      try {
        response = await gdGoogle("https://docs.googleapis.com/v1/documents/" + reference.file_id + "?includeTabsContent=true", {
          headers: { authorization: "Bearer " + access }
        });
      } catch (error) {
        if ([403, 404].includes(error?.googleHttpStatus))
          return gdJson({ ok: false, error: "SOURCE_NOT_ACCESSIBLE", notice: "Google rechaz\xF3 la lectura. Comprueba que Google Docs API est\xE9 habilitada y que el archivo est\xE9 seleccionado para esta aplicaci\xF3n. ChatGPT y el Worker tienen autorizaciones independientes; no se ampliaron los permisos de Drive.", readyForCases: false }, 409);
        throw error;
      }
      const reader = response.body.getReader(), chunks = [];
      let length = 0;
      for (; ; ) {
        const part = await reader.read();
        if (part.done) break;
        length += part.value.byteLength;
        if (length > 1e6) {
          await reader.cancel();
          return gdJson({ ok: false, error: "SOURCE_TOO_LARGE", readyForCases: false }, 413);
        }
        chunks.push(part.value);
      }
      const bytes = new Uint8Array(length);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
      }
      const result = inspectCaseState(JSON.parse(new TextDecoder().decode(bytes)), reference);
      return gdJson({ ...result, read_at: (/* @__PURE__ */ new Date()).toISOString(), saved: false }, result.ok ? 200 : 409);
    }
    if (url.pathname === "/api/drive/test" && request.method === "GET") {
      stage = "FORM_RENDER";
      return await gdForm(
        "/api/drive/test",
        "Guardar y releer prueba sint\xE9tica",
        "Se crear\xE1 un archivo JSON de prueba en Mi unidad. No se leer\xE1n ni importar\xE1n expedientes.",
        env
      );
    }
    if (url.pathname === "/api/drive/test" && request.method === "POST") {
      stage = "VAULT_READ";
      const connection = await gdGet(env, "google-connection");
      if (!connection) return gdJson({ ok: false, error: "CONSENT_REQUIRED" }, 409);
      stage = "TOKEN_REFRESH";
      const access = await gdRefresh(env, connection);
      const operationId = crypto.randomUUID(), savedAt = (/* @__PURE__ */ new Date()).toISOString();
      const data = {
        schema_version: 1,
        case_id: "TEST-FABLE-RAZONA-CONEXION",
        state_id: "TEST-" + operationId,
        logical_revision: 1,
        operation_id: operationId,
        synthetic: true,
        contains_reserved_data: false,
        objective: "Prueba de guardado y lectura desde Cloudflare Worker",
        created_at: savedAt
      };
      const content = JSON.stringify(data);
      const metadata = {
        name: "FABLE-RAZONA-TEST-" + operationId + ".json",
        mimeType: "application/json",
        appProperties: { project: "FABLE-RAZONA", namespace: "TEST", operation_id: operationId }
      };
      const boundary = "fable_" + operationId;
      const body = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata) + "\r\n--" + boundary + "\r\nContent-Type: application/json\r\n\r\n" + content + "\r\n--" + boundary + "--";
      stage = "SYNTHETIC_UPLOAD";
      const created = await (await gdGoogle("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,version,modifiedTime", {
        method: "POST",
        headers: { authorization: "Bearer " + access, "content-type": "multipart/related; boundary=" + boundary },
        body
      })).json();
      if (typeof created.id !== "string" || !/^[A-Za-z0-9_-]+$/.test(created.id)) throw new Error("FILE_ID_MISSING");
      const fileUrl = "https://www.googleapis.com/drive/v3/files/" + created.id;
      stage = "SYNTHETIC_READBACK";
      const readback = await (await gdGoogle(fileUrl + "?alt=media", { headers: { authorization: "Bearer " + access } })).text();
      if (readback !== content) return gdJson({ ok: false, error: "READBACK_MISMATCH", fileId: created.id, operationId }, 502);
      const receipt = {
        operation_id: operationId,
        file_id: created.id,
        case_id: data.case_id,
        state_id: data.state_id,
        revision_before: null,
        logical_revision_after: 1,
        native_revision_after: created.version ?? null,
        saved_at: savedAt,
        readback_at: (/* @__PURE__ */ new Date()).toISOString(),
        preserved_fields: "EXACT_BYTES_MATCH",
        result: "PASS_READBACK",
        synthetic: true,
        readyForCases: false
      };
      stage = "RECEIPT_SAVE";
      await gdPut(env, "last-synthetic-test", receipt);
      return gdJson({ ok: true, receipt });
    }
    return gdJson({ ok: false, error: "METHOD_OR_ROUTE_NOT_ALLOWED" }, 405);
  } catch (error) {
    const allowed = /* @__PURE__ */ new Set(["invalid_client", "invalid_grant", "access_denied", "unauthorized_client", "invalid_scope", "redirect_uri_mismatch", "GOOGLE_REQUEST_FAILED", "GOOGLE_NETWORK_FAILED"]);
    const reason = allowed.has(error?.safeReason) ? error.safeReason : ["VAULT_READ", "VAULT_SAVE", "OAUTH_STATE_READ", "OAUTH_STATE_SAVE", "OAUTH_STATE_CONSUME", "RECEIPT_SAVE"].includes(stage) ? "AUTHORIZATION_STORAGE_FAILED" : "INTERNAL_OPERATION_FAILED";
    const messages = {
      invalid_client: "Google rechaz\xF3 el ID o secreto del cliente. Comprueba que ambos pertenecen al cliente FABLE RAZONA - Drive.",
      invalid_grant: "La autorizaci\xF3n venci\xF3, fue revocada o el c\xF3digo ya fue usado. Abre la conexi\xF3n de nuevo.",
      redirect_uri_mismatch: "La direcci\xF3n de retorno debe coincidir exactamente con la configurada en Google.",
      access_denied: "Google no concedi\xF3 el permiso. Inicia la conexi\xF3n de nuevo con tu cuenta autorizada.",
      GOOGLE_NETWORK_FAILED: "No se pudo contactar con Google. No se reintent\xF3 ninguna escritura.",
      AUTHORIZATION_STORAGE_FAILED: "No se pudo leer o guardar la autorizaci\xF3n. Comprueba la vinculaci\xF3n KV y si cambi\xF3 el secreto."
    };
    return gdJson({
      ok: false,
      error: "DRIVE_OPERATION_FAILED",
      stage,
      reason,
      ...Number.isInteger(error?.googleHttpStatus) ? { googleHttpStatus: error.googleHttpStatus } : {},
      notice: messages[reason] || "Fall\xF3 el paso indicado. No se mostraron credenciales ni se reintentaron escrituras.",
      retry: GD_ORIGIN2 + "/oauth/google/start",
      readyForCases: false
    }, 502, gdClear);
  }
}

// src/d1-diagnostics.ts
async function d1Diagnostics(env) {
  if (!env.FABLE_DB) return { ok: false, connected: false, error: "D1_BINDING_MISSING" };
  try {
    const required = ["audit_events", "case_states", "cases"];
    const result = await env.FABLE_DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('cases','case_states','audit_events') ORDER BY name"
    ).all();
    const present = (result.results ?? []).map((r) => r.name);
    if (!required.every((name) => present.includes(name))) return { ok: false, connected: true, tables: present, error: "SCHEMA_INCOMPLETE" };
    const count = await env.FABLE_DB.prepare("SELECT COUNT(*) AS n FROM cases WHERE status = ?").bind("synthetic").first();
    return { ok: true, connected: true, tables: present, syntheticCases: Number(count?.n ?? 0) };
  } catch {
    return { ok: false, connected: true, error: "D1_QUERY_FAILED" };
  }
}

// src/synthetic-memory.ts
var json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
var idOk = (v) => typeof v === "string" && /^TEST-[A-Z0-9_-]{4,60}$/.test(v);
async function sha256(payload) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload)));
  return Array.from(bytes).map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function syntheticMemory(request, env, actor_sub = "SYSTEM_TEST") {
  if (env.ENABLE_SYNTHETIC_TESTS !== "true") return json({ ok: false, error: "DISABLED" }, 503);
  if (!env.FABLE_DB) return json({ ok: false, error: "D1_BINDING_MISSING" }, 503);
  try {
    requireMasterKey(env.ENCRYPTION_MASTER_KEY);
  } catch {
    return json({ ok: false, error: "AT_REST_DENIED" }, 403);
  }
  const url = new URL(request.url);
  const case_id = url.searchParams.get("case_id");
  const state_id = url.searchParams.get("state_id");
  if (request.method === "GET") {
    if (!idOk(case_id) || !idOk(state_id)) return json({ ok: false, error: "INVALID_SYNTHETIC_ID" }, 400);
    const row = await env.FABLE_DB.prepare("SELECT version, payload_json, payload_sha256, updated_at FROM case_states WHERE case_id=? AND state_id=?").bind(case_id, state_id).first();
    if (!row) return json({ ok: false, error: "NOT_FOUND" }, 404);
    if (!/^[a-f0-9]{64}$/.test(row.payload_sha256) || await sha256(row.payload_json) !== row.payload_sha256)
      return json({ ok: false, error: "INTEGRITY_MISMATCH" }, 409);
    let value;
    try {
      value = await openAtRest(row.payload_json, env.ENCRYPTION_MASTER_KEY, "D1:state:" + case_id + ":" + state_id + ":" + row.version);
    } catch {
      return json({ ok: false, error: "AT_REST_DENIED" }, 403);
    }
    return json({ ok: true, case_id, state_id, version: row.version, value, updated_at: row.updated_at });
  }
  if (request.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
  if (Number(request.headers.get("content-length") || 0) > 4096) return json({ ok: false, error: "TOO_LARGE" }, 413);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return json({ ok: false, error: "TOO_LARGE" }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: "INVALID_JSON" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ ok: false, error: "INVALID_JSON_OBJECT" }, 400);
  if (!idOk(body.case_id) || !idOk(body.state_id) || typeof body.value !== "string" || !/^synthetic:[a-zA-Z0-9 _.-]{1,100}$/.test(body.value)) return json({ ok: false, error: "SYNTHETIC_ONLY" }, 400);
  if (!Number.isSafeInteger(body.expected_version) || Number(body.expected_version) < 0 || Number(body.expected_version) >= Number.MAX_SAFE_INTEGER) return json({ ok: false, error: "EXPECTED_VERSION_REQUIRED" }, 400);
  const key = body.case_id, state = body.state_id, next = Number(body.expected_version) + 1;
  const payload = await sealAtRest(body.value, env.ENCRYPTION_MASTER_KEY, "D1:state:" + key + ":" + state + ":" + next);
  const checksum = await sha256(payload);
  const existing = await env.FABLE_DB.prepare("SELECT case_id FROM cases WHERE case_id=? AND status='synthetic'").bind(key).first();
  if (!existing) return json({ ok: false, error: "CASE_NOT_FOUND" }, 404);
  const prior = await env.FABLE_DB.prepare("SELECT version, payload_json, payload_sha256, updated_at FROM case_states WHERE case_id=? AND state_id=?").bind(key, state).first();
  if (prior) try {
    await openAtRest(prior.payload_json, env.ENCRYPTION_MASTER_KEY, "D1:state:" + key + ":" + state + ":" + prior.version);
  } catch {
    return json({ ok: false, error: "AT_REST_DENIED" }, 403);
  }
  if (typeof body.operation_id !== "string" || !/^TEST-[A-Za-z0-9_-]{8,100}$/.test(body.operation_id)) return json({ ok: false, error: "OPERATION_ID_REQUIRED" }, 400);
  const operation = body.operation_id;
  const fingerprint = await privateIndex(JSON.stringify([actor_sub, key, state, body.expected_version, body.value]), env.ENCRYPTION_MASTER_KEY, "D1:fingerprint");
  const receipt = await sealAtRest({ ok: true, operation_id: operation, actor_sub, case_id: key, state_id: state, version: next, payload_sha256: checksum }, env.ENCRYPTION_MASTER_KEY, "D1:receipt:" + operation);
  const encryptedActor = await sealAtRest(actor_sub, env.ENCRYPTION_MASTER_KEY, "D1:actor:" + operation);
  try {
    await env.FABLE_DB.prepare("INSERT INTO synthetic_operations(operation_id,case_id,state_id,expected_version,request_sha256,payload_json,payload_sha256,result_json,actor_sub) SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM synthetic_operations WHERE operation_id=?)").bind(operation, key, state, body.expected_version, fingerprint, payload, checksum, receipt, encryptedActor, operation).run();
    const saved = await env.FABLE_DB.prepare("SELECT request_sha256,result_json FROM synthetic_operations WHERE operation_id=?").bind(operation).first();
    if (!saved) return json({ ok: false, error: "RECEIPT_MISSING" }, 503);
    if (saved.request_sha256 !== fingerprint) return json({ ok: false, error: "OPERATION_ID_REUSED" }, 409);
    let restored;
    try {
      restored = await openAtRest(saved.result_json, env.ENCRYPTION_MASTER_KEY, "D1:receipt:" + operation);
    } catch {
      return json({ ok: false, error: "AT_REST_DENIED" }, 403);
    }
    return new Response(JSON.stringify(restored), { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  } catch (error) {
    const message2 = String(error);
    if (message2.includes("VERSION_CONFLICT")) return json({ ok: false, error: "VERSION_CONFLICT" }, 409);
    if (message2.includes("CASE_NOT_FOUND")) return json({ ok: false, error: "CASE_NOT_FOUND" }, 404);
    return json({ ok: false, error: "STORAGE_FAILURE" }, 503);
  }
}

// src/d06-context.mjs
var D06_POLICY_VERSION = "4.3.2-rc.1";
var D06_POLICY_SHA256 = "59e8c6ad3c771dcc3ee48737b78827435e300f3d752a0f8952d910f2a2dce647";
var D06_VERIFIER_VERSION = "d06-2";
var D06_CONTEXT_VERSION = "D06_REQUEST_CONTEXT_V2";
var D06_EXCLUDED_HEADERS = Object.freeze([
  "x-fable-verification",
  "forwarded",
  "via",
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-length",
  "accept",
  "accept-language",
  "accept-encoding",
  "user-agent",
  "sec-fetch-mode",
  "cdn-loop",
  "true-client-ip",
  "x-real-ip",
  "x-request-id",
  "traceparent",
  "tracestate"
]);
function excludedHeader(name) {
  const n = name.toLowerCase();
  return n.startsWith("cf-") || n.startsWith("x-forwarded-") || D06_EXCLUDED_HEADERS.includes(n);
}
var encoder2 = new TextEncoder();
async function digest(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function requestDigest(request) {
  const entries = [];
  request.headers.forEach((value, name) => {
    if (!excludedHeader(name)) entries.push([name.toLowerCase(), value]);
  });
  entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const reader = request.clone().body?.getReader(), chunks = [];
  let length = 0;
  if (reader) for (; ; ) {
    const part = await reader.read();
    if (part.done) break;
    length += part.value.length;
    if (length > 1048576) {
      void reader.cancel();
      throw Error("BODY_LIMIT");
    }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return digest(encoder2.encode(JSON.stringify([D06_CONTEXT_VERSION, request.method, request.url, entries, await digest(bytes)])));
}

// src/d06-mediation.ts
var D06_TIMEOUT_MS = 2e3;
async function mediate(request, env, principalSub) {
  const deny = () => Response.json({ ok: false, error: "D06_VERIFICATION_DENIED" }, { status: 403, headers: { "cache-control": "no-store" } });
  const token = request.headers.get("x-fable-verification");
  if (!token || token.length > 262144 || !env.D06_VERIFIER) return deny();
  const controller = new AbortController();
  let timer;
  try {
    const check = async () => {
      const request_sha256 = await requestDigest(request);
      const nonce = crypto.randomUUID();
      const context = {
        request_sha256,
        principal_sub: principalSub,
        nonce,
        policy_version: D06_POLICY_VERSION,
        policy_sha256: D06_POLICY_SHA256,
        verifier_version: D06_VERIFIER_VERSION
      };
      const response = await env.D06_VERIFIER.fetch(new Request("https://d06.internal/verify", {
        method: "POST",
        redirect: "manual",
        signal: controller.signal,
        headers: { "content-type": "application/json", ...env.D06_BRIDGE_TOKEN ? { authorization: "Bearer " + env.D06_BRIDGE_TOKEN } : {} },
        body: JSON.stringify({ token, ...context })
      }));
      if (response.status !== 200) return false;
      const reader = response.body?.getReader();
      if (!reader) return false;
      let text = "", size = 0;
      const decoder2 = new TextDecoder();
      for (; ; ) {
        const p = await reader.read();
        if (p.done) break;
        size += p.value.length;
        if (size > 8192) {
          await reader.cancel();
          return false;
        }
        text += decoder2.decode(p.value, { stream: true });
      }
      text += decoder2.decode();
      const result = JSON.parse(text);
      return result?.status === "PASS" && Object.entries(context).every(([key, value]) => result[key] === value);
    };
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve(false);
      }, D06_TIMEOUT_MS);
    });
    return await Promise.race([check(), timeout]) ? null : deny();
  } catch {
    return deny();
  } finally {
    clearTimeout(timer);
  }
}

// src/index.ts
var headers = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'"
};
function json2(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers });
}
function config(env) {
  const domain = (env.ACCESS_TEAM_DOMAIN || "").trim().replace(/^https:\/\//, "").replace(/\/$/, "");
  const audience = (env.ACCESS_AUD || "").trim();
  if (!domain || !audience || !/^[a-zA-Z0-9.-]+\.cloudflareaccess\.com$/.test(domain)) return null;
  return { domain, audience };
}
async function authorizePrincipal(request, env) {
  const c = config(env);
  if (!c) return null;
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return null;
  try {
    const issuer = `https://${c.domain}`;
    const keys = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
    const verified = await jwtVerify(token, keys, { issuer, audience: c.audience, algorithms: ["RS256"], requiredClaims: ["sub", "email", "exp"] });
    const allowed = typeof verified.payload.sub === "string" && verified.payload.sub.length > 0 && typeof verified.payload.email === "string" && verified.payload.email.trim().toLowerCase() === "aldofloresp@gmail.com";
    return allowed ? { sub: verified.payload.sub, email: verified.payload.email } : null;
  } catch {
    return null;
  }
}
var src_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/healthz" && request.method === "GET") return json2({ ok: true });
    const principal = await authorizePrincipal(request, env);
    if (!principal) return json2({ ok: false, error: "UNAUTHORIZED" }, 401);
    const mediationFailure = await mediate(request, env, principal.sub);
    if (mediationFailure) return mediationFailure;
    if (url.pathname.startsWith("/oauth/google/") || url.pathname === "/api/drive" || url.pathname.startsWith("/api/drive/")) {
      return handleGoogleDrive(request, env, principal.sub);
    }
    if (url.pathname === "/api/tests/synthetic-memory") {
      return syntheticMemory(request, env, principal.sub);
    }
    if (url.pathname === "/api/diagnostics/d1" && request.method === "GET") {
      const diagnosis = await d1Diagnostics(env);
      return json2(diagnosis, diagnosis.ok ? 200 : 503);
    }
    if (url.pathname === "/api/health" && request.method === "GET") {
      return json2({ service: "FABLE RAZONA", version: WORKER_VERSION, status: "staging", readyForCases: false, memory: memoryStatus() });
    }
    if (url.pathname === "/") {
      return new Response("FABLE RAZONA \u2014 preparaci\xF3n t\xE9cnica. Acceso a expedientes deshabilitado.", {
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
      });
    }
    if (url.pathname === "/api/memory" && request.method === "GET") {
      return json2({ ok: true, status: memoryStatus(), project: PROJECT_MEMORY });
    }
    if (url.pathname === "/api/memory") {
      return json2({ ok: false, error: "READ_ONLY", notice: "Solo configuraci\xF3n del proyecto; no admite datos de expedientes." }, 405);
    }
    if (url.pathname === "/api/cases" && request.method === "GET") {
      return json2({ ok: true, cases: [], notice: "Sin expedientes incorporados. Memoria de expedientes deshabilitada; D1 reservado para pruebas sint\xE9ticas." });
    }
    if (url.pathname === "/api/analyze" && request.method === "POST") {
      return json2({ ok: false, error: "NOT_ENABLED", notice: "Requiere almacenamiento seguro, trazabilidad y autorizaci\xF3n expl\xEDcita." }, 503);
    }
    return json2({ ok: false, error: "NOT_FOUND" }, 404);
  }
};

// scripts/dashboard-entry.ts
var dashboard_entry_default = {
  fetch(request, env) {
    return src_default.fetch(request, {
      ...env,
      GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID || "1073326603990-itrng4guopqokt3o21vuhpdqci6f01sv.apps.googleusercontent.com",
      ACCESS_TEAM_DOMAIN: env.ACCESS_TEAM_DOMAIN || "odd-hat-efa1.cloudflareaccess.com",
      ACCESS_AUD: env.ACCESS_AUD || "e82bd3b9c133aac421586cbdb14db55ab65fb3c7ce7429e7e8d5aa817a223749"
    });
  }
};
export {
  dashboard_entry_default as default
};
