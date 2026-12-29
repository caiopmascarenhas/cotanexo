import {useState} from "react";
import {useTranslation} from "react-i18next";
import {useAccount} from "./AccountWorkspace";
import {useAppDispatch,useAppStore} from "../app/hooks";
import {gameSelectors,importSnapshot} from "../features/vault";
import {displayMode,modes,money,type Game} from "../domain/lotteries";
import {applyGameCosts,planGameCosts,type CostMode} from "../domain/gameCosts";
import {Modal,Pagination} from "./Shared";
import {Select} from "./Pickers";
import {ActionButton} from "./Feedback/Feedback";
import "./poolGameCosts.css";

export default function PoolGameCosts({poolId,games,close}:{poolId:string;games:Game[];close:()=>void}){
 const {t}=useTranslation();
 const store=useAppStore(),dispatch=useAppDispatch(),account=useAccount();
 const [original]=useState(()=>games.map(g=>({...g})));
 const [mode,setMode]=useState<CostMode>("unit"),[value,setValue]=useState("");
 const [individual,setIndividual]=useState(()=>Object.fromEntries(original.map(g=>[g.id,g.cost.toFixed(2).replace(".",",")])));
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[page,setPage]=useState(1);
 const plan=planGameCosts(original,mode,value,individual);
 const previous=original.reduce((n,g)=>n+Math.round(g.cost*100),0);
 const total=plan?.reduce((n,g)=>n+g.cents,0);
 async function save(){
  if(!plan||busy)return;
  setBusy(true);setError("");
  try{
   if(account&&!await account.refresh())throw Error("sync");
   const vault=store.getState().vault;
   if(!vault.pools.entities[poolId]){setError("Os jogos deste bolão mudaram. Reabra a edição.");return;}
   const changed=applyGameCosts(poolId,original,gameSelectors.selectAll(vault),plan);
   if(!changed){setError("Os jogos deste bolão mudaram. Reabra a edição.");return;}
   if(changed.length)dispatch(importSnapshot({version:1,games:changed,pools:[],draws:[]}));
   if(account&&!await account.flush())throw Error("sync");
   const current=store.getState().vault;
   if(!current.pools.entities[poolId]||!plan.every(p=>current.entities[p.id]?.poolId===poolId&&current.entities[p.id]?.cost===p.cents/100))throw Error("sync");
   close();
  }catch{setError("Não foi possível concluir. Confira os dados e tente novamente.");}finally{setBusy(false);}
 }
 return <Modal title={t("Alterar valores dos jogos")} close={()=>{if(!busy)close();}} expanded>
  <form className="form" onSubmit={e=>{e.preventDefault();void save();}}>
   <label>{t("Como deseja corrigir os valores?")}<Select disabled={busy} value={mode} onChange={e=>{setMode(e.target.value as CostMode);setValue("");setPage(1);}}>
    <option value="unit">{t("Mesmo valor por jogo")}</option><option value="total">{t("Distribuir valor total")}</option><option value="individual">{t("Valores individuais")}</option>
   </Select></label>
   {mode!=="individual"&&<label>{mode==="unit"?t("Novo valor por jogo"):t("Novo valor total do bolão")}<input inputMode="decimal" required disabled={busy} placeholder="0,00" value={value} onChange={e=>setValue(e.target.value)}/></label>}
   <div className="cost-summary"><div><small>{t("Valor atual")}</small><b>{money(previous/100)}</b></div><div><small>{t("Novo total")}</small><b>{total===undefined?"—":money(total/100)}</b></div></div>
   <small>{t("{{count}} jogo(s) no bolão",{count:original.length})} · {t("Os demais dados e pagamentos registrados serão preservados.")}</small>
   <div className="cost-list">{original.slice((page-1)*10,page*10).map((g,i)=><div className="cost-row" key={g.id}>
    <div><b>{t("Jogo")} {(page-1)*10+i+1} · {modes[displayMode(g.mode,g.contest)].name}</b><small>{t("Concurso")} {g.contest} · {money(g.cost)}</small></div>
    {mode==="individual"?<label><span className="cost-label">{t("Novo valor")}</span><input disabled={busy} aria-label={t("Novo valor")+" "+((page-1)*10+i+1)} inputMode="decimal" value={individual[g.id]} onChange={e=>setIndividual(old=>({...old,[g.id]:e.target.value}))}/></label>:<b>{plan?money(plan[(page-1)*10+i].cents/100):"—"}</b>}
   </div>)}</div>
   <Pagination page={page} total={original.length} size={10} onChange={setPage}/>
   {error&&<p className="error" role="alert">{t(error)}</p>}
   <ActionButton className="primary wide" type="submit" busy={busy} disabled={!plan}>{t("Salvar novos valores")}</ActionButton>
  </form>
 </Modal>;
}
