import {useEffect,useState} from "react";
import {Users,RefreshCw} from "lucide-react";
import {useTranslation} from "react-i18next";
import {canSelectFriend,listFriends,type Friend} from "../services/friends";
import {friendStatus} from "./Friends";
import {ActionButton,ListSkeleton,PaymentSwitch} from "./Feedback/Feedback";
export type Person={id:string;email:string;nickname:string;paid:boolean};
type Props={people:Person[];onChange:(people:Person[])=>void;selectedIds?:string[];onToggle?:(friend:Person,checked:boolean)=>void;showPayment?:boolean};
export default function ParticipantForm({people,onChange,selectedIds,onToggle,showPayment=true}:Props){
 const {t}=useTranslation();
 const [friends,setFriends]=useState<Friend[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let active=true;setLoading(true);setError(false);
  listFriends().then(rows=>{if(active)setFriends(rows);}).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[attempt]);
 return <section className="form"><div className="spread"><h3 className="pool-heading"><Users size={18}/>{t("Participantes")}</h3><ActionButton className="secondary" type="button" busy={loading} aria-label={t("Atualizar")} onClick={()=>setAttempt(x=>x+1)}><RefreshCw size={16}/></ActionButton></div>
 {loading?<ListSkeleton avatar/>:error?<p className="notice warning">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>:!friends.length?<p>{t("Adicione amigos na aba Amigos.")}</p>:friends.map(f=>{
  const chosen=people.find(p=>p.id===f.id);const selected=selectedIds?selectedIds.includes(f.id):!!chosen;
  return <div className="participant-editor friend-select" key={f.id}>
   <label className="check-label"><input type="checkbox" disabled={!canSelectFriend(f)&&!selected} checked={selected}
    onChange={e=>{const person={id:f.id,email:f.email,nickname:f.nickname,paid:chosen?.paid??false};if(onToggle){onToggle(person,e.target.checked);return;}onChange(e.target.checked?[...people,person]:people.filter(p=>p.id!==f.id));}}/>
    <span className="friends-info">{f.nickname}<small>{f.email}</small></span><span className={"status "+(f.status==="accepted"?"won":"pending")}>{t(friendStatus[f.status])}</span>
   </label>
   {showPayment&&chosen&&<PaymentSwitch checked={chosen.paid} label={t("Pagamento confirmado")} onChange={paid=>onChange(people.map(p=>p.id===f.id?{...p,paid}:p))}/>}
  </div>;
 })}
 {!loading&&!error&&friends.length>0&&!friends.some(canSelectFriend)&&<small>{t("Aceite uma solicitação de amizade antes de selecionar participantes.")}</small>}</section>;
}
