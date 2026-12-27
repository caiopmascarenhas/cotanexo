import type { Snapshot } from "../features/vault";

type ArchivedFile = { fingerprint: string; name: string; blob: Blob; addedAt: string };
let opening: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!globalThis.indexedDB) return Promise.reject(Error("IndexedDB unavailable"));
  return opening ??= new Promise((resolve,reject)=>{
    const req=indexedDB.open("loteria-private",1);
    req.onupgradeneeded=()=>{
      const db=req.result;
      if(!db.objectStoreNames.contains("state")) db.createObjectStore("state");
      if(!db.objectStoreNames.contains("receipts")) db.createObjectStore("receipts",{keyPath:"fingerprint"});
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>{opening=undefined;reject(req.error);};
    req.onblocked=()=>{opening=undefined;reject(Error("Database blocked"));};
  });
}
async function request<T>(storeName:string,mode:IDBTransactionMode,fn:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(storeName,mode), req=fn(tx.objectStore(storeName));
    tx.oncomplete=()=>resolve(req.result);
    tx.onerror=tx.onabort=()=>reject(tx.error??req.error??Error("Storage error"));
  });
}
export const readLocalSnapshot=()=>request<unknown>("state","readonly",s=>s.get("snapshot"));
export const writeLocalSnapshot=(snapshot:Snapshot)=>request("state","readwrite",s=>s.put(snapshot,"snapshot"));
export async function fileFingerprint(file:Blob){
  const hash=await crypto.subtle.digest("SHA-256",await file.arrayBuffer());
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function archiveFile(file:File,fingerprint?:string){
  const id=fingerprint??await fileFingerprint(file);
  await request("receipts","readwrite",s=>s.put({fingerprint:id,name:file.name,blob:file,addedAt:new Date().toISOString()} satisfies ArchivedFile));
  return id;
}
export const getArchivedFile=(fingerprint:string)=>request<ArchivedFile|undefined>("receipts","readonly",s=>s.get(fingerprint));
export const listArchivedFiles=()=>request<ArchivedFile[]>("receipts","readonly",s=>s.getAll());
export const deleteArchivedFile=(fingerprint:string)=>request("receipts","readwrite",s=>s.delete(fingerprint));
export function downloadBlob(blob:Blob,name:string){
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
