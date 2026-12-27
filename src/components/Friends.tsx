import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {LoaderCircle,UserPlus} from "lucide-react";
import {addFriend,listFriends,respondFriend,type Friend} from "../services/friends";
export const friendStatus={accepted:"Aceito",pending:"Pendente",unregistered:"Sem cadastro",declined:"Recusado"} as const;
export default function Friends(){
 const {t}=useTranslation();const [items,setItems]=useState<Friend[]>([]),[email,setEmail]=useState(""),[nickname,setNickname]=useState(""),[busy,setBusy]=useState(true),[error,setError]=useState(false);
 async function refresh(){setBusy(true);setError(false);try{setItems(await listFriends());}catch{setError(true);}finally{setBusy(false);}}
 useEffect(()=>{void refresh();},[]);
 async function act(fn:()=>Promise<void>){setBusy(true);setError(false);try{await fn();await refresh();}catch{setError(true);setBusy(false);}}
 return <section className="panel form"><h1>{t("Amigos")}</h1><form className="form" onSubmit={e=>{e.preventDefault();void act(async()=>{await addFriend(email,nickname);setEmail("");setNickname("");});}}><label>{t("Apelido")}<input required maxLength={100} value={nickname} onChange={e=>setNickname(e.target.value)}/></label><label>{t("E-mail do amigo")}<input required type="email" maxLength={320} value={email} onChange={e=>setEmail(e.target.value)}/></label><button className="primary" disabled={busy}>{busy?<LoaderCircle className="spin" size={18}/>:<><UserPlus size={18}/>{t("Adicionar amigo")}</>}</button></form>{error&&<p className="notice warning" role="alert">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}<button className="secondary" disabled={busy} onClick={()=>void refresh()}>{t("Atualizar")}</button>{items.map(f=><article className="participant-editor form" key={f.id}><div className="spread"><b>{f.nickname}</b><span className={"status "+(f.status==="accepted"?"won":"pending")}>{t(friendStatus[f.status])}</span></div><small>{f.email}</small>{f.incoming&&f.status==="pending"&&<div className="form-grid"><button className="primary" disabled={busy} onClick={()=>void act(()=>respondFriend(f.id,true))}>{t("Aceitar")}</button><button className="secondary" disabled={busy} onClick={()=>void act(()=>respondFriend(f.id,false))}>{t("Recusar")}</button></div>}</article>)}</section>;
}
