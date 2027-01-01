import {useState} from "react";
import {ActionButton} from "./Feedback/Feedback";
import {Skeleton} from "./Skeleton/Skeleton";
import {Modal} from "./Shared";
import {useTranslation} from "react-i18next";
import {Bell,Wallet,Trophy,Clock,TicketCheck,CheckCircle2,RefreshCw,ChevronRight} from "lucide-react";
import {useAppSelector} from "../app/hooks";
import {gameSelectors,poolSelectors} from "../features/vault";
import {assess,key,money,registeredCost,type Game} from "../domain/lotteries";
import {pendingPools,pendingPoolDestination,type PendingPool,type PendingPoolFocus} from "../domain/pendingContributions";
import {claimDeadline,needsGameReview} from "../domain/synchronization";
import {formatDate} from "../domain/contests";
import {todayInBrazil} from "../domain/megaVirada";

type CheckResult={updated:number;errors:number;newWinners:number};
type PendingCounts={games:number;prizes:number;contributions:number};
type PendingProps={counts:PendingCounts;checking:boolean;result:CheckResult|null|undefined;onGames:()=>void;onPrizes:()=>void;onPools:()=>void};

export function PendingOverview({counts,checking,result,onGames,onPrizes,onPools}:PendingProps){
 const {t}=useTranslation();
 const rows=[
  {label:"Jogos a conferir",count:counts.games,action:onGames,icon:TicketCheck},
  {label:"Prêmios sem resgate registrado",count:counts.prizes,action:onPrizes,icon:Trophy},
  {label:"Contribuições pendentes",count:counts.contributions,action:onPools,icon:Wallet},
 ];
 const total=counts.games+counts.prizes+counts.contributions;
 return <div className="pending-overview" aria-busy={checking}>
  <div className="pending-feedback" role="status" aria-live="polite">
   {checking?<Skeleton width="80%" height={22}/>:result===null?<p className="notice warning">{t("Não foi possível atualizar os resultados. Exibindo os registros disponíveis.")}</p>:result?.errors?<p className="notice warning">{t("{{count}} não puderam ser consultados.",{count:result.errors})}</p>:total===0?<p className="notice pending-success"><CheckCircle2 size={19}/>{t("Nenhuma pendência encontrada.")}</p>:<p className="notice">{t("Conferência concluída. Verifique os itens abaixo.")}</p>}
  </div>
  {rows.map(row=><button type="button" key={row.label} className="panel pending-row" disabled={checking||row.count===0} onClick={row.action}>
   <span className="pending-row-icon">{checking?<Skeleton width={24} height={24}/>:<row.icon size={22}/>}</span>
   <span className="pending-row-info">{checking?<><Skeleton width={40} height={23}/><Skeleton width="80%" height={14}/></>:<><b>{row.count}</b><small>{t(row.label)}</small></>}</span>
   {checking?<Skeleton width={18} height={18}/>:row.count>0?<ChevronRight size={18}/>:<span className="pending-row-empty" aria-hidden="true"/>}
  </button>)}
 </div>;
}
export function PendingContributionList({groups,onPool}:{groups:PendingPool[];onPool:(focus:PendingPoolFocus)=>void}){
 const {t}=useTranslation();
 return <div className="pending-contribution-list">
   {!groups.length?<p className="notice pending-success"><CheckCircle2 size={18}/>{t("Nenhuma pendência encontrada.")}</p>:groups.map(g=><button className="panel pending-pool-link" key={g.poolId} onClick={()=>onPool({poolId:g.poolId,participantId:g.members[0]?.participantId})}>
    <Wallet size={21} aria-hidden="true"/><span className="pending-pool-info"><strong>{g.poolName}</strong><small>{g.members.map(m=>m.name).join(" · ")}</small><span className="pending-pool-total">{t("{{count}} contribuição(ões) pendente(s)",{count:g.members.length})} · {money(g.members.reduce((sum,m)=>sum+m.owedCents,0)/100)}</span></span><ChevronRight size={22} aria-hidden="true"/>
   </button>)}
 </div>;
}
export default function Insights({onGames,onPrizes,onPools,onCheck,syncing,loading=false,sharedGames=[]}:{onGames:()=>void;onPrizes:()=>void;onPools:(focus:PendingPoolFocus)=>void;onCheck:()=>Promise<CheckResult|null>;syncing:boolean;loading?:boolean;sharedGames?:Game[]}){
  const {t}=useTranslation();
  const [open,setOpen]=useState<"overview"|"contributions"|null>(null),[checking,setChecking]=useState(false),[result,setResult]=useState<CheckResult|null|undefined>();
  const v=useAppSelector(s=>s.vault);
  const games=gameSelectors.selectAll(v),pools=poolSelectors.selectAll(v.pools);
  const visibleGames=[...games,...sharedGames];
  const winners=games.filter(g=>assess(g,v.draws[key(g.mode,g.contest)]).status==="won"&&!g.claimedAt);
  const groups=pendingPools(pools,games,v.draws);
  const owed=groups.reduce((sum,g)=>sum+g.members.length,0);
  const counts={games:visibleGames.filter(g=>needsGameReview(assess(g,v.draws[key(g.mode,g.contest)]))).length,prizes:winners.length,contributions:owed};
  const deadlines=winners.flatMap(g=>{const d=claimDeadline(v.draws[key(g.mode,g.contest)]?.date);return d?[d]:[];}).sort();
  const spent=registeredCost(visibleGames),known=visibleGames.reduce((sum,g)=>sum+(assess(g,v.draws[key(g.mode,g.contest)]).prize??0),0);
  const max=Math.max(spent,known,1);
  async function check(){
   if(checking)return;
   setOpen("overview");setChecking(true);setResult(undefined);
   try{setResult(await onCheck());}catch{setResult(null);}finally{setChecking(false);}
  }
  const navigate=(action:()=>void)=>{setOpen(null);action();};
  const openContributions=()=>{
   if(!groups.length)return;
   const focus=pendingPoolDestination(groups);
   if(focus)navigate(()=>onPools(focus));else setOpen("contributions");
  };
  return <section className="section smart-insights">
    <div className="spread"><h2><Bell size={19}/> {t("Central de acompanhamento")}</h2><ActionButton className="secondary" onClick={()=>void check()} busy={!loading&&(syncing||checking)} disabled={loading}>{t("Conferir pendências")}</ActionButton></div>
    <div className={"insight-content"+(syncing||loading?" skeleton-mask":"")} aria-busy={syncing||loading} inert={syncing||loading}>
      <div className="insight-grid">
        <button className="panel insight-action" disabled={!winners.length} onClick={onPrizes}><Trophy/><span><b>{winners.length}</b><small>{t("Prêmios sem resgate registrado")}</small></span>{winners.length>0&&<ChevronRight size={20} className="insight-chevron"/>}</button>
        <button className="panel insight-action" disabled={!owed} onClick={openContributions}><Wallet/><span><b>{owed}</b><small>{t("Contribuições pendentes")}</small></span>{owed>0&&<ChevronRight size={20} className="insight-chevron"/>}</button>
      </div>
      {!!deadlines.length&&<p className="notice warning"><Clock size={17}/> {t(deadlines[0]<todayInBrazil()?"Prazo de resgate possivelmente vencido: {{date}}":"Próximo prazo estimado de resgate: {{date}}",{date:formatDate(deadlines[0])})} <a href="https://loterias.caixa.gov.br/Paginas/receba-seu-premio.aspx" target="_blank" rel="noreferrer">{t("Confirme na Caixa")}</a></p>}
      <div className="panel spending-chart">
        <h3>{t("Gastos e prêmios conhecidos")}</h3>
        <div><span>{t("Valor registrado")} <b>{money(spent)}</b></span><div className="insight-track"><i style={{width:100*spent/max+"%"}}/></div></div>
        <div><span>{t("Prêmios conhecidos")} <b>{money(known)}</b></span><div className="insight-track"><i className="earned" style={{width:100*known/max+"%"}}/></div></div>
        <small>{t("Valores históricos, não são previsão de ganhos.")}</small>
      </div>
    </div>
    {open==="overview"&&<Modal title={t("Conferir pendências")} close={()=>setOpen(null)}>
      <PendingOverview counts={counts} checking={checking} result={result} onGames={()=>navigate(onGames)} onPrizes={()=>navigate(onPrizes)} onPools={openContributions}/>
      <div className="modal-actions pending-modal-actions"><ActionButton className="secondary" busy={checking} onClick={()=>void check()}><RefreshCw size={17}/>{t("Atualizar")}</ActionButton><button className="primary" onClick={()=>setOpen(null)}>{t("Fechar")}</button></div>
    </Modal>}
    {open==="contributions"&&<Modal title={t("Contribuições pendentes")} close={()=>setOpen(null)}>
      <PendingContributionList groups={groups} onPool={focus=>navigate(()=>onPools(focus))}/>
    </Modal>}
  </section>;
}
