export type AccessPrincipal = {kind:'human'|'machine';sub:string};
export const STAGING_D06_CASE:'TEST-D06-STAGING-CI';
export function accessPrincipal(claims:Record<string,unknown>,env:{MEMORY_V2_TEST_ONLY?:string;ACCESS_STAGING_MACHINE_ONLY?:string;ACCESS_STAGING_MACHINE_CLIENT_ID?:string;ACCESS_ALLOWED_EMAIL?:string}):AccessPrincipal|null;
export function machineMayAccess(request:Request):Promise<boolean>;

