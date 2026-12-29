import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {useAccount,currentSnapshot} from "./AccountWorkspace";
import {supabase} from "../services/supabase";
import {accountNickname,normalizeNickname,profileNameChanges} from "../domain/accountProfile";
import {useAppDispatch} from "../app/hooks";
import {importSnapshot} from "../features/vault";
import {ActionButton} from "./Feedback/Feedback";

export default function ProfileSettings(){
 const account=useAccount(),{t}=useTranslation(),dispatch=useAppDispatch();
 const saved=accountNickname(account?.user);
 const [name,setName]=useState(saved),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState(""),[failed,setFailed]=useState(false);
 useEffect(()=>{setName(saved);},[saved]);
 if(!account)return null;
 async function save(e:React.FormEvent){
  e.preventDefault();
  if(!account||!supabase||busy)return;
  const nickname=normalizeNickname(name);
  if(!nickname){setFailed(true);setMessage(t("Informe seu apelido."));return;}
  setBusy(true);setMessage("");setFailed(false);
  let profileSaved=false;
  try{
   if(!await account.refresh())throw Error("sync");
   if(saved!==nickname){
    const {data,error}=await supabase.auth.updateUser({data:{nickname}});
    if(error||accountNickname(data.user??undefined)!==nickname)throw Error("profile");
   }
   profileSaved=true;
   const patch=profileNameChanges(currentSnapshot(),account.user.id,nickname);
   if(patch.pools.length||patch.games.length)dispatch(importSnapshot(patch));
   if(!await account.flush())throw Error("sync");
   const remaining=profileNameChanges(currentSnapshot(),account.user.id,nickname);
   if(remaining.pools.length||remaining.games.length)throw Error("sync");
   setName(nickname);setMessage(t("Apelido atualizado."));
  }catch{
   setFailed(true);setMessage(t(profileSaved?"Apelido salvo na conta. Tente salvar novamente para atualizar os jogos e bolões.":"Não foi possível concluir. Confira os dados e tente novamente."));
  }finally{setBusy(false);}
 }
 return <form className="profile-settings form" onSubmit={save}>
  <h3>{t("Meu perfil")}</h3>
  <label>{t("Apelido")}<input required maxLength={100} autoComplete="nickname" value={name} disabled={busy} onChange={e=>{setName(e.target.value);setMessage("");}} placeholder={t("Informe seu apelido.")}/></label>
  <small>{t("Seu apelido será utilizado nos jogos e bolões em que você participa como organizador.")}</small>
  <div className="profile-email"><small>{t("E-mail")}</small><span>{account.user.email}</span></div>
  {message&&<p role="status" className={failed?"error":"notice"}>{message}</p>}
  <ActionButton type="submit" className="secondary wide" busy={busy}>{t("Salvar apelido")}</ActionButton>
 </form>;
}
