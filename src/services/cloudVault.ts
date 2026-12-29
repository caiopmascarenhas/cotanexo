import {key} from "../domain/lotteries";
import {canonical} from "./vaultMerge";
import {snapshotSchema, type Snapshot} from "../features/vault";
import {supabase} from "./supabase";
import {archiveFile, listArchivedFiles, fileFingerprint, getArchivedFile} from "./localVault";
export type CloudBackup={revision:number;updatedAt:string;snapshot:Snapshot};
export const CLOUD_BUCKET="loteria-receipts";
const MAX_BYTES=10*1024*1024;
function client(){if(!supabase)throw Error("Cloud unavailable");return supabase;}
export function parseCloudBackup(value:unknown):CloudBackup{
  const row=value as {revision?:unknown;updated_at?:unknown;snapshot?:unknown}|null;
  if(!row||!Number.isSafeInteger(row.revision)||Number(row.revision)<1||typeof row.updated_at!=="string")throw Error("Invalid cloud backup");
  return {revision:Number(row.revision),updatedAt:row.updated_at,snapshot:snapshotSchema.parse(row.snapshot)};
}
// JSONB does not preserve object key order. Compare canonical snapshots before
// treating a lost server acknowledgement as a conflicting edit.
export function snapshotsEqual(left:Snapshot,right:Snapshot){
  const ordered=(s:Snapshot)=>({...s,games:[...s.games].sort((a,b)=>a.id.localeCompare(b.id)),pools:[...s.pools].sort((a,b)=>a.id.localeCompare(b.id)),draws:[...s.draws].sort((a,b)=>key(a.mode,a.contest).localeCompare(key(b.mode,b.contest)))});
  return canonical(ordered(left))===canonical(ordered(right));
}
export async function readCloudBackup(userId:string):Promise<CloudBackup|null>{
  const {data,error}=await client().from("loteria_vaults").select("revision,updated_at,snapshot").eq("user_id",userId).abortSignal(AbortSignal.timeout(12000)).maybeSingle();
  if(error)throw error;
  return data?parseCloudBackup(data):null;
}
export async function saveCloudBackup(userId:string,snapshot:Snapshot,expectedRevision:number|null):Promise<CloudBackup>{
  // PostgreSQL JSONB cannot store U+0000, including in imported receipt text.
  const sanitized: unknown = JSON.parse(JSON.stringify(snapshot, (_key, value: unknown) =>
    typeof value === "string" ? value.replace(/\u0000/g, "") : value
  ));
  const valid=snapshotSchema.parse(sanitized);
  if(new Blob([JSON.stringify(valid)]).size>MAX_BYTES)throw Error("Backup too large");
  const table=client().from("loteria_vaults");
  const row={snapshot:valid,revision:(expectedRevision??0)+1,updated_at:new Date().toISOString()};
  // A compare-and-swap guards concurrent writers. A new row uses INSERT, not UPSERT.
  const {data,error}=await (expectedRevision===null
    ?table.insert({...row,user_id:userId})
    :table.update(row).eq("user_id",userId).eq("revision",expectedRevision))
    .select("revision,updated_at,snapshot").abortSignal(AbortSignal.timeout(12000)).maybeSingle();
  if(error)throw error;
  if(!data)throw Error("Backup conflict");
  return parseCloudBackup(data);
}
export function snapshotFiles(snapshot:Snapshot){
  const files=new Map<string,string>();
  for(const g of snapshot.games)if(g.sourceFingerprint&&/^[a-f0-9]{64}$/.test(g.sourceFingerprint))files.set(g.sourceFingerprint,g.sourceName||g.sourceFingerprint);
  return files;
}
export async function uploadCloudFiles(userId:string,snapshot:Snapshot){
  const wanted=snapshotFiles(snapshot),files=(await listArchivedFiles()).filter(f=>wanted.has(f.fingerprint));
  let successful=0,failed=0;
  for(const f of files){
    try{const {error}=await client().storage.from(CLOUD_BUCKET).upload(userId+"/"+f.fingerprint,f.blob,{upsert:true,contentType:f.blob.type||"application/octet-stream"});if(error)throw error;successful++;}catch{failed++;}
  }
  return {successful,failed,missing:wanted.size-files.length};
}
export async function downloadCloudFiles(userId:string,snapshot:Snapshot){
  const wanted=snapshotFiles(snapshot),existing=new Set((await listArchivedFiles()).map(f=>f.fingerprint));
  let successful=0,failed=0;
  for(const [fingerprint,name] of wanted){
    if(existing.has(fingerprint))continue;
    try{const {data,error}=await client().storage.from(CLOUD_BUCKET).download(userId+"/"+fingerprint);if(error||!data||await fileFingerprint(data)!==fingerprint)throw Error("Invalid file");
      await archiveFile(new File([data],name,{type:data.type}),fingerprint);successful++;
    }catch{failed++;}
  }
  return {successful,failed,missing:0};
}


// Restore an individual receipt on demand when it was stored on another
// device. Keep the account's private Storage path and verify the hash.
export async function getReceiptFile(fingerprint:string,name:string,userId?:string){
  if(!/^[a-f0-9]{64}$/.test(fingerprint))throw Error("Invalid fingerprint");
  const local=await getArchivedFile(fingerprint).catch(()=>undefined);
  if(local)return local;
  if(!userId)throw Error("Receipt unavailable");
  const {data,error}=await client().storage.from(CLOUD_BUCKET).download(userId+"/"+fingerprint);
  if(error||!data||await fileFingerprint(data)!==fingerprint)throw Error("Receipt unavailable");
  await archiveFile(new File([data],name||fingerprint,{type:data.type}),fingerprint).catch(()=>{});
  return {blob:data,name:name||fingerprint,fingerprint};
}

export async function uploadReceiptFile(userId:string,file:File,fingerprint:string){
  if(!/^[a-f0-9]{64}$/.test(fingerprint)||await fileFingerprint(file)!==fingerprint)throw Error("Invalid receipt");
  const {error}=await client().storage.from(CLOUD_BUCKET).upload(userId+"/"+fingerprint,file,{
    upsert:true,contentType:file.type||"application/octet-stream",
  });
  if(error)throw error;
}
