import {useEffect,useState} from "react";
import {LoaderCircle,Users} from "lucide-react";
import {useTranslation} from "react-i18next";
import {canSelectFriend,listFriends,type Friend} from "../services/friends";
import {friendStatus} from "./Friends";
export type Person={id:string;email:string;nickname:string};
export default function ParticipantForm({people,onChange}:{people:Person[];onChange:(people:Person[])=>void}){
 const {t}=useTranslation();
 const [friends,setFriends]=useState<Friend[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(false);
 useEffect(()=>{let active=true;listFriends().then(rows=>{if(active)setFriends(rows);}).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
 return <section className="form"><div className="spread"><h3 className="pool-heading"><Users size={18}/>{t("Participantes")}</h3><small>{t("Opcional")}</small></div>
 {loading?<LoaderCircle className="spin" size={24}/>:error?<p className="notice warning">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>:!friends.length?<p>{t("Adicione amigos na aba Amigos.")}</p>:friends.map(f=><label className="participant-editor check-label" key={f.id}><input type="checkbox" disabled={!canSelectFriend(f)} checked={canSelectFriend(f)&&people.some(p=>p.id===f.id)} onChange={e=>onChange(e.target.checked?[...people,{id:f.id,email:f.email,nickname:f.nickname}]:people.filter(p=>p.id!==f.id))}/><span style={{flex:1,overflowWrap:"anywhere"}}>{f.nickname}<small style={{display:"block"}}>{f.email}</small></span><span className={"status "+(f.status==="accepted"?"won":"pending")}>{t(friendStatus[f.status])}</span></label>)}{!loading&&!error&&friends.length>0&&!friends.some(canSelectFriend)&&<small>{t("Aceite uma solicitação de amizade antes de selecionar participantes.")}</small>}</section>;
}
