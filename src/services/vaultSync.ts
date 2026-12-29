import type {Snapshot} from "../features/vault";
import type {Draft} from "./accountDraft";
import {snapshotsEqual,type CloudBackup} from "./cloudVault";
import {EMPTY_SNAPSHOT,mergeVault} from "./vaultMerge";
export type SyncStatus="saved"|"pending"|"error"|"conflict";
export type SyncIO={
 active:()=>boolean;
 getDraft:()=>Draft;
 read:()=>Promise<CloudBackup|null>;
 save:(snapshot:Snapshot,revision:number|null)=>Promise<CloudBackup>;
 install:(draft:Draft)=>void;
 update:(draft:Draft)=>void;
 preserve:(snapshot:Snapshot)=>Promise<boolean>;
 status:(status:SyncStatus)=>void;
};
export async function reconcileDraft(io:SyncIO,remote:CloudBackup|null):Promise<boolean>{
 if(!io.active())return false;
 const previous=io.getDraft(),cloud=remote?.snapshot??EMPTY_SNAPSHOT,revision=remote?.revision??null;
 if(!previous.dirty||snapshotsEqual(previous.snapshot,cloud)){
  if(previous.dirty||previous.revision!==revision||!snapshotsEqual(previous.snapshot,cloud))io.install({snapshot:cloud,base:cloud,revision,dirty:false});
  else io.status("saved");
  return true;
 }
 if(previous.revision===revision&&(!previous.base||snapshotsEqual(previous.base,cloud))){
  if(!previous.base)io.update({...previous,base:cloud});
  return true;
 }
 // Baseless legacy changes may include deleted records. Save a recovery
 // copy instead of guessing whether older records are legitimate additions.
 const result=previous.base?mergeVault(previous.base,previous.snapshot,cloud):{snapshot:cloud,conflicts:1};
 if(result.conflicts){
  if(!await io.preserve(previous.snapshot)){io.status("conflict");return false;}
  if(!io.active()||io.getDraft()!==previous)return false;
 }
 io.install({snapshot:result.snapshot,base:cloud,revision,dirty:!snapshotsEqual(result.snapshot,cloud)});
 return true;
}
export async function synchronizeVault(io:SyncIO,pull:boolean):Promise<boolean>{
 if(!io.active())return false;
 if(!pull&&!io.getDraft().dirty)return true;
 for(let attempt=0;attempt<4&&io.active();attempt++){
  try{
   const remote=await io.read();
   if(!await reconcileDraft(io,remote))return false;
   const draft=io.getDraft();
   if(!draft.dirty)return true;
   const saving=draft.snapshot,revision=draft.revision;
   try{
    const saved=await io.save(saving,revision);
    if(!io.active())return false;
    const latest=io.getDraft();
    if(latest.snapshot===saving)io.install({snapshot:saved.snapshot,base:saved.snapshot,revision:saved.revision,dirty:false});
    else io.update({...latest,base:saved.snapshot,revision:saved.revision,dirty:!snapshotsEqual(latest.snapshot,saved.snapshot)});
    if(!io.getDraft().dirty)return true;
   }catch{
    const actual=await io.read();
    if(!io.active())return false;
    if((actual?.revision??null)===revision&&snapshotsEqual(draft.base??EMPTY_SNAPSHOT,actual?.snapshot??EMPTY_SNAPSHOT)){io.status("error");return false;}
    if(!await reconcileDraft(io,actual))return false;
    if(!io.getDraft().dirty)return true;
   }
  }catch{io.status("error");return false;}
 }
 io.status(io.getDraft().dirty?"pending":"saved");return !io.getDraft().dirty;
}
