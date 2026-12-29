import {useState} from "react";
import {useTranslation} from "react-i18next";
import {type Pool,summarizePool} from "../domain/pools";
import {money,key, type Draw,type Game,displayMode,modes} from "../domain/lotteries";
import {formatDate} from "../domain/contests";
import {useAppDispatch} from "../app/hooks";
import {savePool} from "../features/vault";
import {Select,DateField} from "./Pickers";
import {Modal} from "./Shared";
import {parseAmount} from "../services/excelImport";
import {todayInBrazil} from "../domain/megaVirada";
export default function PoolLedger({pool,games,draws}:{pool:Pool;games:Game[];draws:Record<string,Draw>}){
  const {t}=useTranslation(),dispatch=useAppDispatch();
  const stats=summarizePool(pool,games,draws),entries=pool.transactions??[];
  const [open,setOpen]=useState(false),[member,setMember]=useState(""),[kind,setKind]=useState<"contribution"|"payout">("contribution"),[amount,setAmount]=useState(""),[date,setDate]=useState(todayInBrazil()),[note,setNote]=useState(""),[contest,setContest]=useState(""),[share,setShare]=useState(false);
  const contests=[...new Map(stats.linked.map(g=>[key(g.mode,g.contest),modes[displayMode(g.mode,g.contest)].name+" #"+g.contest])).entries()];
  const value=parseAmount(amount),total=stats.historicalParticipants.map(p=>{
    const paid=entries.filter(e=>e.participantId===p.id&&e.kind==="contribution").reduce((sum,e)=>sum+e.amountCents,0);
    const received=entries.filter(e=>e.participantId===p.id&&e.kind==="payout").reduce((sum,e)=>sum+e.amountCents,0);
    return {p,paid,received,owed:p.contributionPaid?0:Math.max(0,(stats.agreedByParticipant[p.id]??0)-paid),prize:Math.max(0,(stats.payout.byParticipant[p.id]??0)-received)};
  });
  const summary=[pool.name,t("Valor dos comprovantes")+": "+money(stats.totalCost/100),t("Prêmios conhecidos")+": "+money(stats.knownPrize/100),...(stats.fixedBudget?[t("Total de contribuições previstas")+": "+money(stats.agreedTotal/100)]:[]),...total.map(x=>x.p.name+" — "+t("Contribuição combinada")+": "+money((stats.agreedByParticipant[x.p.id]??0)/100)+" · "+t("Contribuição registrada")+": "+money(x.paid/100)+" · "+t("Prêmio calculado")+": "+money((stats.payout.byParticipant[x.p.id]??0)/100)),...stats.linked.map(g=>modes[displayMode(g.mode,g.contest)].name+" #"+g.contest+": "+g.numbers.join(" ")),t("Confirme os resultados oficiais antes de efetuar pagamentos.")].join("\n");
  return <section className="panel pool-participants">
    <div className="spread"><h2>{t("Histórico financeiro")}</h2><button className="secondary" onClick={()=>{setMember(stats.historicalParticipants[0]?.id??"");setOpen(true);}}>{t("Registrar movimentação")}</button></div>
    <p>{t("Apenas registros manuais. Nenhum pagamento é executado pelo aplicativo.")}</p>
    {total.map(x=><div key={x.p.id} className="ledger-member"><b>{x.p.name}</b><div className="ledger-grid"><span>{t("Contribuição registrada")}<strong>{money(x.paid/100)}</strong></span><span>{t("Saldo a contribuir")}<strong>{money(x.owed/100)}</strong></span><span>{t("Prêmio repassado")}<strong>{money(x.received/100)}</strong></span><span>{t("Prêmio a repassar")}<strong>{money(x.prize/100)}</strong></span></div></div>)}
    {entries.length>0&&<details><summary>{t("Movimentações registradas")} ({entries.length})</summary>{[...entries].reverse().map(e=><p key={e.id} className="ledger-entry">{formatDate(e.date)} · {e.participantName} {e.contestKey&&" · "+(contests.find(([k])=>k===e.contestKey)?.[1]??e.contestKey)} · {t(e.kind==="contribution"?"Contribuição registrada":"Prêmio repassado")} · {money(e.amountCents/100)} {e.note}</p>)}</details>}
    <button className="secondary" onClick={()=>setShare(true)}>{t("Compartilhar resumo do bolão")}</button>
    {share&&<Modal title={t("Compartilhar resumo do bolão")} close={()=>setShare(false)}><textarea readOnly rows={10} value={summary}/><button className="primary" onClick={()=>{if(navigator.share)void navigator.share({text:summary}).catch(()=>{});else void navigator.clipboard.writeText(summary).catch(()=>{});}}>{t("Compartilhar ou copiar")}</button><a className="secondary" href={"https://wa.me/?text="+encodeURIComponent(summary)} target="_blank" rel="noreferrer">{t("Compartilhar no WhatsApp")}</a></Modal>}
    {open&&<Modal title={t("Registrar movimentação")} close={()=>setOpen(false)}><div className="form">
      <label>{t("Participante")}<Select value={member} onChange={e=>setMember(e.target.value)}><option value="">{t("Selecionar")}</option>{stats.historicalParticipants.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</Select></label>
      <label>{t("Tipo de movimentação")}<Select value={kind} onChange={e=>setKind(e.target.value==="payout"?"payout":"contribution")}><option value="contribution">{t("Contribuição registrada")}</option><option value="payout">{t("Prêmio repassado")}</option></Select></label>
      <label>{t("Concurso")}<Select value={contest} onChange={e=>setContest(e.target.value)}><option value="">{t("Todos os concursos")}</option>{contests.map(([k,name])=><option value={k} key={k}>{name}</option>)}</Select></label>
      <label>{t("Valor (R$)")}<input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>{t("Data")}<DateField type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><label>{t("Observação")}<input maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
      <button className="primary" disabled={!member||!value||!date||value>1e12} onClick={()=>{const p=stats.historicalParticipants.find(p=>p.id===member);if(!p||!value)return;dispatch(savePool({...pool,transactions:[...entries,{id:crypto.randomUUID(),participantId:p.id,participantName:p.name,contestKey:contest||undefined,kind,amountCents:Math.round(value*100),date,note}]}));setOpen(false);setAmount("");setNote("");}}>{t("Salvar movimentação")}</button>
      </div></Modal>}
  </section>;
}
