import {createContext,useContext,useEffect,useRef,useState} from "react";
import type {User} from "@supabase/supabase-js";
import {useTranslation} from "react-i18next";
import App from "../App";
import {store} from "../app/store";
import {gameSelectors,poolSelectors,hydrateSnapshot,storageFailed,type Snapshot} from "../features/vault";
import {readCloudBackup,saveCloudBackup} from "../services/cloudVault";
import {setVaultScope,downloadBlob} from "../services/localVault";
import {supabase} from "../services/supabase";
import {persistDraft,readDraft,readRecoveries,preserveRecovery,type Draft} from "../services/accountDraft";
import {EMPTY_SNAPSHOT} from "../services/vaultMerge";
import {reconcileDraft,synchronizeVault,type SyncIO} from "../services/vaultSync";
import {ActionButton} from "./Feedback/Feedback";
const empty=EMPTY_SNAPSHOT;
export const currentSnapshot=():Snapshot=>{const v=store.getState().vault;return {version:1,games:gameSelectors.selectAll(v),pools:poolSelectors.selectAll(v.pools),draws:Object.values(v.draws)};};
type Status="loading"|"saved"|"pending"|"error"|"conflict";
type Account={user:User;status:Status;recovery:boolean;flush:()=>Promise<boolean>;logout:()=>Promise<boolean>;reload:()=>Promise<boolean>;refresh:()=>Promise<boolean>;downloadRecovery:()=>Promise<boolean>};
const Context=createContext<Account|null>(null);
export const useAccount=()=>useContext(Context);
export default function AccountWorkspace({user}:{user:User}){
 const {t}=useTranslation();
 const [status,setStatus]=useState<Status>("loading"),[ready,setReady]=useState(false),[attempt,setAttempt]=useState(0),[recovery,setRecovery]=useState(false);
 const discardRef=useRef<()=>Promise<boolean>>(async()=>false);
 const refreshRef=useRef<()=>Promise<boolean>>(async()=>false);
 const flushRef=useRef<()=>Promise<boolean>>(async()=>false);
 const recoveryRef=useRef<()=>Promise<boolean>>(async()=>false);
 useEffect(()=>{
  let active=true,initialized=false,hydrating=false,draft:Draft={snapshot:empty,base:empty,revision:null,dirty:false},last="";
  let timer:ReturnType<typeof setTimeout>|undefined,unsubscribe=()=>{},running:Promise<boolean>|null=null;
  const id=user.id;
  setReady(false);setStatus("loading");setRecovery(false);setVaultScope(id);store.dispatch(hydrateSnapshot(empty));
  function statusNow(value:Status){if(active)setStatus(value);}
  function persist(){void persistDraft(id,draft).then(ok=>{if(active)store.dispatch(storageFailed(!ok));});}
  function install(next:Draft){
   draft=next;hydrating=true;
   store.dispatch(hydrateSnapshot(next.snapshot));last=JSON.stringify(currentSnapshot());hydrating=false;
   persist();statusNow(next.dirty?"pending":"saved");
  }
  async function preserve(snapshot:Snapshot){
   const ok=await preserveRecovery(id,snapshot);
   if(ok&&active)setRecovery(true);
   return ok;
  }
  const io:SyncIO={
   active:()=>active,getDraft:()=>draft,
   read:()=>readCloudBackup(id),save:(snapshot,revision)=>saveCloudBackup(id,snapshot,revision),
   install,update:(next)=>{draft=next;persist();statusNow(next.dirty?"pending":"saved");},
   preserve,status:statusNow,
  };
  function cycle(pull:boolean){clearTimeout(timer);return synchronizeVault(io,pull);}
  function request(pull=false):Promise<boolean>{
   if(!active||!initialized)return Promise.resolve(false);
   if(running)return running.then(ok=>{if(!active)return false;return (ok&&(draft.dirty||pull))?request(pull):ok;});
   running=cycle(pull).finally(()=>{running=null;});
   return running;
  }
  flushRef.current=()=>request(false);
  refreshRef.current=()=>request(true);
  discardRef.current=async()=>{
   if(!active||!initialized)return false;
   if(running)await running;
   if(!active)return false;
   const before=draft;
   try{
    const remote=await readCloudBackup(id);
    if(!active||draft!==before||running)return false;
    install({snapshot:remote?.snapshot??empty,base:remote?.snapshot??empty,revision:remote?.revision??null,dirty:false});
    return true;
   }catch{return false;}
  };
  recoveryRef.current=async()=>{
   const rows=await readRecoveries(id);
   if(!active||!rows.length)return false;
   // Each backup is a valid, individually importable snapshot; also retain
   // all backups locally for comparison and repeated export.
   rows.forEach(r=>downloadBlob(new Blob([JSON.stringify(r.snapshot,null,2)],{type:"application/json"}),"cotanexo-recuperacao-"+r.createdAt.replace(/[:.]/g,"-")+".json"));
   return true;
  };
  void (async()=>{
   const [cached,backups]=await Promise.all([readDraft(id),readRecoveries(id)]);
   if(!active)return;
   if(backups.length)setRecovery(true);
   let offline=false;
   if(cached)draft=cached;
   try{
    const remote=await readCloudBackup(id);
    if(!active)return;
    if(!await reconcileDraft(io,remote))statusNow("conflict");
   }catch{
    if(!active)return;
    if(!cached){statusNow("error");return;}
    offline=true;
   }
   if(!active)return;
   hydrating=true;store.dispatch(hydrateSnapshot(draft.snapshot));last=JSON.stringify(currentSnapshot());hydrating=false;
   setReady(true);initialized=true;
   if(offline)statusNow("error");else if(draft.dirty&&draft.base)statusNow("pending");
   persist();
   unsubscribe=store.subscribe(()=>{
    if(!active||!initialized||hydrating)return;
    const snapshot=currentSnapshot(),serial=JSON.stringify(snapshot);if(serial===last)return;last=serial;
    draft={...draft,snapshot,dirty:true};persist();statusNow("pending");clearTimeout(timer);timer=setTimeout(()=>void request(false),650);
   });
   if(draft.dirty&&!offline)void request(true);
  })();
  const wake=()=>{if(initialized&&document.visibilityState==="visible")void request(true);};
  // Realtime events are invalidation signals only; the existing revision-aware
  // synchronization remains authoritative and preserves unsaved local changes.
  let realtimeTimer:ReturnType<typeof setTimeout>|undefined;
  const remoteChange=(revision:unknown)=>{
   if(!active||!initialized||(typeof revision==="number"&&draft.revision!==null&&revision<=draft.revision))return;
   clearTimeout(realtimeTimer);realtimeTimer=setTimeout(()=>{if(active&&initialized)void request(true);},150);
  };
  const channel=supabase?.channel("cotanexo-vault-"+id+"-"+crypto.randomUUID())
   .on("postgres_changes",{event:"INSERT",schema:"public",table:"loteria_vaults",filter:"user_id=eq."+id},payload=>remoteChange(payload.new.revision))
   .on("postgres_changes",{event:"UPDATE",schema:"public",table:"loteria_vaults",filter:"user_id=eq."+id},payload=>remoteChange(payload.new.revision))
   .subscribe(state=>{if(state==="SUBSCRIBED"&&initialized)remoteChange(undefined);});
  const poll=setInterval(wake,15000);
  window.addEventListener("focus",wake);window.addEventListener("online",wake);document.addEventListener("visibilitychange",wake);
  const unload=(event:BeforeUnloadEvent)=>{if(draft.dirty){event.preventDefault();event.returnValue="";}};
  window.addEventListener("beforeunload",unload);
  return()=>{active=false;clearInterval(poll);clearTimeout(realtimeTimer);if(channel)void supabase?.removeChannel(channel);clearTimeout(timer);unsubscribe();window.removeEventListener("focus",wake);window.removeEventListener("online",wake);document.removeEventListener("visibilitychange",wake);window.removeEventListener("beforeunload",unload);flushRef.current=async()=>false;refreshRef.current=async()=>false;};
 },[user.id,attempt]);
 async function logout(){await flushRef.current();const {error}=await supabase!.auth.signOut({scope:"local"});return !error;}
 if(!ready&&status==="error")return <main className="account-page"><section className="panel account-card"><h1>CotaNexo</h1><p role="status">{t("Não foi possível consultar a nuvem.")}</p><button className="primary" onClick={()=>setAttempt(x=>x+1)}>{t("Tentar novamente")}</button><ActionButton className="secondary" onClick={()=>void supabase?.auth.signOut({scope:"local"})}>{t("Sair da conta")}</ActionButton></section></main>;
 return <Context.Provider value={{user,status,recovery,flush:()=>flushRef.current(),logout,reload:()=>discardRef.current(),refresh:()=>refreshRef.current(),downloadRecovery:()=>recoveryRef.current()}}><App loading={!ready}/></Context.Provider>;
}
