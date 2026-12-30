import {useId,useState,type FormEvent} from "react";
import {ChevronLeft,Eye,EyeOff} from "lucide-react";
import {ActionButton} from "./Feedback/Feedback";
import {useTranslation} from "react-i18next";
import {supabase,authReturnUrl} from "../services/supabase";
import {normalizeNickname} from "../domain/accountProfile";
import {authErrorMessage} from "../services/authLinks";
import {signUpForConfirmation,confirmEmailCode,pendingEmailConfirmation,rememberEmailConfirmation} from "../services/emailConfirmation";
function PasswordField({label,value,onChange,minLength,autoComplete}:{label:string;value:string;onChange:(value:string)=>void;minLength:number;autoComplete:"new-password"|"current-password"}){
 const {t}=useTranslation(),id=useId();
 const [visible,setVisible]=useState(false);
 const action=visible?t("Ocultar senha"):t("Mostrar senha");
 return <div className="auth-password-field">
  <label htmlFor={id}>{label}</label>
  <div className="auth-password-input">
   <input id={id} required type={visible?"text":"password"} minLength={minLength} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} value={value} onChange={e=>onChange(e.target.value)}/>
   <button className="icon-btn auth-password-toggle" type="button" aria-label={action} title={action} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={20} aria-hidden="true"/>:<Eye size={20} aria-hidden="true"/>}</button>
  </div>
 </div>;
}
export default function CloudAuthForm({recover=false,onCompleted,linkError=false}:{recover?:boolean;onCompleted?:()=>void;linkError?:boolean}){
 const {t}=useTranslation();
 const [mode,setMode]=useState<"login"|"signup"|"reset"|"verify"|"reset-code">(()=>pendingEmailConfirmation()?"verify":"login"),[email,setEmail]=useState(pendingEmailConfirmation),[nickname,setNickname]=useState(""),[password,setPassword]=useState(""),[confirmation,setConfirmation]=useState(""),[code,setCode]=useState(""),[busy,setBusy]=useState<"submit"|"resend"|null>(null),[message,setMessage]=useState(linkError?t("O código ou link expirou. Solicite outro."):""),[failed,setFailed]=useState(linkError);
 const codeMode=mode==="verify"||mode==="reset-code";
 function openVerification(address:string){
  setEmail(address.trim());rememberEmailConfirmation(address);
  setMode("verify");setPassword("");setConfirmation("");setCode("");setFailed(false);
  setMessage(t("Verifique seu e-mail para confirmar a conta."));
 }
 async function requestCode(){
  if(!supabase||busy||!email.trim())return;
  setBusy("resend");setFailed(false);setMessage("");
  try{
   const {error}=mode==="reset-code"
     ?await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:authReturnUrl()})
     :await supabase.auth.resend({type:"signup",email:email.trim(),options:{emailRedirectTo:authReturnUrl()}});
   if(error)throw error;
   if(mode==="verify")rememberEmailConfirmation(email);
   setCode("");setMessage(t("Se a conta existir, você receberá instruções por e-mail."));
  }catch(error){setFailed(true);setMessage(t(authErrorMessage(error)));}finally{setBusy(null);}
 }
 async function submit(e:FormEvent){
  e.preventDefault();if(!supabase||busy)return;
  if(!recover&&mode==="signup"&&!normalizeNickname(nickname)){setFailed(true);setMessage(t("Informe seu apelido."));return;}
  if((recover||mode==="signup")&&password!==confirmation){setFailed(true);setMessage(t("As senhas não coincidem."));return;}
  setBusy("submit");setFailed(false);setMessage("");
  try{
   if(recover){const {error}=await supabase.auth.updateUser({password});if(error)throw error;setMessage(t("Senha atualizada."));onCompleted?.();}
   else if(mode==="login"){
    const {error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
    if(error?.code==="email_not_confirmed"){openVerification(email);return;}
    if(error)throw error;rememberEmailConfirmation("");setPassword("");
   }
   else if(mode==="signup"){
    const result=await signUpForConfirmation(supabase.auth,{email,password,nickname,redirectTo:authReturnUrl()});
    setConfirmation("");setPassword("");
    if(result.awaitingCode)openVerification(result.email);
   }
   else if(mode==="verify"){
    const result=await confirmEmailCode(supabase.auth,email,code);
    setCode("");
    if(!result.authenticated){setMode("login");setMessage(t("E-mail confirmado. Entre com sua senha."));}
   }
   else if(mode==="reset-code"){const {error}=await supabase.auth.verifyOtp({email:email.trim(),token:code.trim(),type:"recovery"});if(error)throw error;setCode("");}
   else{const {error}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:authReturnUrl()});if(error)throw error;setMode("reset-code");setMessage(t("Se a conta existir, você receberá instruções por e-mail."));}
  }catch(error){setFailed(true);setMessage(t(authErrorMessage(error)));}finally{setBusy(null);}
 }
 const change=(next:typeof mode)=>{if(next!=="verify")rememberEmailConfirmation("");setMode(next);setMessage("");setPassword("");setConfirmation("");setCode("");setFailed(false);};
 return <form className="form auth-form" onSubmit={submit}>
  {!recover&&<div className="auth-form-heading">
   {mode!=="login"&&<button className="icon-btn auth-back" type="button" disabled={!!busy} aria-label={t("Voltar")} title={t("Voltar")} onClick={()=>change("login")}><ChevronLeft size={22} aria-hidden="true"/></button>}
   <h2>{t(mode==="login"?"Entrar":mode==="signup"?"Criar conta":mode==="verify"?"Confirmar e-mail":mode==="reset-code"?"Recuperar senha":"Esqueci minha senha")}</h2>
  </div>}
  {!recover&&mode==="signup"&&<label>{t("Apelido")}<input required maxLength={100} autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)}/></label>}
  {!recover&&<label>{t("E-mail")}<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>}
  {(recover||mode==="login"||mode==="signup")&&<PasswordField key={recover?"recovery":mode} label={recover?t("Nova senha"):t("Senha")} minLength={recover||mode==="signup"?8:1} autoComplete={recover||mode==="signup"?"new-password":"current-password"} value={password} onChange={setPassword}/>}
  {(recover||mode==="signup")&&<PasswordField key={recover?"recovery-confirm":"signup-confirm"} label={t("Confirmar senha")} minLength={8} autoComplete="new-password" value={confirmation} onChange={setConfirmation}/>}
  {!recover&&codeMode&&<><p>{t(mode==="verify"?"Digite o código de confirmação recebido por e-mail.":"Use o link de confirmação ou digite o código caso o e-mail recebido contenha um.")}</p><label>{t("Código de verificação")}<input autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" value={code} maxLength={10} onChange={e=>setCode(e.target.value.replace(/[^0-9]/g,""))}/></label></>}
  {message&&<p role="status" className={failed?"error":"notice"}>{message}</p>}
  <ActionButton className="primary auth-submit" busy={busy==="submit"} disabled={!!busy||!supabase} type="submit">{recover?t("Salvar nova senha"):mode==="login"?t("Entrar"):mode==="signup"?t("Criar conta"):codeMode?t("Verificar código"):t("Enviar recuperação")}</ActionButton>
  {!recover&&codeMode&&<ActionButton className="secondary" type="button" busy={busy==="resend"} disabled={!!busy||!email.trim()} onClick={()=>void requestCode()}>{t("Reenviar e-mail")}</ActionButton>}
  {!recover&&mode==="login"&&<button className="text-btn" type="button" disabled={!!busy} onClick={()=>change("verify")}>{t("Confirmar e-mail")}</button>}
  {!recover&&mode==="login"&&<div className="form-grid"><button className="secondary" disabled={!!busy} type="button" onClick={()=>change("signup")}>{t("Criar conta")}</button><button className="secondary" disabled={!!busy} type="button" onClick={()=>change("reset")}>{t("Esqueci minha senha")}</button></div>}
 </form>;
}
