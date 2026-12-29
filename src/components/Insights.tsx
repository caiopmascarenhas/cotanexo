import {ActionButton} from "./Feedback/Feedback";
import {useTranslation} from "react-i18next";
import {Bell,Wallet,Trophy,Clock} from "lucide-react";
import {useAppSelector} from "../app/hooks";
import {gameSelectors,poolSelectors} from "../features/vault";
import {assess,key,money} from "../domain/lotteries";
import {summarizePool} from "../domain/pools";
import {claimDeadline} from "../domain/synchronization";
import {formatDate} from "../domain/contests";
import {todayInBrazil} from "../domain/megaVirada";
export default function Insights({onPrizes,onPools,onCheck,syncing}:{onPrizes:()=>void;onPools:()=>void;onCheck:()=>void;syncing:boolean}){
  const {t}=useTranslation();
  const v=useAppSelector(s=>s.vault);
  const games=gameSelectors.selectAll(v),pools=poolSelectors.selectAll(v.pools);
  const winners=games.filter(g=>assess(g,v.draws[key(g.mode,g.contest)]).status==="won"&&!g.claimedAt);
  const owed=pools.reduce((n,p)=>{const summary=summarizePool(p,games,v.draws);return n+summary.historicalParticipants.filter(m=>!m.contributionPaid&&(summary.contribution.byParticipant[m.id]??0)>(p.transactions??[]).filter(e=>e.participantId===m.id&&e.kind==="contribution").reduce((sum,e)=>sum+e.amountCents,0)).length;},0);
  const deadlines=winners.flatMap(g=>{const d=claimDeadline(v.draws[key(g.mode,g.contest)]?.date);return d?[d]:[];}).sort();
  const spent=games.reduce((sum,g)=>sum+g.cost,0),known=games.reduce((sum,g)=>sum+(assess(g,v.draws[key(g.mode,g.contest)]).prize??0),0);
  const max=Math.max(spent,known,1);
  return <section className="section smart-insights">
    <div className="spread"><h2><Bell size={19}/> {t("Central de acompanhamento")}</h2><ActionButton className="secondary" onClick={onCheck} busy={syncing}>{t("Conferir pendências")}</ActionButton></div>
    <div className={syncing?"skeleton-mask":""} aria-busy={syncing} inert={syncing}><div className="insight-grid">
      <button className="panel insight-action" onClick={onPrizes}><Trophy/><span><b>{winners.length}</b><small>{t("Prêmios sem resgate registrado")}</small></span></button>
      <button className="panel insight-action" onClick={onPools}><Wallet/><span><b>{owed}</b><small>{t("Contribuições pendentes")}</small></span></button>
    </div>
    {!!deadlines.length&&<p className="notice warning"><Clock size={17}/> {t(deadlines[0]<todayInBrazil()?"Prazo de resgate possivelmente vencido: {{date}}":"Próximo prazo estimado de resgate: {{date}}",{date:formatDate(deadlines[0])})} <a href="https://loterias.caixa.gov.br/Paginas/receba-seu-premio.aspx" target="_blank" rel="noreferrer">{t("Confirme na Caixa")}</a></p>}
    <div className="panel spending-chart">
      <h3>{t("Gastos e prêmios conhecidos")}</h3>
      <div><span>{t("Valor registrado")} <b>{money(spent)}</b></span><div className="insight-track"><i style={{width:100*spent/max+"%"}}/></div></div>
      <div><span>{t("Prêmios conhecidos")} <b>{money(known)}</b></span><div className="insight-track"><i className="earned" style={{width:100*known/max+"%"}}/></div></div>
      <small>{t("Valores históricos, não são previsão de ganhos.")}</small>
    </div></div>
  </section>;
}
