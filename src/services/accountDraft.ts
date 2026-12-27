import {snapshotSchema,type Snapshot} from "../features/vault";
import {readAccountDraft,writeAccountDraft} from "./localVault";
export type Draft={snapshot:Snapshot;revision:number|null;dirty:boolean};
const key=(id:string)=>"cotanexo:draft:"+id;
function parse(raw:unknown):Draft|null{
 const v=raw as Draft|null;
 if(!v||typeof v.dirty!=="boolean"||(v.revision!==null&&(!Number.isSafeInteger(v.revision)||v.revision<1)))return null;
 const result=snapshotSchema.safeParse(v.snapshot);return result.success?{...v,snapshot:result.data}:null;
}
export async function readDraft(id:string){
 try{const value=parse(JSON.parse(localStorage.getItem(key(id))??"null"));if(value)return value;}catch{}
 try{return parse(await readAccountDraft(id));}catch{return null;}
}
const writes=new Map<string,Promise<unknown>>();
export function persistDraft(id:string,draft:Draft){
 // Synchronous fallback protects edits before the tab is closed.
 let local=false;try{localStorage.setItem(key(id),JSON.stringify(draft));local=true;}catch{}
 const task=(writes.get(id)??Promise.resolve()).catch(()=>{}).then(()=>writeAccountDraft(id,draft));
 writes.set(id,task);
 return task.then(()=>{if(!local){try{localStorage.removeItem(key(id));}catch{}}return true;},()=>local);
}
