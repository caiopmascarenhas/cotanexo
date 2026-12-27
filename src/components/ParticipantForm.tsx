import {Plus,Trash2,Users} from "lucide-react";
import {useTranslation} from "react-i18next";
export type Person={id:string;email:string;nickname:string};
export default function ParticipantForm({people,onChange}:{people:Person[];onChange:(people:Person[])=>void}){
 const {t}=useTranslation();
 const update=(id:string,patch:Partial<Person>)=>onChange(people.map(p=>p.id===id?{...p,...patch}:p));
 return <section className="form"><div className="spread"><h3 className="pool-heading"><Users size={18}/>{t("Participantes")}</h3><small>{t("Opcional")}</small></div>
 {people.map((p,i)=><div className="participant-editor form" key={p.id}><div className="spread"><b>{t("Participantes")} {i+1}</b><button type="button" className="icon-btn" aria-label={t("Remover")} onClick={()=>onChange(people.filter(x=>x.id!==p.id))}><Trash2 size={17}/></button></div><label>{t("Apelido")}<input required maxLength={100} value={p.nickname} onChange={e=>update(p.id,{nickname:e.target.value})}/></label><label>{t("E-mail do amigo")}<input required type="email" maxLength={320} value={p.email} onChange={e=>update(p.id,{email:e.target.value})}/></label></div>)}
 <button type="button" className="secondary wide" disabled={people.length>=20} onClick={()=>onChange([...people,{id:crypto.randomUUID(),email:"",nickname:""}])}><Plus size={18}/>{t("Adicionar participante")}</button></section>;
}
