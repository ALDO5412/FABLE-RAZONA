# Stirling-PDF integration (experimental, synthetic-only)

Status: VALIDATION_PENDING; READY_FOR_CASES=false. No production deployment, real documents, merge or remote execution authorized.

## Architecture
The Cloudflare Worker authenticates via Access and executes existing mediation before POST /api/pdf/ocr. The adapter in src/stirling-pdf.js invokes a private HTTPS Stirling-PDF REST endpoint. The upstream receives a multipart form containing fileInput, languages=spa, ocrType=skip-text and ocrRenderType=hocr. The upstream URL and API key are server-side configuration; never place keys in GitHub. Confirm the exact REST contract against the pinned Stirling-PDF version before staging.

A transformed response is a NEW DERIVED_UNVERIFIED artifact. Response headers include x-fable-original-sha256, x-fable-derived-sha256, x-fable-signature-status=NOT_VERIFIED, and x-fable-signature-requires-verification=true. No signature validation is performed and original signature status is NEVER inherited. Any future UI, persistence or API must expose the same rule. Do not use derived documents as original evidence.

The adapter has a 10-second timeout, size bounds, no redirect following, and catches upstream exceptions. It returns HTTP 503 OCR_NOT_AVAILABLE without crashing the main Worker. Structured logs emit event/status/duration and metric name fable_ocr_failures_total; connecting this to a metrics sink is still pending. Avoid logging document content or secrets.

## Local synthetic setup
Use a pinned, reviewed Stirling-PDF container image from https://github.com/Stirling-Tools/Stirling-PDF and consult that version's official deployment and API docs. Do not expose its port publicly. Example only (replace IMAGE_PIN with an approved immutable image digest):

```sh
docker run --rm --name fable-stirling -p 127.0.0.1:8080:8080 IMAGE_PIN
```

The Worker requires a PRIVATE HTTPS ingress/proxy to the container; localhost:8080 is not directly accessible from a remotely hosted Cloudflare Worker. Configure STIRLING_PDF_URL to the HTTPS origin ending in / and STIRLING_PDF_API_KEY as an encrypted Worker secret. Configure upstream API-key validation to match; do not rely on a header alone without service-side enforcement. Use a private tunnel/service binding with authenticated access and network restrictions before any real deployment.

For isolated local tests:
```sh
node --test tests/stirling-pdf.test.mjs
npm run check
```

The endpoint is disabled unless ENABLE_SYNTHETIC_TESTS=true. That gate is NOT a reliable document-content classifier; run only in an isolated synthetic environment with synthetic inputs. Do not enable in production.

## Remaining gates
- Validate pinned upstream version, OCR endpoint, language pack and authentication configuration.
- Review Stirling-PDF license, image supply chain, deployment topology and storage/retention behavior.
- Test a real local synthetic OCR roundtrip and timeout against the pinned container.
- Add bounded streaming/queue and secure temporary storage for large PDFs; current 5 MiB request limit is deliberately conservative.
- Add a cryptographic signature verifier for derived artifacts; until then status stays NOT_VERIFIED.
- Implement authenticated metrics export and explicit user interface status.
- Run complete repository CI and security review; no claim of production readiness.
