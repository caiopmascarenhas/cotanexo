import {useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {supabase,authReturnUrl} from "../services/supabase";
export default function CloudAuthForm({recover=false,onCompleted}:{recover?:boolean;onCompleted?:()=>void}){
 const {t}=useTranslation();
 const [mode,setMode]=useState<"login"|"signup"|"reset">("login"),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[confirmation,setConfirmation]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[failed,setFailed]=useState(false);
 async function submit(e:FormEvent){
  e.preventDefault();if(!supabase||busy)return;
  if((recover||mode==="signup")&&password!==confirmation){setFailed(true);setMessage(t("As senhas não coincidem."));return;}
  setBusy(true);setFailed(false);setMessage("");
  try{
   if(recover){const {error}=await supabase.auth.updateUser({password});if(error)throw error;setMessage(t("Senha atualizada."));onCompleted?.();}
   else if(mode==="login"){const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});if(error)throw error;setPassword("");}
   else if(mode==="signup"){const {error}=await supabase.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:authReturnUrl()}});if(error)throw error;setMessage(t("Verifique seu e-mail para confirmar a conta."));setPassword("");}
   else{const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:authReturnUrl()});if(error)throw error;setMessage(t("Se a conta existir, você receberá instruções por e-mail."));}
  }catch{setFailed(true);setMessage(t("Não foi possível concluir. Confira os dados e tente novamente."));}finally{setBusy(false);}
 }
 const change=(next:typeof mode)=>{setMode(next);setMessage("");setPassword("");setConfirmation("");setFailed(false);};
 return <form className="form" onSubmit={submit}>
  {!recover&&<h2>{t(mode==="login"?"Entrar":mode==="signup"?"Criar conta":"Esqueci minha senha")}</h2>}
  {!recover&&mode!=="login"&&<button className="text-btn" type="button" onClick={()=>change("login")}>{t("Voltar para entrar")}</button>}
  {!recover&&<label>{t("E-mail")}<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>}
  {(recover||mode!=="reset")&&<label>{recover?t("Nova senha"):t("Senha")}<input required type="password" minLength={recover||mode==="signup"?8:1} autoComplete={recover||mode==="signup"?"new-password":"current-password"} value={password} onChange={e=>setPassword(e.target.value)}/></label>}
  {(recover||mode==="signup")&&<label>{t("Confirmar senha")}<input required type="password" minLength={8} autoComplete="new-password" value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>}
  {message&&<p role="status" className={failed?"error":"notice"}>{message}</p>}
  <button className="primary" disabled={busy||!supabase} type="submit">{busy?t("Aguarde…"):recover?t("Salvar nova senha"):mode==="login"?t("Entrar"):mode==="signup"?t("Criar conta"):t("Enviar recuperação")}</button>
  {!recover&&mode==="login"&&<div className="form-grid"><button className="secondary" type="button" onClick={()=>change("signup")}>{t("Criar conta")}</button><button className="secondary" type="button" onClick={()=>change("reset")}>{t("Esqueci minha senha")}</button></div>}
 </form>;
}
