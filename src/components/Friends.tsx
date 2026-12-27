import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {LoaderCircle,UserPlus,Users,RefreshCw} from "lucide-react";
import {addFriend,listFriends,respondFriend,type Friend} from "../services/friends";
import {Modal} from "./Shared";
import "./friends.css";
export const friendStatus={accepted:"Aceito",pending:"Pendente",unregistered:"Sem cadastro",declined:"Recusado"} as const;
export default function Friends(){
 const {t}=useTranslation();const [items,setItems]=useState<Friend[]>([]),[email,setEmail]=useState(""),[nickname,setNickname]=useState(""),[busy,setBusy]=useState(true),[error,setError]=useState(false),[open,setOpen]=useState(false);
 async function refresh(){setBusy(true);setError(false);try{setItems(await listFriends());}catch{setError(true);}finally{setBusy(false);}}
 useEffect(()=>{void refresh();},[]);
 async function act(fn:()=>Promise<void>){setBusy(true);setError(false);try{await fn();await refresh();}catch{setError(true);setBusy(false);}}
 return <div className="friends-page">
 <div className="page-head friends-head"><h1>{t("Amigos")}</h1><div className="friends-actions"><button className="secondary" disabled={busy} onClick={()=>void refresh()} aria-label={t("Atualizar")}><RefreshCw size={18} className={busy?"spin":undefined}/></button><button className="primary" onClick={()=>setOpen(true)}><UserPlus size={18}/>{t("Adicionar amigo")}</button></div></div>
 {error&&<p className="notice warning" role="alert">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}
 {busy&&!items.length?<div className="panel friends-empty" role="status"><LoaderCircle className="spin" size={28}/></div>:!items.length?<div className="panel friends-empty"><Users size={36}/><button className="secondary" onClick={()=>setOpen(true)}>{t("Adicionar amigo")}</button></div>:<div className="friends-grid">{items.map(f=><article className="panel friends-card" key={f.id}><div className="friends-person"><div className="friends-avatar">{f.nickname.slice(0,2).toUpperCase()}</div><div className="friends-info"><b>{f.nickname}</b><small>{f.email}</small></div><span className={"status "+(f.status==="accepted"?"won":"pending")}>{t(friendStatus[f.status])}</span></div>{f.incoming&&f.status==="pending"&&<div className="form-grid"><button className="primary" disabled={busy} onClick={()=>void act(()=>respondFriend(f.id,true))}>{t("Aceitar")}</button><button className="secondary" disabled={busy} onClick={()=>void act(()=>respondFriend(f.id,false))}>{t("Recusar")}</button></div>}</article>)}</div>}
 {open&&<Modal title={t("Adicionar amigo")} close={()=>{if(!busy)setOpen(false);}}><form className="form" onSubmit={e=>{e.preventDefault();void act(async()=>{await addFriend(email,nickname);setEmail("");setNickname("");setOpen(false);});}}><label>{t("Apelido")}<input required maxLength={100} value={nickname} onChange={e=>setNickname(e.target.value)}/></label><label>{t("E-mail do amigo")}<input required type="email" maxLength={320} value={email} onChange={e=>setEmail(e.target.value)}/></label>{error&&<p className="notice warning" role="alert">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}<button className="primary wide" disabled={busy}>{busy?<LoaderCircle className="spin" size={18}/>:<><UserPlus size={18}/>{t("Adicionar amigo")}</>}</button></form></Modal>}
 </div>;
}
