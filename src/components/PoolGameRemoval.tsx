import {useEffect,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {AlertTriangle,Trash2} from "lucide-react";
import {useAppDispatch,useAppStore} from "../app/hooks";
import {deleteGames,gameSelectors} from "../features/vault";
import {money,type Game} from "../domain/lotteries";
import {formatDate} from "../domain/contests";
import {planPoolGameRemoval,type PoolGameRemovalConfirmation} from "../services/poolGameRemoval";
import {useAccount} from "./AccountWorkspace";
import {ActionButton} from "./Feedback/Feedback";
import {Balls,Modal,ModeTag,Pagination} from "./Shared";
import "./poolGameRemoval.css";

const pageSize=6;

export default function PoolGameRemoval({poolId,poolName,games,close,onDeleted,refreshMemberships}:{
 poolId:string;poolName:string;games:Game[];close:()=>void;onDeleted:(count:number)=>void;refreshMemberships:()=>Promise<void>;
}){
 const {t}=useTranslation();
 const account=useAccount(),store=useAppStore(),dispatch=useAppDispatch();
 const [selected,setSelected]=useState<string[]>([]),[page,setPage]=useState(1);
 const [confirmation,setConfirmation]=useState<PoolGameRemovalConfirmation|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const attempted=useRef(false);
 const selectAllRef=useRef<HTMLInputElement>(null);
 const linked=games.filter(g=>g.poolId===poolId);
 const chosen=linked.filter(g=>selected.includes(g.id));
 const all=linked.length>0&&chosen.length===linked.length;
 const current=Math.min(page,Math.max(1,Math.ceil(linked.length/pageSize)));
 const total=chosen.reduce((sum,g)=>sum+Math.round(g.cost*100),0)/100;
 useEffect(()=>{if(selectAllRef.current)selectAllRef.current.indeterminate=chosen.length>0&&!all;},[chosen.length,all,confirmation]);

 function reviewSelection(){
  if(!chosen.length||busy)return;
  attempted.current=false;setError("");
  setConfirmation({games:chosen,all});
 }
 function backToSelection(){
  if(busy)return;
  setConfirmation(null);attempted.current=false;setError("");
 }
 async function remove(){
  if(busy||!confirmation)return;
  setBusy(true);setError("");
  try{
   if(account&&!await account.refresh())throw Error("sync");
   const vault=store.getState().vault;
   if(!vault.pools.entities[poolId]){setError("O bolão não está mais disponível. Feche e atualize a lista.");return;}
   const ids=planPoolGameRemoval(poolId,confirmation,gameSelectors.selectAll(vault),attempted.current);
   if(ids===null){
    setConfirmation(null);attempted.current=false;
    setError("A seleção mudou após uma atualização. Confira a nova quantidade e confirme novamente.");
    return;
   }
   attempted.current=true;
   if(ids.length)dispatch(deleteGames(ids));
   if(account&&!await account.flush())throw Error("sync");
   const latest=store.getState().vault;
   if(!latest.pools.entities[poolId]||confirmation.games.some(g=>latest.entities[g.id]))throw Error("sync");
   // The authoritative vault trigger revokes game invitations on deletion.
   // Refresh the owner's visible memberships without changing pool membership.
   await refreshMemberships().catch(()=>{});
   onDeleted(confirmation.games.length);
   close();
  }catch{
   setError("Não foi possível confirmar a exclusão. Tente novamente para sincronizar.");
  }finally{setBusy(false);}
 }
 return <Modal title={confirmation?t("Confirmar exclusão"):t("Excluir jogos do bolão")} expanded={!confirmation} size={confirmation?"compact":"standard"} scrollResetKey={confirmation?1:2} closeDisabled={busy} close={close}>
  {confirmation?<div className="form pool-removal-confirm">
   <div className="pool-removal-warning"><AlertTriangle size={24} aria-hidden="true"/><h3>{t("Excluir {{count}} jogo(s)?",{count:confirmation.games.length})}</h3></div>
   <p className="muted">{poolName} · {money(confirmation.games.reduce((sum,g)=>sum+Math.round(g.cost*100),0)/100)}</p>
   <p>{t("Os jogos selecionados serão excluídos também de Meus jogos e deixarão de ser compartilhados. Esta ação não pode ser desfeita sem um backup.")}</p>
   <p>{t("O bolão, seus participantes, pagamentos registrados e comprovantes originais serão preservados.")}</p>
   {error&&<p role="alert" className="notice warning">{t(error)}</p>}
   <div className="modal-actions"><button type="button" className="secondary" disabled={busy} onClick={backToSelection}>{t("Voltar")}</button><ActionButton type="button" className="danger" busy={busy} onClick={()=>void remove()}><Trash2 size={17}/>{t("Excluir {{count}} jogo(s)",{count:confirmation.games.length})}</ActionButton></div>
  </div>:<div className="form pool-removal-form">
   <div><h3>{poolName}</h3><small>{t("Selecione um ou mais jogos. Para apagar todos, marque a opção abaixo.")}</small></div>
   {error&&<p role="alert" className="notice warning">{t(error)}</p>}
   <label className="check-label pool-removal-all"><input ref={selectAllRef} type="checkbox" checked={all} disabled={!linked.length} aria-checked={chosen.length>0&&!all?"mixed":all} onChange={e=>setSelected(e.target.checked?linked.map(g=>g.id):[])}/><span>{t("Selecionar todos")} ({linked.length})</span></label>
   <div className="pool-removal-list">
    {linked.slice((current-1)*pageSize,current*pageSize).map((g,i)=>{
     const checked=selected.includes(g.id);
     return <label key={g.id} className={"pool-removal-option"+(checked?" is-selected":"")}>
      <input type="checkbox" checked={checked} aria-label={t("Selecionar jogo {{number}}",{number:(current-1)*pageSize+i+1})} onChange={e=>setSelected(old=>e.target.checked?[...old,g.id]:old.filter(id=>id!==g.id))}/>
      <div className="pool-removal-details"><div className="spread"><ModeTag mode={g.mode} contest={g.contest}/><b>{money(g.cost)}</b></div>
       <b>{t("Jogo")} {(current-1)*pageSize+i+1} · {t("Concurso")} {g.contest}</b><small>{t("Compra:")} {formatDate(g.date)}</small>
       <Balls mode={g.mode} numbers={g.numbers}/>
      </div>
     </label>;
    })}
    {!linked.length&&<p className="muted">{t("Nenhum jogo vinculado.")}</p>}
   </div>
   <Pagination page={current} total={linked.length} size={pageSize} onChange={setPage}/>
   <div className="pool-removal-summary" aria-live="polite"><strong>{t("{{count}} jogo(s) selecionado(s)",{count:chosen.length})}</strong><b>{money(total)}</b></div>
   <ActionButton type="button" className="danger wide" disabled={!chosen.length} onClick={reviewSelection}><Trash2 size={17}/>{t("Excluir {{count}} jogo(s)",{count:chosen.length})}</ActionButton>
  </div>}
 </Modal>;
}
