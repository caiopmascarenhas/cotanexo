import {useState} from "react";
import {useTranslation} from "react-i18next";
import {uniqueParticipantNames} from "../domain/participantDetection";
import {Pagination} from "./Shared";
import "./poolGameCosts.css";

export default function DetectedParticipants({names,onUse,onIgnore,disabled=false}:{names:string[];onUse:(names:string[])=>void;onIgnore:()=>void;disabled?:boolean}){
 const {t}=useTranslation();
 const candidates=uniqueParticipantNames(names);
 const [selected,setSelected]=useState<string[]>([]),[page,setPage]=useState(1);
 const chosen=candidates.filter(n=>selected.includes(n));
 const current=Math.min(page,Math.max(1,Math.ceil(candidates.length/10)));
 if(!candidates.length)return null;
 return <section className="game-card form" aria-label={t("Possíveis participantes identificados")}>
  <h3>{t("Possíveis participantes identificados")}</h3>
  <p className="notice warning" role="status">{t("Antes de salvar, confirme os participantes identificados ou escolha Ignorar nomes.")}</p>
  <p>{t("Deseja usar os nomes encontrados? Confira a leitura e selecione quem deve participar. Nenhum convite será enviado automaticamente.")}</p>
  <label className="check-label"><input type="checkbox" disabled={disabled} checked={chosen.length===candidates.length} onChange={e=>setSelected(e.target.checked?candidates:[])}/>{t("Selecionar todos")}</label>
  <div className="cost-list">{candidates.slice((current-1)*10,current*10).map(name=><label className="check-label participant-editor detected-person" key={name}><input type="checkbox" checked={selected.includes(name)} disabled={disabled} onChange={e=>setSelected(old=>e.target.checked?[...old,name]:old.filter(n=>n!==name))}/>{name}</label>)}</div>
  <Pagination page={current} total={candidates.length} size={10} onChange={setPage}/>
  <div className="modal-actions"><button type="button" className="secondary" disabled={disabled} onClick={onIgnore}>{t("Ignorar nomes")}</button><button type="button" className="primary" disabled={disabled||!chosen.length} onClick={()=>onUse(chosen)}>{t("Usar selecionados")}</button></div>
 </section>;
}
