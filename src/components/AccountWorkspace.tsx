import {createContext,useContext,useEffect,useRef,useState} from "react";
import {AccountSkeleton} from "./Feedback/Feedback";
import type {User} from "@supabase/supabase-js";
import {useTranslation} from "react-i18next";
import App from "../App";
import {store} from "../app/store";
import {gameSelectors,poolSelectors,hydrateSnapshot,storageFailed,type Snapshot} from "../features/vault";
import {readCloudBackup,saveCloudBackup,snapshotsEqual} from "../services/cloudVault";
import {setVaultScope} from "../services/localVault";
import {supabase} from "../services/supabase";
import {persistDraft,readDraft,type Draft} from "../services/accountDraft";
const empty:Snapshot={version:1,games:[],pools:[],draws:[]};
export const currentSnapshot=():Snapshot=>{const v=store.getState().vault;return {version:1,games:gameSelectors.selectAll(v),pools:poolSelectors.selectAll(v.pools),draws:Object.values(v.draws)};};
type Status="loading"|"saved"|"pending"|"error"|"conflict";
type Account={user:User;status:Status;flush:()=>Promise<boolean>;logout:()=>Promise<boolean>;reload:()=>Promise<boolean>;refresh:()=>Promise<boolean>};
const Context=createContext<Account|null>(null);
export const useAccount=()=>useContext(Context);
export default function AccountWorkspace({user}:{user:User}){
 const {t}=useTranslation();
 const [status,setStatus]=useState<Status>("loading"),[ready,setReady]=useState(false),[attempt,setAttempt]=useState(0);
 const discardRef=useRef<()=>Promise<boolean>>(async()=>false);
 const refreshRef=useRef<()=>Promise<boolean>>(async()=>false);
 const flushRef=useRef<()=>Promise<boolean>>(async()=>false);
 useEffect(()=>{
  let active=true, draft:Draft={snapshot:empty,revision:null,dirty:false}, last="",timer:ReturnType<typeof setTimeout>|undefined,unsubscribe=()=>{}, running:Promise<boolean>|null=null, conflict=false, initialized=false;
  const id=user.id;
  setReady(false);setStatus("loading");setVaultScope(id);store.dispatch(hydrateSnapshot(empty));
  function persist(){void persistDraft(id,draft).then(ok=>{if(active)store.dispatch(storageFailed(!ok));});}
  function flush():Promise<boolean>{
   if(!active||conflict)return Promise.resolve(false);
   if(running)return running.then(ok=>ok&&draft.dirty?flush():ok);
   if(!draft.dirty)return Promise.resolve(true);
   clearTimeout(timer);const saving=draft.snapshot,revision=draft.revision;
   running=(async()=>{
    try{
     const saved=await saveCloudBackup(id,saving,revision);
     // A request started under an earlier account cannot write another user's row (RLS).
     draft={snapshot:draft.snapshot,revision:saved.revision,dirty:draft.snapshot!==saving};persist();
     if(active)setStatus(draft.dirty?"pending":"saved");return true;
    }catch{
     if(active){
      try{
       const remote=await readCloudBackup(id);
       if(remote&&snapshotsEqual(remote.snapshot,saving)){
        draft={snapshot:draft.snapshot,revision:remote.revision,dirty:draft.snapshot!==saving};
        persist();if(active)setStatus(draft.dirty?"pending":"saved");return true;
       }
       if((remote?.revision??null)!==revision)conflict=true;
      }catch{}
      if(active)setStatus(conflict?"conflict":"error");
     }
     return false;
    }finally{running=null;}
   })();
   return running.then(ok=>ok&&draft.dirty&&active?flush():ok);
  }
  flushRef.current=flush;
  async function pull(discard=false){
   if(!active||!initialized||running||(!discard&&(draft.dirty||conflict)))return false;
   const before=draft;
   try{const remote=await readCloudBackup(id);
    if(!active||running||draft!==before)return false;
    if(!discard&&(remote?.revision??null)===draft.revision)return true;
    draft={snapshot:remote?.snapshot??empty,revision:remote?.revision??null,dirty:false};conflict=false;
    // Suppress the subscriber during hydration, including normalized snapshots.
    last=JSON.stringify(draft.snapshot);initialized=false;
    store.dispatch(hydrateSnapshot(draft.snapshot));last=JSON.stringify(currentSnapshot());initialized=true;
    persist();setStatus("saved");return true;
   }catch{return false;}
  }
  discardRef.current=()=>pull(true);
  refreshRef.current=()=>pull();
  void (async()=>{
   const cached=await readDraft(id);
   let offline=false;
   try{
    const remote=await readCloudBackup(id);
    if(!active)return;
    const rev=remote?.revision??null;
    if(cached?.dirty&&remote&&snapshotsEqual(cached.snapshot,remote.snapshot)){
     draft={snapshot:remote.snapshot,revision:rev,dirty:false};
    }else if(cached?.dirty){draft=cached;conflict=cached.revision!==rev;}
    else draft={snapshot:remote?.snapshot??empty,revision:rev,dirty:false};
   }catch{
    if(!active)return;
    if(!cached){setStatus("error");return;}
    draft=cached;offline=true;
   }
   if(!active)return;
   store.dispatch(hydrateSnapshot(draft.snapshot));last=JSON.stringify(currentSnapshot());setReady(true);
   setStatus(conflict?"conflict":draft.dirty?"pending":offline?"error":"saved");
   persist();
   unsubscribe=store.subscribe(()=>{
    if(!active||!initialized)return;const snapshot=currentSnapshot(),serial=JSON.stringify(snapshot);if(serial===last)return;last=serial;
    draft={...draft,snapshot,dirty:true};persist();setStatus(conflict?"conflict":"pending");clearTimeout(timer);timer=setTimeout(()=>void flush(),650);
   });
   initialized=true;
   if(draft.dirty&&!conflict)void flush();
  })();
  const online=()=>void flush().then(ok=>{if(ok)void pull();});
  const focus=()=>{void pull();};
  const poll=setInterval(focus,15000);
  window.addEventListener("focus",focus);
  const unload=(event:BeforeUnloadEvent)=>{if(draft.dirty){event.preventDefault();event.returnValue="";}};
  window.addEventListener("online",online);window.addEventListener("beforeunload",unload);
  return()=>{active=false;clearInterval(poll);window.removeEventListener("focus",focus);unsubscribe();clearTimeout(timer);window.removeEventListener("online",online);window.removeEventListener("beforeunload",unload);flushRef.current=async()=>false;};
 },[user.id,attempt]);
 async function logout(){await flushRef.current();const {error}=await supabase!.auth.signOut({scope:"local"});return !error;}
 if(!ready&&status!=="error")return <AccountSkeleton workspace/>;
 if(!ready)return <main className="account-page"><section className="panel account-card"><h1>CotaNexo</h1><p role="status">{t(status==="error"?"Não foi possível consultar a nuvem.":"Aguarde…")}</p>{status==="error"&&<><button className="primary" onClick={()=>setAttempt(x=>x+1)}>{t("Tentar novamente")}</button><button className="secondary" onClick={()=>void supabase?.auth.signOut({scope:"local"})}>{t("Sair da conta")}</button></>}</section></main>;
 return <Context.Provider value={{user,status,flush:()=>flushRef.current(),logout,reload:()=>discardRef.current(),refresh:()=>refreshRef.current()}}><App/></Context.Provider>;
}
