# Stirling-PDF: controlled startup and acceptance (2026-11-08)

Status: VALIDATION_PENDING; READY_FOR_CASES=false. NO merge, NO production, NO real cases.

## Prerequisites and limitations
Docker was NOT available in the assistant execution environment. No container start, real OCR, complete test suite, cryptographic signature verification or end-to-end validation has been executed or certified.

The compose image is intentionally unset: pin a reviewed immutable digest in STIRLING_IMAGE before startup. The healthcheck assumes wget exists inside the pinned image; verify this and adapt if not. The read-only filesystem, dropped capabilities and tmpfs may require adjustment for the specific Stirling image; validate with synthetic data only. DOCKER_ENABLE_SECURITY / SECURITY_ENABLELOGIN must be verified against the chosen Stirling version; these variables are not a substitute for verified API authentication.

## Exact operator commands (NOT executed)
```sh
cd deploy/stirling
cp .env.example .env
# Set STIRLING_IMAGE to an approved immutable image digest in .env
docker compose --env-file .env -f docker-compose.yml config
docker compose --env-file .env -f docker-compose.yml up -d
docker compose --env-file .env -f docker-compose.yml ps
docker compose --env-file .env -f docker-compose.yml logs --tail=100
# from repository root:
node --test tests/stirling-pdf.test.mjs
npm ci
npm run check
npm test
```

The Docker host binds only 127.0.0.1:8080. A Cloudflare-hosted Worker CANNOT reach that localhost address. For actual integration, deploy an independently authenticated private HTTPS gateway to the Stirling container, configure the Worker secret STIRLING_PDF_API_KEY and the Worker variable STIRLING_PDF_URL to its private HTTPS origin. Do not expose the service publicly. Verify the Stirling version's endpoint /api/v1/misc/ocr-pdf and form parameters in its official API schema. Configure matching API-key enforcement upstream.

## Expected results (not observed)
- POST /api/pdf/ocr accepts only application/pdf and synthetic test input while ENABLE_SYNTHETIC_TESTS=true.
- A successful transform is a distinct derived artifact with separate SHA-256 and signature state NOT_VERIFIED / requiresNewVerification=true.
- A timeout, upstream error, bad output or unreachable service returns OCR_NOT_AVAILABLE (503), emits structured failure logging, and leaves the Worker request dispatcher intact.
- No cryptographic signature verifier exists; no transformed artifact may be labeled VALID.

## Acceptance evidence still required
1. Pin container digest and check official API/auth contract.
2. Prove healthcheck and container startup, capture version and logs.
3. Run all three unit tests and full repository suite, attach exit codes.
4. Run synthetic PDF through authenticated Worker to Stirling and back; record hashes, OCR text searchability and response metadata.
5. Simulate connection refusal, 5xx and timeout, prove other Worker endpoints remain available.
6. Verify that all future UI, metadata and persistence paths enforce the same signature policy; build cryptographic verification before allowing VALID.
7. Security review, metrics backend and explicit staging authorization.

This file records proposed commands, not evidence that they were executed.
