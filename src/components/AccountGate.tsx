import {useEffect,useState} from "react";
import type {Session} from "@supabase/supabase-js";
import {TicketCheck,LoaderCircle} from "lucide-react";
import {useTranslation} from "react-i18next";
import {supabase,recoveryLink,initialAuthLink} from "../services/supabase";
import CloudAuthForm from "./CloudAuthForm";
import AccountWorkspace from "./AccountWorkspace";
import "./account.css";
import {usePreferences} from "./Preferences";
export default function AccountGate(){
 const {t}=useTranslation();
 usePreferences();
 const [session,setSession]=useState<Session|null>(null),[ready,setReady]=useState(false),[recovery,setRecovery]=useState(recoveryLink);
 useEffect(()=>{
  if(!supabase){setReady(true);return;}
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,next)=>{
   setSession(next);setReady(true);
   if(event==="PASSWORD_RECOVERY"){
    setRecovery(true);
    try{if(next)sessionStorage.setItem("cotanexo:recovery",next.user.id);}catch{}
   }
   if(event==="INITIAL_SESSION"){
    try{setRecovery(!!next&&(recoveryLink||sessionStorage.getItem("cotanexo:recovery")===next.user.id));}catch{if(!next)setRecovery(false);}
   }
   if(event==="SIGNED_OUT"){setRecovery(false);try{sessionStorage.removeItem("cotanexo:recovery");}catch{}}
  });
  return()=>subscription.unsubscribe();
 },[]);
 if(!ready)return <main className="account-page account-loading" role="status" aria-label={t("Aguarde…")}><LoaderCircle size={32} aria-hidden="true"/></main>;
 if(ready&&session&&!recovery)return <AccountWorkspace key={session.user.id} user={session.user}/>;
 return <main className="account-page"><section className="panel account-card">
 <div className="account-brand"><span className="logo"><TicketCheck size={30}/></span><strong>CotaNexo</strong></div>
 <><h1>{t(recovery&&session?"Nova senha":"Sua conta CotaNexo")}</h1><p>{t("Organize seus jogos e bolões com segurança, em qualquer dispositivo.")}</p>
 <CloudAuthForm recover={recovery&&!!session} linkError={!!initialAuthLink.error} onCompleted={()=>{setRecovery(false);try{sessionStorage.removeItem("cotanexo:recovery");}catch{}}}/></>
 </section></main>;
}
