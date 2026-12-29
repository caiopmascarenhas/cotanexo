import {useEffect,useState,type ReactNode} from "react";
import {Users,RefreshCw} from "lucide-react";
import {useTranslation} from "react-i18next";
import {canSelectFriend,listFriends,type Friend} from "../services/friends";
import {friendStatus} from "./Friends";
import {Skeleton} from "./Skeleton/Skeleton";
import {ActionButton,PaymentSwitch} from "./Feedback/Feedback";
import "./poolDivision.css";
export type Person={id:string;email:string;nickname:string;paid:boolean};
type Props={title?:string;people:Person[];onChange:(people:Person[])=>void;selectedIds?:string[];onToggle?:(friend:Person,checked:boolean)=>void;showPayment?:boolean;disabledEmails?:string[];summary?:ReactNode;selectedContent?:(id:string)=>ReactNode;unlistedContent?:(friendIds:string[])=>ReactNode;beforeList?:ReactNode;afterList?:ReactNode};
export default function ParticipantForm({title,people,onChange,selectedIds,onToggle,showPayment=true,disabledEmails=[],summary,selectedContent,unlistedContent,beforeList,afterList}:Props){
 const {t}=useTranslation();
 const [friends,setFriends]=useState<Friend[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let active=true;setLoading(true);setError(false);
  listFriends().then(rows=>{if(active)setFriends(rows);}).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[attempt]);
 return <section className="form"><div className="spread"><h3 className="pool-heading"><Users size={18}/>{title??t("Amigos da sua lista")}</h3><div className="participant-picker-actions">{summary}<ActionButton className="secondary" type="button" busy={loading} aria-label={t("Atualizar")} onClick={()=>setAttempt(x=>x+1)}><RefreshCw size={16}/></ActionButton></div></div>
 {beforeList}
 {loading&&!friends.length?<>{[1,2,3].map(i=><div className="participant-editor friend-select" key={i} aria-busy="true"><div className="check-label"><Skeleton width={19} height={19}/><div className="friends-info"><Skeleton width="60%" height={16}/><Skeleton width="90%" height={12}/></div><Skeleton width={65} height={22}/></div></div>)}</>:error?<p className="notice warning">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>:!friends.length?<p>{t(unlistedContent||afterList?"Nenhum amigo disponível. Adicione participantes manualmente ou vincule amigos.":"Adicione amigos na aba Amigos.")}</p>:friends.map(f=>{
  const chosen=people.find(p=>p.id===f.id);const selected=selectedIds?selectedIds.includes(f.id):!!chosen;
  return <div className={"participant-editor friend-select"+(loading?" skeleton-mask":"")} key={f.id} inert={loading} aria-busy={loading}>
   <label className="check-label"><input type="checkbox" disabled={(!canSelectFriend(f)&&!selected)||disabledEmails.includes(f.email.toLowerCase())} checked={selected}
    onChange={e=>{const person={id:f.id,email:f.email,nickname:f.nickname,paid:chosen?.paid??false};if(onToggle){onToggle(person,e.target.checked);return;}onChange(e.target.checked?[...people,person]:people.filter(p=>p.id!==f.id));}}/>
    <span className="friends-info">{f.nickname}<small>{f.email}</small></span><span className={"status "+(f.status==="accepted"?"won":"pending")}>{t(friendStatus[f.status])}</span>
   </label>
   {selected&&selectedContent&&<div className="selected-member-fields">{selectedContent(f.id)}</div>}
   {showPayment&&chosen&&<PaymentSwitch checked={chosen.paid} label={t("Pagamento confirmado")} onChange={paid=>onChange(people.map(p=>p.id===f.id?{...p,paid}:p))}/>}
  </div>;
 })}
 {unlistedContent?.(error?[]:friends.map(f=>f.id))}
 {!loading&&!error&&friends.length>0&&!friends.some(canSelectFriend)&&<small>{t("Aceite uma solicitação de amizade antes de selecionar participantes.")}</small>}
 {afterList}</section>;
}
