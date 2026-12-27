import {useEffect,useState,type FormEvent} from "react";
import {useTranslation} from "react-i18next";
import {Mail,Download,RefreshCw,Plus,Trash2,LoaderCircle} from "lucide-react";
import {Modal,Balls,ModeTag} from "./Shared";
import {useAccount} from "./AccountWorkspace";
import {actInvite,listInvites,sendInvite,sharedItem,type Invite,type Target,type SharedItem} from "../services/invitations";
import {downloadBlob} from "../services/localVault";
import {formatDate} from "../domain/contests";
const statuses={pending:"Pendente",accepted:"Aceito",declined:"Recusado",revoked:"Acesso removido"};
const outcomes:Record<string,string>={sent:"Convite enviado.",not_found:"Não encontramos uma conta confirmada com este e-mail.",already:"Já existe um convite ativo.",self:"Você não pode convidar a si mesmo.",rate_limit:"Limite de convites atingido. Tente novamente mais tarde.",missing_item:"O registro não está sincronizado."};
export default function Invitations({target,close}:{target?:Target;close:()=>void}){
 const {t}=useTranslation(),account=useAccount();
 const [items,setItems]=useState<Invite[]>([]),[people,setPeople]=useState([{id:crypto.randomUUID(),email:"",nickname:""}]),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[confirm,setConfirm]=useState<Invite|null>(null),[detail,setDetail]=useState<{id:string;item:SharedItem}|null>(null);
 const [tab,setTab]=useState<"received"|"sent">(target?"sent":"received");
 const uid=account?.user.id;
 async function refresh(){try{setItems(await listInvites());}catch{setMessage(t("Não foi possível consultar os convites."));}}
 useEffect(()=>{void refresh();const timer=setInterval(()=>void refresh(),20000);return()=>clearInterval(timer);},[]);
 const shown=items.filter(i=>target?i.owner_id===uid&&i.kind===target.kind&&i.item_id===target.id:tab==="received"?i.recipient_id===uid:i.owner_id===uid);
 async function send(e:FormEvent){e.preventDefault();if(!account||!target||busy)return;setBusy(true);setMessage("");
  try{if(!await account.flush()){setMessage(t("Sincronização indisponível. Tente novamente."));return;}const sent:string[]=[];const messages:string[]=[];for(const person of people){try{const result=await sendInvite(target,person.email,person.nickname);messages.push(`${person.nickname} (${person.email}): ${t(outcomes[result]??"Não foi possível concluir. Confira os dados e tente novamente.")}`);if(result==="sent")sent.push(person.id);}catch{messages.push(`${person.email}: ${t("Não foi possível concluir. Confira os dados e tente novamente.")}`);}}setMessage(messages.join("\n"));setPeople(old=>{const remaining=old.filter(p=>!sent.includes(p.id));return remaining.length?remaining:[{id:crypto.randomUUID(),email:"",nickname:""}];});await refresh();}
  catch{setMessage(t("Não foi possível concluir. Confira os dados e tente novamente."));}finally{setBusy(false);}
 }
 async function act(i:Invite,action:Parameters<typeof actInvite>[1]){setBusy(true);setMessage("");try{await actInvite(i.id,action);setConfirm(null);await refresh();}catch{setMessage(t("Não foi possível concluir. Confira os dados e tente novamente."));}finally{setBusy(false);}}
 async function view(i:Invite){setBusy(true);setMessage("");try{setDetail({id:i.id,item:await sharedItem(i.id)});}catch{setMessage(t("Compartilhamento indisponível."));}finally{setBusy(false);}}
 async function download(){if(!detail)return;setBusy(true);try{const item=await sharedItem(detail.id);downloadBlob(new Blob([JSON.stringify(item,null,2)],{type:"application/json"}),"cotanexo-compartilhado.json");}catch{setDetail(null);setMessage(t("Compartilhamento indisponível."));}finally{setBusy(false);}}
 return <Modal title={t(target?"Compartilhar":"Convites")} close={close}>
 <div className="form">
 {target?<form className="form" onSubmit={send}><p>{t("Convide uma pessoa que já tenha uma conta confirmada no CotaNexo.")}</p>{people.map(person=><div className="invite-card form" key={person.id}><label>{t("Apelido")}<input required maxLength={100} disabled={busy} value={person.nickname} onChange={e=>setPeople(old=>old.map(p=>p.id===person.id?{...p,nickname:e.target.value}:p))}/></label><label>{t("E-mail do amigo")}<input type="email" required maxLength={320} disabled={busy} value={person.email} onChange={e=>setPeople(old=>old.map(p=>p.id===person.id?{...p,email:e.target.value}:p))}/></label>{people.length>1&&<button type="button" className="secondary" disabled={busy} onClick={()=>setPeople(old=>old.filter(p=>p.id!==person.id))}><Trash2 size={16}/>{t("Remover")}</button>}</div>)}<button type="button" className="secondary" disabled={busy||people.length>=20} onClick={()=>setPeople(old=>[...old,{id:crypto.randomUUID(),email:"",nickname:""}])}><Plus size={18}/>{t("Adicionar participante")}</button><button className="primary" disabled={busy} aria-busy={busy}>{busy?<LoaderCircle size={18} className="spin"/>:<><Mail size={18}/>{t("Enviar convite")}</>}</button></form>:<div className="form-grid"><button className={tab==="received"?"primary":"secondary"} onClick={()=>{setTab("received");setDetail(null);}}>{t("Recebidos")}</button><button className={tab==="sent"?"primary":"secondary"} onClick={()=>{setTab("sent");setDetail(null);}}>{t("Enviados")}</button></div>}
 <button className="text-btn" onClick={()=>void refresh()}><RefreshCw size={16}/>{t("Atualizar")}</button>
 {message&&<p role="status" className="notice" style={{whiteSpace:"pre-line"}}>{message}</p>}
 {confirm&&<div className="invite-card"><p>{t("Remover acesso? O convidado não poderá mais consultar ou baixar o registro pelo aplicativo. Cópias já baixadas não podem ser apagadas.")}</p><div className="invite-actions"><button className="secondary" onClick={()=>setConfirm(null)}>{t("Cancelar")}</button><button className="danger" disabled={busy} onClick={()=>void act(confirm,"revoke")}>{t("Remover acesso")}</button></div></div>}
 {detail&&<div className="invite-card"><div className="spread"><h3>{detail.item.label}</h3><button className="text-btn" onClick={()=>setDetail(null)}>{t("Fechar")}</button></div>
 {detail.item.totalShares!==null&&<p>{t("Cotas")}: {detail.item.totalShares}</p>}
 {detail.item.games.map((g,i)=><div className="invite-card" key={i}><ModeTag mode={g.mode} contest={g.contest}/><b>{t("Concurso")} {g.contest}</b><small>{formatDate(g.drawDate||g.date)}</small><Balls mode={g.mode} numbers={g.numbers}/>{g.extra&&<small>{g.extra}</small>}</div>)}
 <button className="primary" disabled={busy} onClick={()=>void download()}><Download size={18}/>{t("Baixar jogos")}</button></div>}
 <div className="invite-list">{shown.length===0&&<p>{t("Nenhum convite.")}</p>}{shown.map(i=><article className="invite-card" key={i.id}><div className="spread"><strong>{i.label}</strong><span>{t(statuses[i.status])}</span></div><small>{i.owner_id===uid?i.recipient_email:i.owner_email}</small><small>{t(i.paid?"Pagamento confirmado":"Pagamento não confirmado")}</small>
 <div className="invite-actions">{i.owner_id===uid&&["pending","accepted"].includes(i.status)&&<><button className="secondary" disabled={busy} onClick={()=>void act(i,i.paid?"unpaid":"paid")}>{t(i.paid?"Desfazer pagamento":"Marcar como pago")}</button><button className="secondary" disabled={busy} onClick={()=>setConfirm(i)}>{t("Remover acesso")}</button></>}
 {i.recipient_id===uid&&i.status==="pending"&&<><button className="primary" disabled={busy} onClick={()=>void act(i,"accept")}>{t("Aceitar")}</button><button className="secondary" disabled={busy} onClick={()=>void act(i,"decline")}>{t("Recusar")}</button></>}
 {i.recipient_id===uid&&i.status==="accepted"&&<button className="primary" disabled={busy} onClick={()=>void view(i)}>{t("Ver jogos compartilhados")}</button>}</div></article>)}</div>
 </div></Modal>;
}
