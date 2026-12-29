import {snapshotSchema,type Snapshot} from "../features/vault";
import {readAccountDraft,writeAccountDraft,appendAccountRecovery} from "./localVault";
export type Draft={snapshot:Snapshot;revision:number|null;dirty:boolean;base?:Snapshot};
export type Recovery={id:string;createdAt:string;snapshot:Snapshot};
const legacyKey=(id:string)=>"cotanexo:draft:"+id;
function tabId(){
 try{const existing=sessionStorage.getItem("cotanexo:tab");if(existing)return existing;
 const id=crypto.randomUUID();sessionStorage.setItem("cotanexo:tab",id);return id;}catch{return crypto.randomUUID();}
}
const slot="draft:"+tabId();
const key=(id:string)=>legacyKey(id)+":"+slot;
const recoveryKey=(id:string)=>legacyKey(id)+":recoveries";
const pendingKey=(id:string)=>legacyKey(id)+":pending-slot";
function parse(raw:unknown):Draft|null{
 const v=raw as Draft|null;
 if(!v||typeof v.dirty!=="boolean"||(v.revision!==null&&(!Number.isSafeInteger(v.revision)||v.revision<1)))return null;
 const result=snapshotSchema.safeParse(v.snapshot),base=snapshotSchema.safeParse(v.base);
 return result.success?{snapshot:result.data,revision:v.revision,dirty:v.dirty,base:base.success?base.data:undefined}:null;
}
export async function readDraft(id:string){
 try{const value=parse(JSON.parse(sessionStorage.getItem(key(id))??"null"));if(value)return value;}catch{}
 try{const value=parse(JSON.parse(localStorage.getItem(key(id))??"null"));if(value)return value;}catch{}
 try{const value=parse(await readAccountDraft(id,slot));if(value)return value;}catch{}
 // Recover a closed tab’s most recent pending draft if there is no draft for this tab.
 try{const pending=localStorage.getItem(pendingKey(id));if(pending&&pending!==slot){const value=parse(JSON.parse(localStorage.getItem(legacyKey(id)+":"+pending)??"null"))??parse(await readAccountDraft(id,pending));if(value?.dirty)return value;}}catch{}
 // One-time migration of the previous shared draft. Do not replay it in later
 // tabs once it has been recovered into a tab-specific slot.
 try{if(localStorage.getItem(legacyKey(id)+":migrated")){try{return parse(await readAccountDraft(id,"clean"));}catch{return null;}}
 const value=parse(JSON.parse(localStorage.getItem(legacyKey(id))??"null"));if(value)return value;}catch{}
 try{return parse(await readAccountDraft(id));}catch{return null;}
}
const writes=new Map<string,Promise<unknown>>();
export function persistDraft(id:string,draft:Draft){
 let local=false;try{sessionStorage.setItem(key(id),JSON.stringify(draft));local=true;try{localStorage.removeItem(key(id));}catch{}}catch{try{localStorage.setItem(key(id),JSON.stringify(draft));local=true;}catch{}}
 try{if(draft.dirty)localStorage.setItem(pendingKey(id),slot);else if(localStorage.getItem(pendingKey(id))===slot)localStorage.removeItem(pendingKey(id));}catch{}
 const task=(writes.get(id)??Promise.resolve()).catch(()=>{}).then(async()=>{await writeAccountDraft(id,draft,slot);if(!draft.dirty)await writeAccountDraft(id,draft,"clean").catch(()=>{});});
 writes.set(id,task);
 const migrated=()=>{try{localStorage.setItem(legacyKey(id)+":migrated","1");localStorage.removeItem(legacyKey(id));}catch{}};
 return task.then(()=>{migrated();if(!local){try{sessionStorage.removeItem(key(id));}catch{}}return true;},()=>{if(local)migrated();return local;});
}
export async function readRecoveries(id:string):Promise<Recovery[]>{
 const parseList=(raw:unknown):Recovery[]=>Array.isArray(raw)?raw.filter(x=>typeof x?.id==="string"&&typeof x.createdAt==="string"&&snapshotSchema.safeParse(x.snapshot).success):[];
 let disk:Recovery[]=[],fallback:Recovery[]=[];
 try{disk=parseList(await readAccountDraft(id,"recoveries"));}catch{}
 try{fallback=parseList(JSON.parse(localStorage.getItem(recoveryKey(id))??"null"));}catch{}
 return [...new Map([...disk,...fallback].map(r=>[r.id,r])).values()];
}
export async function preserveRecovery(id:string,snapshot:Snapshot):Promise<boolean>{
 const entry={id:crypto.randomUUID(),createdAt:new Date().toISOString(),snapshot};
 try{await appendAccountRecovery(id,entry);return true;}catch{}
 try{const rows=await readRecoveries(id);rows.push(entry);localStorage.setItem(recoveryKey(id),JSON.stringify(rows));return true;}catch{return false;}
}
