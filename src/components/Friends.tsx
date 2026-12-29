import {useEffect,useState,useRef} from "react";
import {useTranslation} from "react-i18next";
import {UserPlus,Users,RefreshCw,Trash2} from "lucide-react";
import {addFriend,listFriends,respondFriend,removeFriend,type Friend} from "../services/friends";
import {Modal} from "./Shared";
import {useAccount} from "./AccountWorkspace";
import {Skeleton} from "./Skeleton/Skeleton";
import {ActionButton} from "./Feedback/Feedback";
import "./friends.css";
export const friendStatus={accepted:"Aceito",pending:"Pendente",unregistered:"Sem cadastro",declined:"Recusado"} as const;
export default function Friends(){
 const {t}=useTranslation(),account=useAccount();
 const [items,setItems]=useState<Friend[]>([]),[email,setEmail]=useState(""),[nickname,setNickname]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState(false),[open,setOpen]=useState(false),[remove,setRemove]=useState<Friend|null>(null);
 const refreshVersion=useRef(0);
 async function refresh(visible=true){const version=++refreshVersion.current;if(visible){setLoading(true);setError(false);}try{const rows=await listFriends();if(version===refreshVersion.current)setItems(rows);}catch{if(visible&&version===refreshVersion.current)setError(true);}finally{if(version===refreshVersion.current)setLoading(false);}}
 useEffect(()=>{void refresh();const update=()=>{if(document.visibilityState==="visible")void refresh(false);};const timer=setInterval(update,15000);window.addEventListener("focus",update);return()=>{clearInterval(timer);window.removeEventListener("focus",update);refreshVersion.current++;};},[]);
 async function act(key:string,fn:()=>Promise<void>){if(busy)return;setBusy(key);setError(false);try{await fn();await refresh();}catch{setError(true);}finally{setBusy(null);}}
 async function erase(){if(!remove)return;await act("remove",async()=>{if(account&&!await account.flush())throw Error("sync");await removeFriend(remove.id);setRemove(null);await account?.refresh();});}
 return <div className="friends-page">
 <div className="page-head friends-head"><h1>{t("Amigos")}</h1><div className="friends-actions"><ActionButton className="secondary" busy={loading} disabled={!!busy} onClick={()=>void refresh()} aria-label={t("Atualizar")}><RefreshCw size={18}/></ActionButton><button className="primary" disabled={!!busy} onClick={()=>setOpen(true)}><UserPlus size={18}/>{t("Adicionar amigo")}</button></div></div>
 {error&&<p className="notice warning" role="alert">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}
 {loading&&!items.length?<div className="friends-grid">{Array.from({length:3},(_,i)=><article className="panel friends-card" key={i} aria-busy="true"><div className="friends-person"><Skeleton round width={44} height={44}/><div className="friends-info"><Skeleton width="65%" height={16}/><Skeleton width="90%" height={13}/></div><Skeleton width={65} height={23}/></div><div className="skeleton-friend-actions"><Skeleton width={104} height={36}/></div></article>)}</div>:!items.length?<div className="panel friends-empty"><Users size={36}/><button className="secondary" onClick={()=>setOpen(true)}>{t("Adicionar amigo")}</button></div>:<div className="friends-grid">{items.map(f=><article className={"panel friends-card"+(loading?" skeleton-mask":"")} key={f.id} inert={loading} aria-busy={loading}>
  <div className="friends-person"><div className="friends-avatar">{f.nickname.slice(0,2).toUpperCase()}</div><div className="friends-info"><b>{f.nickname}</b><small>{f.email}</small></div><span className={"status "+(f.status==="accepted"?"won":"pending")}>{t(friendStatus[f.status])}</span></div>
  {f.incoming&&f.status==="pending"&&<div className="form-grid"><ActionButton className="primary" busy={busy===f.id+":accept"} disabled={!!busy} onClick={()=>void act(f.id+":accept",()=>respondFriend(f.id,true))}>{t("Aceitar")}</ActionButton><ActionButton className="secondary" busy={busy===f.id+":decline"} disabled={!!busy} onClick={()=>void act(f.id+":decline",()=>respondFriend(f.id,false))}>{t("Recusar")}</ActionButton></div>}
  <button className="text-btn friend-remove" disabled={!!busy} onClick={()=>setRemove(f)}><Trash2 size={16}/>{t("Remover amigo")}</button>
 </article>)}</div>}
 {open&&<Modal title={t("Adicionar amigo")} close={()=>{if(!busy)setOpen(false);}}><form className="form" onSubmit={e=>{e.preventDefault();void act("add",async()=>{await addFriend(email,nickname);setEmail("");setNickname("");setOpen(false);});}}><label>{t("Apelido")}<input required maxLength={100} value={nickname} onChange={e=>setNickname(e.target.value)}/></label><label>{t("E-mail do amigo")}<input required type="email" maxLength={320} value={email} onChange={e=>setEmail(e.target.value)}/></label>{error&&<p className="notice warning" role="alert">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}<ActionButton className="primary wide" busy={busy==="add"} disabled={!!busy}><UserPlus size={18}/>{t("Adicionar amigo")}</ActionButton></form></Modal>}
 {remove&&<Modal title={t("Remover amigo")} size="compact" close={()=>{if(!busy)setRemove(null);}}><p>{remove.nickname} · {remove.email}</p><p>{t("A amizade e os vínculos ativos com jogos e bolões serão removidos para ambos. O histórico será preservado.")}</p>{error&&<p className="notice warning" role="alert">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}<div className="modal-actions"><button className="secondary" disabled={!!busy} onClick={()=>setRemove(null)}>{t("Cancelar")}</button><ActionButton className="danger" busy={busy==="remove"} disabled={!!busy} onClick={()=>void erase()}>{t("Remover amigo")}</ActionButton></div></Modal>}
 </div>;
}
