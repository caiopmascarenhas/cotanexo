import {useState} from "react";
import {useTranslation} from "react-i18next";
import {Users,ChevronRight,Share2,RefreshCw} from "lucide-react";
import {assess,key,money,registeredCost,translateAssessmentDetail,type Draw} from "../domain/lotteries";
import {orderGamesByHits} from "../domain/gameOrdering";
import type {ReceivedGame,ReceivedShare} from "../domain/sharedRecords";
import {formatDate} from "../domain/contests";
import {GameBalls,GameMatchCount,ModeTag,Modal,Pagination} from "./Shared";
import {GameCardSkeleton} from "./Skeleton/Skeleton";
import {ActionButton} from "./Feedback/Feedback";
import {divisionLabel} from "../domain/poolDivision";
import "./receivedShares.css";

export type RecordScope="all"|"own"|"shared";
export function ShareTabs({scope,onChange,own,shared}:{scope:RecordScope;onChange:(v:RecordScope)=>void;own:number;shared:number}){
 const {t}=useTranslation();
 return <div className="shared-tabs" aria-label={t("Origem dos registros")} role="group">
  {([["all","Todos",own+shared],["own","Próprios",own],["shared","Compartilhados",shared]] as const).map(([id,label,count])=>
   <button type="button" key={id} aria-pressed={scope===id} className={scope===id?"active":""} onClick={()=>onChange(id)}><span className="shared-tab-label">{t(label)}</span><span className="shared-tab-count">{count}</span></button>)}
 </div>;
}
const labels={won:"Premiado",lost:"Não premiado",pending:"Aguardando",review:"Conferir manualmente"};
export function ReceivedGameCard({record,draw,sync=false}:{record:ReceivedGame;draw?:Draw;sync?:boolean}){
 const {t}=useTranslation();
 const {game:g,invite,poolLabel}=record,a=assess(g,draw);
 return <article className={"game-card"+(sync?" skeleton-mask":"")} aria-busy={sync}>
  <div className="spread"><ModeTag mode={g.mode} contest={g.contest}/><span className={"status "+a.status}>{t(labels[a.status])}</span></div>
  <div className="spread game-heading"><div><h3>{t("Concurso")} {g.contest}</h3>{poolLabel&&<small className="pool-game-label"><Users size={13}/> {poolLabel}</small>}<small>{t("Compra:")} {formatDate(g.date)} · {money(g.cost)}</small><small className="game-draw-date">{t("Sorteio:")} {formatDate(draw?.date||g.drawDate)}</small></div></div>
  <GameBalls game={g} draw={draw}/>
  {g.extra&&<small>{g.extra}</small>}
  <div className="received-from"><Share2 size={15}/><small>{t("Compartilhado por {{owner}}",{owner:invite.owner_email})}</small></div>
  <div className="game-footer"><span><GameMatchCount game={g} draw={draw}/>{translateAssessmentDetail(a.detail)}</span>{a.status==="won"&&<b>{a.prize===null?t("Rateio a confirmar"):money(a.prize)}</b>}</div>
 </article>;
}
export function ReceivedPools({shares,draws,loading,failed,refresh,pending,onInvites}:{shares:ReceivedShare[];draws:Record<string,Draw>;loading:boolean;failed:boolean;refresh:()=>Promise<void>;pending:number;onInvites:()=>void}){
 const {t}=useTranslation();
 const [id,setId]=useState<string|null>(null),[page,setPage]=useState(1),[gamePage,setGamePage]=useState(1),[busy,setBusy]=useState(false);
 const selected=shares.find(s=>s.invite.id===id);
 const p=Math.min(page,Math.max(1,Math.ceil(shares.length/6)));
 const gp=Math.min(gamePage,Math.max(1,Math.ceil((selected?.games.length??0)/8)));
 const update=async()=>{setBusy(true);try{await refresh();}finally{setBusy(false);}};
 return <section className="section received-pools">
  <div className="spread"><div><h2>{t("Bolões compartilhados")}</h2><p>{t("Bolões que outras pessoas compartilharam com você.")}</p></div><ActionButton className="secondary" busy={busy} disabled={loading} onClick={()=>void update()}><RefreshCw size={17}/>{t("Atualizar")}</ActionButton></div>
  {pending>0&&<div className="notice"><span>{t("Convites pendentes: {{count}}",{count:pending})}</span> <button className="text-btn" onClick={onInvites}>{t("Convites")}</button></div>}
  {loading?<div className="pool-grid"><GameCardSkeleton/><GameCardSkeleton/></div>:failed?<div className="notice warning">{t("Não foi possível atualizar os compartilhamentos.")}</div>:shares.length?<><div className="pool-grid">{shares.slice((p-1)*6,p*6).map(s=><button className="pool-card panel" key={s.invite.id} onClick={()=>{setId(s.invite.id);setGamePage(1);}}>
   <div className="spread"><span className="pool-icon"><Users size={23}/></span><span className="status won">{t("Compartilhado")}</span></div>
   <h2>{s.item.label}</h2><p className="received-owner">{t("Compartilhado por {{owner}}",{owner:s.invite.owner_email})}</p><small>{t("{{count}} jogo(s)",{count:s.games.length})}</small>
   <div className="pool-card-bottom"><span><small>{t("Valor registrado")}</small><b>{money(registeredCost(s.games))}</b></span><ChevronRight size={20}/></div>
  </button>)}</div><Pagination page={p} total={shares.length} size={6} onChange={setPage}/></>:<div className="panel empty"><Users size={28}/><h3>{t("Nenhum bolão compartilhado")}</h3><p>{t("Os bolões recebidos aparecem aqui após aceitar o convite.")}</p></div>}
  {selected&&<Modal title={selected.item.label} close={()=>setId(null)}><div className="form received-detail"><div className="received-from"><Share2 size={16}/><span>{t("Compartilhado por {{owner}}",{owner:selected.invite.owner_email})}</span></div><div className="panel received-detail-summary"><span>{t("{{count}} jogo(s)",{count:selected.games.length})}</span><strong>{money(registeredCost(selected.games))}</strong><small>{t("Valor integral dos comprovantes")}</small>{selected.item.contributionMode&&<small>{t(divisionLabel(selected.item.contributionMode))}</small>}</div>
   {selected.games.length?<div className="game-grid">{orderGamesByHits(selected.games,draws,g=>g).slice((gp-1)*8,gp*8).map(g=><ReceivedGameCard key={g.id} record={{game:g,invite:selected.invite,poolLabel:selected.item.label}} draw={draws[key(g.mode,g.contest)]}/>)}</div>:<p>{t("Sem jogos")}</p>}<Pagination page={gp} total={selected.games.length} size={8} onChange={setGamePage}/></div></Modal>}
 </section>;
}
