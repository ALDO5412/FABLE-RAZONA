export interface Env { ELECTRICO_API_TOKEN?: string }
export function authorize(token: string | undefined, expected: string | undefined): boolean {
  if (!expected || !token || token.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET")
      return Response.json({service:"fable-electrico",status:"scaffold",readyForCases:false});
    if (!authorize(request.headers.get("Authorization")?.replace(/^Bearer /, ""), env.ELECTRICO_API_TOKEN))
      return new Response("Unauthorized", {status:401,headers:{"Cache-Control":"no-store"}});
    return Response.json({error:"Not implemented",readyForCases:false},{status:501,headers:{"Cache-Control":"no-store"}});
  }
};
