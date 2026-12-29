import ParticipantForm,{type Person} from "./ParticipantForm";
import {useEffect,useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {GameCardSkeleton,Skeleton} from "./Skeleton/Skeleton";
import {MemberStatus} from "./MemberStatus";
import {ActionButton,PaymentSwitch} from "./Feedback/Feedback";
import {Mail,Download,RefreshCw} from "lucide-react";
import {Modal,Balls,ModeTag} from "./Shared";
import {useAccount} from "./AccountWorkspace";
import {actInvite,listInvites,sendInvite,sharedItem,type Invite,type Target,type SharedItem} from "../services/invitations";
import {downloadBlob} from "../services/localVault";
import {formatDate} from "../domain/contests";
import {divisionLabel} from "../domain/poolDivision";
const outcomes:Record<string,string>={sent:"Convite enviado.",not_found:"Não encontramos uma conta confirmada com este e-mail.",already:"Já existe um convite ativo.",self:"Você não pode convidar a si mesmo.",rate_limit:"Limite de convites atingido. Tente novamente mais tarde.",missing_item:"O registro não está sincronizado.",not_friend:"Somente amigos aceitos podem receber convites."};
export default function Invitations({target,close}:{target?:Target;close:()=>void}){
 const {t}=useTranslation(),account=useAccount();
 const [items,setItems]=useState<Invite[]>([]),[people,setPeople]=useState<Person[]>([]),[busy,setBusy]=useState<string|null>(null),[loading,setLoading]=useState(true),[message,setMessage]=useState(""),[confirm,setConfirm]=useState<Invite|null>(null),[detail,setDetail]=useState<{id:string;item:SharedItem}|null>(null);
 const [tab,setTab]=useState<"received"|"sent">(target?"sent":"received");
 const uid=account?.user.id;
 async function refresh(visible=true){if(visible)setLoading(true);try{const rows=await listInvites();setItems(rows);setDetail(old=>old&&rows.some(i=>i.id===old.id&&i.status==="accepted")?old:null);}catch{setMessage(t("Não foi possível consultar os convites."));}finally{if(visible)setLoading(false);}}
 useEffect(()=>{void refresh();const timer=setInterval(()=>void refresh(false),15000);return()=>clearInterval(timer);},[]);
 const shown=items.filter(i=>target?i.owner_id===uid&&i.kind===target.kind&&i.item_id===target.id:tab==="received"?i.recipient_id===uid:i.owner_id===uid);
 async function send(e:FormEvent){e.preventDefault();if(!account||!target||busy||!people.length)return;setBusy("send");setMessage("");
  try{if(!await account.flush()){setMessage(t("Sincronização indisponível. Tente novamente."));return;}const sent:string[]=[];const messages:string[]=[];for(const person of people){try{const result=await sendInvite(target,person.email,person.nickname,person.paid);messages.push(`${person.nickname} (${person.email}): ${t(outcomes[result]??"Não foi possível concluir. Confira os dados e tente novamente.")}`);if(result==="sent")sent.push(person.id);}catch{messages.push(`${person.email}: ${t("Não foi possível concluir. Confira os dados e tente novamente.")}`);}}setMessage(messages.join("\n"));setPeople(old=>{const remaining=old.filter(p=>!sent.includes(p.id));return remaining;});await refresh();}
  catch{setMessage(t("Não foi possível concluir. Confira os dados e tente novamente."));}finally{setBusy(null);}
 }
 async function act(i:Invite,action:Parameters<typeof actInvite>[1]){setBusy(i.id+":"+action);setMessage("");try{if(account&&!await account.flush())throw Error("sync");await actInvite(i.id,action);setConfirm(null);if(i.owner_id===uid&&i.kind==="pool")await account?.refresh();await refresh();}catch{setMessage(t("Não foi possível concluir. Confira os dados e tente novamente."));}finally{setBusy(null);}}
 async function view(i:Invite){setBusy(i.id+":view");setMessage("");try{setDetail({id:i.id,item:await sharedItem(i.id)});}catch{setMessage(t("Compartilhamento indisponível."));}finally{setBusy(null);}}
 async function download(){if(!detail)return;setBusy("download");try{const item=await sharedItem(detail.id);downloadBlob(new Blob([JSON.stringify(item,null,2)],{type:"application/json"}),"cotanexo-compartilhado.json");}catch{setDetail(null);setMessage(t("Compartilhamento indisponível."));}finally{setBusy(null);}}
 return <Modal title={t(target?"Compartilhar com amigos":"Convites")} close={()=>{if(!busy)close();}}>
 <div className="form">
 {target?<form className="form" onSubmit={send}><p>{t(target.kind==="pool"?"Compartilhar dá acesso aos jogos, mas não inclui a pessoa no rateio do bolão.":"Amigos aceitos podem receber acesso ao jogo pelo aplicativo.")}</p><fieldset disabled={!!busy} style={{border:0,padding:0,margin:0,minWidth:0}}><ParticipantForm people={people} onChange={setPeople} disabledEmails={shown.filter(i=>i.status==="accepted"||i.status==="pending").map(i=>i.recipient_email.toLowerCase())}/></fieldset><ActionButton className="primary" busy={busy==="send"} disabled={!!busy||!people.length}><Mail size={18}/>{t("Enviar convite")}</ActionButton></form>:<div className="form-grid"><button className={tab==="received"?"primary":"secondary"} onClick={()=>{setTab("received");setDetail(null);}}>{t("Recebidos")}</button><button className={tab==="sent"?"primary":"secondary"} onClick={()=>{setTab("sent");setDetail(null);}}>{t("Enviados")}</button></div>}
 <ActionButton className="text-btn" busy={loading} disabled={!!busy} onClick={()=>void refresh()}><RefreshCw size={16}/>{t("Atualizar")}</ActionButton>
 {message&&<p role="status" className="notice" style={{whiteSpace:"pre-line"}}>{message}</p>}
 {confirm&&<div className="invite-card"><p>{t("Remover acesso? O convidado não poderá mais consultar ou baixar o registro pelo aplicativo. Cópias já baixadas não podem ser apagadas.")}</p><div className="invite-actions"><button className="secondary" onClick={()=>setConfirm(null)}>{t("Cancelar")}</button><ActionButton className="danger" busy={busy===confirm.id+":revoke"} disabled={!!busy} onClick={()=>void act(confirm,"revoke")}>{t("Remover acesso")}</ActionButton></div></div>}
 {detail&&<div className="invite-card"><div className="spread"><h3>{detail.item.label}</h3><button className="text-btn" onClick={()=>setDetail(null)}>{t("Fechar")}</button></div>
 {detail.item.kind==="pool"&&detail.item.contributionMode&&<p>{t(divisionLabel(detail.item.contributionMode))}</p>}
 {detail.item.totalShares!=null&&<p>{t("Cotas")}: {detail.item.totalShares}</p>}
 {detail.item.games.map((g,i)=><div className="invite-card" key={i}><ModeTag mode={g.mode} contest={g.contest}/><b>{t("Concurso")} {g.contest}</b><small>{formatDate(g.drawDate||g.date)}</small><Balls mode={g.mode} numbers={g.numbers}/>{g.extra&&<small>{g.extra}</small>}</div>)}
 <ActionButton className="primary" busy={busy==="download"} disabled={!!busy} onClick={()=>void download()}><Download size={18}/>{t("Baixar jogos")}</ActionButton></div>}
 {busy?.endsWith(":view")&&<div className="invite-card" aria-busy="true"><div className="spread"><Skeleton width="55%" height={21}/><Skeleton width={60} height={36}/></div><GameCardSkeleton/><Skeleton height={44}/></div>}<div className="invite-list">{loading&&!shown.length?<>{[1,2,3].map(i=><article className="invite-card" key={i} aria-busy="true"><div className="spread"><Skeleton width="60%" height={17}/><Skeleton width={70} height={17}/></div><Skeleton width="85%" height={14}/><Skeleton width="55%" height={14}/><div className="invite-actions"><Skeleton height={42} width="43%"/><Skeleton height={42} width="43%"/></div></article>)}</>:<>{shown.length===0&&<p>{t("Nenhum convite.")}</p>}{shown.map(i=><article className={"invite-card"+(loading?" skeleton-mask":"")} key={i.id} inert={loading} aria-busy={loading}><div className="spread"><strong>{i.label}</strong></div><small>{i.owner_id===uid?(i.recipient_nickname?i.recipient_nickname+" · "+i.recipient_email:i.recipient_email):i.owner_email}</small><MemberStatus paid={i.paid} status={i.status}/>
 <div className="invite-actions">{i.owner_id===uid&&["pending","accepted"].includes(i.status)&&<><PaymentSwitch label={t("Pagamento confirmado")} checked={i.paid} disabled={!!busy} onChange={paid=>void act(i,paid?"paid":"unpaid")}/><button className="secondary" disabled={!!busy} onClick={()=>setConfirm(i)}>{t("Remover acesso")}</button></>}
 {i.recipient_id===uid&&i.status==="pending"&&<><ActionButton className="primary" busy={busy===i.id+":accept"} disabled={!!busy} onClick={()=>void act(i,"accept")}>{t("Aceitar")}</ActionButton><ActionButton className="secondary" busy={busy===i.id+":decline"} disabled={!!busy} onClick={()=>void act(i,"decline")}>{t("Recusar")}</ActionButton></>}
 {i.recipient_id===uid&&i.status==="accepted"&&<><ActionButton className="primary" busy={busy===i.id+":view"} disabled={!!busy} onClick={()=>void view(i)}>{t("Ver jogos compartilhados")}</ActionButton><button className="secondary" disabled={!!busy} onClick={()=>setConfirm(i)}>{t("Remover acesso")}</button></>}</div></article>)}</>}</div>
 </div></Modal>;
}
