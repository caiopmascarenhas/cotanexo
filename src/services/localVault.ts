import type { Snapshot } from "../features/vault";

type ArchivedFile = { fingerprint: string; name: string; blob: Blob; addedAt: string };
let scope = "";
export const setVaultScope=(value:string)=>{scope=value;};
const openings=new Map<string,Promise<IDBDatabase>>();
function database(owner:string): Promise<IDBDatabase> {
  if (!globalThis.indexedDB) return Promise.reject(Error("IndexedDB unavailable"));
  const existing=openings.get(owner);if(existing)return existing;
  const opening=new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open("loteria-private"+(owner?":"+owner:""),1);
    req.onupgradeneeded=()=>{
      const db=req.result;
      if(!db.objectStoreNames.contains("state")) db.createObjectStore("state");
      if(!db.objectStoreNames.contains("receipts")) db.createObjectStore("receipts",{keyPath:"fingerprint"});
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>{openings.delete(owner);reject(req.error);};
    req.onblocked=()=>{openings.delete(owner);reject(Error("Database blocked"));};
  });
  openings.set(owner,opening);return opening;
}
async function request<T>(storeName:string,mode:IDBTransactionMode,fn:(store:IDBObjectStore)=>IDBRequest<T>,owner=scope):Promise<T>{
  const db=await database(owner);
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
  const owner=scope;
  const id=fingerprint??await fileFingerprint(file);
  await request("receipts","readwrite",s=>s.put({fingerprint:id,name:file.name,blob:file,addedAt:new Date().toISOString()} satisfies ArchivedFile),owner);
  return id;
}
export const getArchivedFile=(fingerprint:string)=>request<ArchivedFile|undefined>("receipts","readonly",s=>s.get(fingerprint));
export const listArchivedFiles=()=>request<ArchivedFile[]>("receipts","readonly",s=>s.getAll());
export const deleteArchivedFile=(fingerprint:string)=>request("receipts","readwrite",s=>s.delete(fingerprint));
export function downloadBlob(blob:Blob,name:string){
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export const readLegacySnapshot=()=>request<unknown>("state","readonly",s=>s.get("snapshot"),"");
export const readLegacyFiles=()=>request<ArchivedFile[]>("receipts","readonly",s=>s.getAll(),"");
export const readAccountDraft=(owner:string,slot="draft")=>request<unknown>("state","readonly",s=>s.get(slot),owner);
export const writeAccountDraft=(owner:string,draft:unknown,slot="draft")=>request("state","readwrite",s=>s.put(draft,slot),owner);
// IndexedDB read/modify/write happens in one transaction, so two tabs cannot
// overwrite each other's recovery archives.
export async function appendAccountRecovery(owner:string,entry:unknown){
 const db=await database(owner);
 return new Promise<void>((resolve,reject)=>{
  const tx=db.transaction("state","readwrite"),store=tx.objectStore("state"),req=store.get("recoveries");
  req.onsuccess=()=>{const old=Array.isArray(req.result)?req.result:[];store.put([...old,entry],"recoveries");};
  tx.oncomplete=()=>resolve();
  tx.onerror=tx.onabort=()=>reject(tx.error??req.error??Error("Storage error"));
 });
}
