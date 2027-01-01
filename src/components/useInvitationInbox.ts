import {useCallback,useEffect,useRef,useState} from "react";
import {listFriends,type Friend} from "../services/friends";
import {listInvites,listReceivedItems,INVITATIONS_CHANGED,type Invite} from "../services/invitations";
import {INBOX_CHANGED,notifyInboxChanged,pendingInvitationCounts} from "../services/inbox";
import {supabase} from "../services/supabase";

import {receivedCatalog,type ReceivedShare,type ReceivedGame} from "../domain/sharedRecords";

type State={scope:string|undefined;friends:Friend[];items:Invite[];loading:boolean;friendsFailed:boolean;invitesFailed:boolean;sharedFailed:boolean;receivedShares:ReceivedShare[];receivedGames:ReceivedGame[]};
const blank=(scope:string|undefined):State=>({scope,friends:[],items:[],loading:!!scope,friendsFailed:false,invitesFailed:false,sharedFailed:false,receivedShares:[],receivedGames:[]});
export type InvitationInbox=State&{counts:ReturnType<typeof pendingInvitationCounts>;refresh:(visible?:boolean)=>Promise<void>};

export function useInvitationInbox(userId:string|undefined):InvitationInbox{
 const [state,setState]=useState<State>(()=>blank(userId));
 const requestRef=useRef<(visible:boolean)=>Promise<void>>(async()=>{});
 const refresh=useCallback((visible=true)=>requestRef.current(visible),[]);
 useEffect(()=>{
  setState(blank(userId));
  if(!userId||!supabase)return;
  let active=true,running:Promise<void>|null=null,queued=false;
  let debounce:ReturnType<typeof setTimeout>|undefined;
  function request(visible:boolean):Promise<void>{
   if(!active)return Promise.resolve();
   if(visible)setState(old=>({...old,loading:true}));
   if(running){queued=true;return running;}
   running=(async()=>{
    do{
     queued=false;
     const [friends,items,shared]=await Promise.allSettled([listFriends(),listInvites(),listReceivedItems()]);
     let catalog={shares:[] as ReceivedShare[],games:[] as ReceivedGame[]},sharedFailed=items.status==="rejected"||shared.status==="rejected";
     if(items.status==="fulfilled"&&shared.status==="fulfilled"){try{catalog=receivedCatalog(userId,items.value,shared.value);}catch{sharedFailed=true;}}
     if(!active)return;
     setState(old=>({
      scope:userId,
      friends:friends.status==="fulfilled"?friends.value:old.friends,
      items:items.status==="fulfilled"?items.value:old.items,
      friendsFailed:friends.status==="rejected",invitesFailed:items.status==="rejected",
      loading:queued&&old.loading,sharedFailed,receivedShares:catalog.shares,receivedGames:catalog.games,
     }));
    }while(active&&queued);
   })().finally(()=>{running=null;});
   return running;
  }
  requestRef.current=request;
  const immediate=()=>{void request(false);};
  const wake=()=>{if(document.visibilityState==="visible")immediate();};
  const event=()=>{clearTimeout(debounce);debounce=setTimeout(immediate,120);};
  // The RPC/table reads are authoritative. Realtime only invalidates, and
  // focus, reconnect and polling work even if changes subscription fails.
  const channel=supabase.channel("cotanexo-inbox-"+userId+"-"+crypto.randomUUID())
   .on("postgres_changes",{event:"*",schema:"public",table:"cotanexo_inbox_signal",filter:"user_id=eq."+userId},()=>notifyInboxChanged())
   .subscribe(status=>{if(status==="SUBSCRIBED"||status==="CHANNEL_ERROR"||status==="TIMED_OUT")event();});
  void request(true);
  const timer=setInterval(wake,12000);
  window.addEventListener(INBOX_CHANGED,event);
  window.addEventListener(INVITATIONS_CHANGED,event);
  window.addEventListener("focus",wake);
  window.addEventListener("online",immediate);
  document.addEventListener("visibilitychange",wake);
  return()=>{
   active=false;requestRef.current=async()=>{};
   clearTimeout(debounce);clearInterval(timer);
   window.removeEventListener(INBOX_CHANGED,event);
   window.removeEventListener(INVITATIONS_CHANGED,event);
   window.removeEventListener("focus",wake);window.removeEventListener("online",immediate);
   document.removeEventListener("visibilitychange",wake);
   void supabase?.removeChannel(channel);
  };
 },[userId]);
 const scoped=state.scope===userId?state:blank(userId);
 return {...scoped,counts:pendingInvitationCounts(scoped.friends,scoped.items,userId),refresh};
}
