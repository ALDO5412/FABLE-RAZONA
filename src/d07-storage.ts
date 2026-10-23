// Trusted gateway contract. No URL or storage identity is supplied by a client.
export interface StoredMemory {
  file_id: string;
  native_revision: string;
  saved_at: string;
  bytes_base64: string;
}
export interface SignedReceipt { payload: Record<string, unknown>; signature: string }
export type StorageKind="LOCAL_SYNTHETIC"|"CLOUDFLARE_DURABLE_OBJECT";
export interface MemoryStorage {
  readonly kind?:StorageKind;
  read(fileId: string): Promise<StoredMemory | null>;
  write(fileId: string, expected: string | null, bytes: string): Promise<StoredMemory>;
  receipt(fileId: string, operationId: string): Promise<SignedReceipt | null>;
  saveReceipt(fileId: string, operationId: string, receipt: SignedReceipt): Promise<void>;
}
export class MemoryError extends Error {
  constructor(public readonly status: number, public readonly code: string) { super(code); }
}
export async function boundedText(body: ReadableStream<Uint8Array> | null, limit: number): Promise<string> {
  if (!body) throw new MemoryError(400,"EMPTY_BODY");
  const reader=body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let text="",length=0;
  for (;;) {
    const part=await reader.read(); if(part.done)break;
    length+=part.value.length;
    if(length>limit){void reader.cancel();throw new MemoryError(413,"BODY_TOO_LARGE");}
    text+=decoder.decode(part.value,{stream:true});
  }
  return text+decoder.decode();
}
export class GatewayMemoryStorage implements MemoryStorage {
  kind?:StorageKind;
  constructor(private readonly service: Pick<Fetcher,"fetch">,private readonly token?:string) {}
  private async call(method: string, fields: Record<string,unknown>): Promise<any> {
    const controller=new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const execute=async()=>{
        const response=await this.service.fetch(new Request("https://d07-storage.internal/rpc",{
          method:"POST",redirect:"manual",signal:controller.signal,
          headers:{"content-type":"application/json",...(this.token?{authorization:"Bearer "+this.token}:{})},body:JSON.stringify({method,...fields})
        }));
        if(response.status===409)throw new MemoryError(409,"REVISION_CONFLICT");
        if(response.status!==200)throw new MemoryError(503,"STORAGE_UNAVAILABLE");
        const reply=JSON.parse(await boundedText(response.body,524288));
        if(!["LOCAL_SYNTHETIC","CLOUDFLARE_DURABLE_OBJECT"].includes(reply.capabilities?.kind)
          || (this.kind && this.kind!==reply.capabilities.kind) || reply.capabilities?.compareAndSwap!==true || reply.capabilities?.durableReceipts!==true)
          throw new MemoryError(503,"FAIL_SAFE_CONCURRENCY");
        this.kind=reply.capabilities.kind;
        return reply.data;
      };
      const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{
        controller.abort();reject(new MemoryError(503,"STORAGE_TIMEOUT"));
      },2000);});
      return await Promise.race([execute(),timeout]);
    } catch(error) {
      if(error instanceof MemoryError)throw error;
      throw new MemoryError(503,"STORAGE_UNAVAILABLE");
    } finally {clearTimeout(timer);}
  }
  async read(fileId: string): Promise<StoredMemory|null> { return this.call("read",{file_id:fileId}); }
  async write(fileId: string, expected: string|null, bytes: string): Promise<StoredMemory> {
    return this.call("write",{file_id:fileId,expected_native_revision:expected,bytes_base64:bytes});
  }
  async receipt(fileId: string, operationId: string): Promise<SignedReceipt|null> {
    return this.call("receipt.read",{file_id:fileId,operation_id:operationId});
  }
  async saveReceipt(fileId: string, operationId: string, receipt: SignedReceipt): Promise<void> {
    await this.call("receipt.create",{file_id:fileId,operation_id:operationId,receipt});
  }
}
