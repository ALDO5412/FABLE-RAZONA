/**
 * Fail-closed staging adapter. No real-case use authorized.
 * Integration endpoint and response contract must be checked against pinned image.
 */
export interface StirlingEnv {
  STIRLING_PDF_ENABLED?: string;
  STIRLING_PDF_URL?: string;
  STIRLING_PDF_TIMEOUT_MS?: string;
  STIRLING_PDF_API_KEY?: string;
}
export async function runStirling(request: Request, env: StirlingEnv): Promise<Response> {
  const fail = (error: string, status: number) => new Response(JSON.stringify({ok:false,error}),{
    status,headers:{"content-type":"application/json","cache-control":"no-store"}
  });
  if (env.STIRLING_PDF_ENABLED !== "true") return fail("STIRLING_DISABLED",503);
  if (request.method !== "POST") return fail("METHOD_NOT_ALLOWED",405);
  // Fail closed: remote OCR is not permitted until contract tests are completed.
  return fail("STIRLING_VALIDATION_PENDING",503);
}
