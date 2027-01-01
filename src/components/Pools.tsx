import {MemberStatus} from "./MemberStatus";
import {ItemParticipants,invitesFor,type Memberships,type ParticipantRemoval} from "./ItemParticipants";
import type {Target} from "../services/invitations";
import {ActionButton,PaymentSwitch} from "./Feedback/Feedback";
import {useAccount} from "./AccountWorkspace";
import { useTranslation } from "react-i18next";
import ExportReports from "./ExportReports";
import ExcelImport from "./ExcelImport";
import "./reportResponsive.css";
import { useMemo, useState,useEffect,useRef } from "react";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  TicketCheck,
  Trophy,
  Wallet,
  Search,
  ChevronLeft,
  Link2,
  RefreshCw,
  ChevronRight,
  Share2,
} from "lucide-react";
import { useAppDispatch, useAppSelector,useAppStore } from "../app/hooks";
import {
  gameSelectors,
  poolSelectors,
  savePool,
} from "../features/vault";
import { divisionPercent,isManualParticipant,summarizePool, type Pool } from "../domain/pools";
import {divisionLabel,usesShares} from "../domain/poolDivision";
import "./poolDivision.css";
import { key, money, translateAssessmentDetail, type Game } from "../domain/lotteries";
import { formatDate } from "../domain/contests";
import { lotteryApi } from "../services/lotteryApi";
import { GameBalls, GameMatchCount, ModeTag, Modal, Pagination } from "./Shared";

import PoolForm from "./PoolForm";
import PoolBudgetSummary from "./PoolBudgetSummary";
import PoolGameCosts from "./PoolGameCosts";
import PoolGameRemoval from "./PoolGameRemoval";
import DeletePool from "./DeletePool";
import PoolLinks from "./PoolLinks";
import PoolReceipts from "./PoolReceipts";
import PoolLedger from "./PoolLedger";
import {syncResults} from "../app/syncResults";

import {ShareTabs,ReceivedPools,type RecordScope} from "./ReceivedShares";
import type {ReceivedShare} from "../domain/sharedRecords";
import {orderGamesByHits} from "../domain/gameOrdering";
import {pendingContributions,type PendingPoolFocus} from "../domain/pendingContributions";

type Props = {
  pendingFocus?:PendingPoolFocus|null;
  receivedShares?:ReceivedShare[];receivedLoading?:boolean;receivedFailed?:boolean;refreshReceived?:()=>Promise<void>;pendingReceived?:number;onReceivedInvites?:()=>void;
  memberships:Memberships;onMemberRemove:(m:ParticipantRemoval)=>void;onGameShare:(target:Target)=>void;onManageParticipants?:(target:Target)=>void;
  onShare: (poolId:string)=>void;
  onRegister: (poolId: string) => void;
  onEditGame: (game: Game) => void;
  onReviewGame: (game: Game) => void;
};
const cash = (c: number) => money(c / 100);
const resultLabels = {
  won: "Premiado",
  lost: "Não premiado",
  pending: "Aguardando",
  review: "Conferência manual",
};

export default function Pools({ pendingFocus=null,receivedShares=[],receivedLoading=false,receivedFailed=false,refreshReceived=async()=>{},pendingReceived=0,onReceivedInvites=()=>{},memberships,onMemberRemove,onGameShare,onManageParticipants=onGameShare,onShare,onRegister, onEditGame, onReviewGame }: Props) {
  const {t,i18n}=useTranslation();
  const [scope,setScope]=useState<RecordScope>("all");
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const dispatch = useAppDispatch();
  const store=useAppStore();
  const account=useAccount();
  const [memberBusy,setMemberBusy]=useState(false),[memberRemove,setMemberRemove]=useState<string|null>(null),[memberError,setMemberError]=useState(false);
  const v = useAppSelector((s) => s.vault);
  const pools = useMemo(() => poolSelectors.selectAll(v.pools), [v.pools]);
  const games = useMemo(() => gameSelectors.selectAll(v), [v]);
  const [selected, setSelected] = useState<string | null>(pendingFocus?.poolId??null);
  const [pendingOnly,setPendingOnly]=useState(!!pendingFocus);
  const participantSection=useRef<HTMLDivElement>(null);
  const highlightedParticipant=useRef<HTMLDivElement>(null);
  const pendingScrollDone=useRef(false);
  const [edit, setEdit] = useState<Pool | true | null>(null);
  const [links, setLinks] = useState(false);
  const [costsOpen,setCostsOpen]=useState(false);
  const [gameRemovalOpen,setGameRemovalOpen]=useState(false);
  const [remove, setRemove] = useState<Pool | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [gamePage, setGamePage] = useState(1);
  const [participantPage, setParticipantPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<{key:string;count:number}[]>([]);
  const pool = selected ? v.pools.entities[selected] : undefined;
  const stats = pool ? summarizePool(pool, games, v.draws) : undefined;
  const previousGames=useRef<{poolId:string|undefined;ids:Set<string>}>({poolId:undefined,ids:new Set()});
  useEffect(()=>{
   const ids=new Set(stats?.linked.map(g=>g.id)??[]);
   if(previousGames.current.poolId===pool?.id&&[...ids].some(id=>!previousGames.current.ids.has(id)))setGamePage(1);
   previousGames.current={poolId:pool?.id,ids};
  },[pool?.id,games]);
  const shareBased=usesShares(pool?.contributionMode);
  const roster=stats?.historicalParticipants??[];
  const pendingMembers=pool&&stats?pendingContributions(pool,stats):[];
  const pendingById=new Map(pendingMembers.map(m=>[m.participantId,m]));
  const visibleRoster=pendingOnly?roster.filter(p=>pendingById.has(p.id)).sort((a,b)=>Number(b.id===pendingFocus?.participantId)-Number(a.id===pendingFocus?.participantId)):roster;
  const focusedParticipant=pendingFocus?.participantId&&pendingById.has(pendingFocus.participantId)?pendingFocus.participantId:pendingMembers[0]?.participantId;
  useEffect(()=>{
    if(pendingScrollDone.current||!pendingFocus||pool?.id!==pendingFocus.poolId)return;
    const frame=requestAnimationFrame(()=>{
      const element=highlightedParticipant.current??participantSection.current;
      if(!element)return;pendingScrollDone.current=true;
      element.focus({preventScroll:true});
      element.scrollIntoView({block:"center",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    });
    return ()=>cancelAnimationFrame(frame);
  },[pendingFocus,pool?.id]);
  const filtered = pools.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.participants.some((m) =>
        m.name.toLowerCase().includes(search.toLowerCase()),
      ),
  );
  const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / 6)));
  const open = (id: string) => {
    setSelected(id);
    setPendingOnly(false);
    setGamePage(1);
    setParticipantPage(1);
    setMessage([]);
  };
  async function changeMembers(id:string,paid?:boolean){
    if(!pool||memberBusy)return;
    setMemberBusy(true);setMemberError(false);
    try{
      if(account&&!await account.refresh())throw Error("sync");
      const current=store.getState().vault.pools.entities[pool.id];if(!current)throw Error("removed");
      dispatch(savePool({...current,participants:paid===undefined?current.participants.filter(p=>p.id!==id):current.participants.map(p=>p.id===id?{...p,contributionPaid:paid}:p)}));
      if(account&&!await account.flush())throw Error("sync");
      const updated=store.getState().vault.pools.entities[pool.id]?.participants.find(p=>p.id===id);
      if(paid===undefined?!!updated:updated?.contributionPaid!==paid)throw Error("concurrent change");
      await memberships.refresh();setMemberRemove(null);
    }catch{setMemberError(true);}finally{setMemberBusy(false);}
  }
  const sync = async () => {
    if (!stats) return;
    setRefreshing(true);
    setGamePage(1);
    setMessage([]);
    try{const {updated,errors:unavailable}=await syncResults({manual:true,poolId:pool?.id});
    setMessage([
      {key:"{{count}} concurso(s) atualizado(s).",count:updated},
      ...(unavailable ? [{key:"{{count}} concurso(s) ainda sem resultado disponível.",count:unavailable}] : []),
    ]);}catch{setMessage([{key:"Sincronização indisponível. Tente novamente.",count:0}]);}finally{setRefreshing(false);}
  };
  return (
    <>
      {!pool || !stats ? (
        <>
          <div className="page-head">
            <div>
              <h1>{t("Meus bolões")}</h1>
              <p>{t("Comprovantes em grupo, participantes e divisão de valores.")}</p>
            </div>
            <button className="primary" onClick={() => setEdit(true)}>
              <Plus size={19} />{" "}{t("Registrar bolão")}
            </button>
          </div>
          <ShareTabs scope={scope} onChange={setScope} own={pools.length} shared={receivedShares.length}/>
          {scope!=="own"&&(scope==="shared"||receivedShares.length>0||receivedLoading||receivedFailed||pendingReceived>0)&&<ReceivedPools shares={receivedShares} draws={v.draws} loading={receivedLoading} failed={receivedFailed} refresh={refreshReceived} pending={pendingReceived} onInvites={onReceivedInvites}/>}
          {scope!=="shared"&&(scope==="own"||pools.length>0||(!receivedShares.length&&!receivedLoading))&&<>
          <div className="pool-report-actions"><button className="secondary" onClick={()=>setImportOpen(true)}>{t("Importar planilhas Excel")}</button><button className="secondary" onClick={()=>setExportOpen(true)}>{t("Exportar bolões")}</button></div>
          {pools.length > 0 && (
            <div className="pool-overview">
              <article className="stat">
                <div className="spread">
                  <span>{t("Bolões registrados")}</span>
                  <span className="stat-icon">
                    <Users size={19} />
                  </span>
                </div>
                <strong>{pools.length}</strong>
              </article>
              <article className="stat">
                <div className="spread">
                  <span>{t("Registros de participantes")}</span>
                  <span className="stat-icon">
                    <Users size={19} />
                  </span>
                </div>
                <strong>
                  {pools.reduce((s, p) => s + p.participants.length, 0)}
                </strong>
              </article>
              <article className="stat">
                <div className="spread">
                  <span>{t("Jogos vinculados")}</span>
                  <span className="stat-icon">
                    <TicketCheck size={19} />
                  </span>
                </div>
                <strong>
                  {
                    games.filter((g) => g.poolId && v.pools.entities[g.poolId])
                      .length
                  }
                </strong>
              </article>
            </div>
          )}
          {pools.length > 0 && (
            <div className="filters panel">
              <label>
                <Search size={17} />
                <input
                  placeholder={t("Buscar bolão ou participante")}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
            </div>
          )}
          {filtered.length ? (
            <div className="pool-grid">
              {filtered.slice((current - 1) * 6, current * 6).map((p) => {
                const a = summarizePool(p, games, v.draws);
                return (
                  <button
                    key={p.id}
                    className="pool-card panel"
                    onClick={() => open(p.id)}
                  >
                    <div className="spread">
                      <span className="pool-icon">
                        <Users size={23} />
                      </span>
                      <span
                        className={
                          "status " + (a.completed ? "won" : "pending")
                        }
                      >
                        {a.completed
                          ? t("Conferido")
                          : a.linked.length
                            ? t("A conferir")
                            : t("Sem jogos")}
                      </span>
                    </div>
                    <h2>{p.name}</h2>
                    <p>
                      {t("{{count}} participante(s) · {{games}} jogo(s)",{count:p.participants.length,games:a.linked.length})}
                    </p>
                    {!!p.participants.length&&<small className="pool-member-summary">{p.participants.map(m=>m.name).join(" · ")}</small>}
                    {usesShares(p.contributionMode)?<><div className="pool-progress">
                      <span
                        style={{
                          width: (100 * a.assigned) / p.totalShares + "%",
                        }}
                      />
                    </div>
                    <small>
                      {t("{{assigned}} de {{total}} cotas registradas",{assigned:a.assigned,total:p.totalShares})}
                    </small></>:<small>{t(divisionLabel(p.contributionMode))}</small>}
                    <div className="pool-card-bottom">
                      <span>
                        <small>{t("Prêmios conhecidos")}</small>
                        <b>{cash(a.knownPrize)}</b>
                      </span>
                      <ChevronRight size={20} />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="panel empty">
              <div className="empty-icon">
                <Users size={30} />
              </div>
              <h3>
                {pools.length
                  ? t("Nenhum bolão encontrado")
                  : t("Nenhum bolão registrado")}
              </h3>
              <p>
                {pools.length
                  ? t("Experimente outra busca.")
                  : t("Registre um comprovante coletivo que você já possui e organize o rateio dos participantes.")}
              </p>
              {!pools.length && (
                <button className="secondary" onClick={() => setEdit(true)}>
                  <Plus size={18} />{" "}{t("Registrar bolão")}
                </button>
              )}
            </div>
          )}
          <Pagination
            page={current}
            total={filtered.length}
            size={6}
            onChange={setPage}
          />
          </>}
        </>
      ) : (
        <>
          <button
            className="text-btn pool-back"
            onClick={() => {setSelected(null);setPendingOnly(false);}}
          >
            <ChevronLeft size={17} />{" "}{t("Voltar aos bolões")}
          </button>
          <div className="page-head">
            <div>
              <h1>{pool.name}</h1>
              <p>
                {shareBased?t("{{count}} participante(s) · {{shares}} cotas no total",{count:pool.participants.length,shares:pool.totalShares}):t("{{count}} participante(s)",{count:pool.participants.length})+" · "+t(divisionLabel(pool.contributionMode))}
              </p>
            </div>
            <div className="pool-actions">
              <button className="secondary" onClick={()=>onShare(pool.id)}><Share2 size={17}/>{t("Compartilhar")}</button>
              <button className="secondary" onClick={() => setEdit(pool)}>
                <Pencil size={17} />{" "}{t("Editar")}
              </button>
              <button
                className="secondary"
                aria-label={t("Excluir bolão")}
                onClick={() => setRemove(pool)}
              >
                <Trash2 size={17} />
              </button>
            </div>
          </div>
          <button className="secondary pool-export-button" onClick={()=>setExportOpen(true)}>{t("Exportar bolão")}</button>
          {pool.note && <p className="pool-note">{pool.note}</p>}
          <div className="pool-overview">
            <article className="stat">
              <div className="spread">
                <span>{t("Valor dos comprovantes")}</span>
                <span className="stat-icon">
                  <Wallet size={19} />
                </span>
              </div>
              <strong>{cash(stats.totalCost)}</strong>
              <small>{t("Valor integral do bolão")}</small>
            </article>
            <article className="stat">
              <div className="spread">
                <span>{t("Prêmio conhecido")}</span>
                <span className="stat-icon">
                  <Trophy size={19} />
                </span>
              </div>
              <strong>{cash(stats.knownPrize)}</strong>
              <small>
                {stats.completed
                  ? t("Resultados conferidos")
                  : t("Valor parcial, sujeito a confirmação")}
              </small>
            </article>
            <article className="stat">
              <div className="spread">
                <span>{t(shareBased?"Cotas registradas":"Participantes")}</span>
                <span className="stat-icon">
                  <Users size={19} />
                </span>
              </div>
              <strong>
                {shareBased?stats.assigned+"/"+pool.totalShares:pool.participants.length}
              </strong>
              <small>{shareBased?t("{{count}} não atribuída(s)",{count:stats.unassignedShares}):t(divisionLabel(pool.contributionMode))}</small>
            </article>
          </div>
          <div className="panel pool-participants pending-participants-section" ref={participantSection} tabIndex={-1}>
            <div className="spread">
              <div>
                <h2>{t("Participantes e rateio")}</h2>
                <p className="muted">
                  {t(divisionLabel(pool.contributionMode))}
                </p>
              </div>
              <button className="secondary" onClick={() => onManageParticipants({kind:"pool",id:pool.id})}>
                <Plus size={17} />{" "}{t("Gerenciar participantes")}
              </button>
            </div>
            {(pendingMembers.length>0||pendingOnly)&&<div className="pending-participant-summary">
              <div><strong>{pendingMembers.length?t("{{count}} contribuição(ões) pendente(s)",{count:pendingMembers.length}):t("Nenhuma contribuição pendente")}</strong><small>{t("Saldo a contribuir")}: {cash(pendingMembers.reduce((sum,m)=>sum+m.owedCents,0))}</small></div>
              <button className="secondary" type="button" aria-pressed={pendingOnly} onClick={()=>{setPendingOnly(value=>!value);setParticipantPage(1);}}>{t(pendingOnly?"Mostrar todos":"Somente pendentes")}</button>
            </div>}
            {!stats.completed && (
              <div className="notice warning">
                {stats.linked.length
                  ? t("{{count}} jogo(s) aguardando conferência. Os valores são parciais; não representam um rateio definitivo.",{count:stats.open})
                  : t("Vincule comprovantes para obter o cálculo.")}
              </div>
            )}
            {!!stats.unassignedShares && (
              <div className="notice">
                {t("As cotas não atribuídas permanecem separadas no rateio e não são distribuídas entre os participantes cadastrados.")}
              </div>
            )}
            {stats.fixedBudget&&<PoolBudgetSummary plannedCents={stats.agreedTotal} costCents={stats.totalCost} showExplanation/>}
            {memberError&&<p className="notice warning">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}
            {visibleRoster.length > 0 || (!pendingOnly&&(stats.contribution.unassigned>0 || stats.payout.unassigned>0 || stats.unassignedShares>0)) ? (
              <div className="participant-table">
                <div className="participant-table-header">
                  <span>{t("Participante")}</span>
                  <span>{t(shareBased?"Cotas":"Percentual")}</span>
                  <span>{t(stats.fixedBudget?"Contribuição combinada":"Contribuição calculada")}</span>
                  <span>
                    {stats.completed ? t("Prêmio calculado") : t("Prêmio conhecido")}
                  </span>
                </div>
                {visibleRoster
                  .slice(
                    (Math.min(
                      participantPage,
                      Math.max(1, Math.ceil(visibleRoster.length / 10)),
                    ) -
                      1) *
                      10,
                    Math.min(
                      participantPage,
                      Math.max(1, Math.ceil(visibleRoster.length / 10)),
                    ) * 10,
                  )
                  .map((p) => (
                    <div className={"participant-table-row"+(pendingById.has(p.id)?" participant-pending-row":"")} key={p.id} ref={p.id===focusedParticipant?highlightedParticipant:undefined} tabIndex={pendingById.has(p.id)?-1:undefined} data-contribution-pending={pendingById.has(p.id)?"true":undefined}>
                      <div className="participant-name">
                        <span className="participant-avatar">
                          {p.name.charAt(0).toUpperCase()}
                        </span>
                        <span>
                          <b>{p.name}</b>
                          {isManualParticipant(p)&&<span className="status manual-participant-badge">{t("Cadastro manual")}</span>}
                          {(()=>{const email=memberships.friends.find(f=>f.id===p.id)?.email.toLowerCase();const invite=invitesFor(memberships.items,{kind:"pool",id:pool.id}).find(i=>i.recipient_email.toLowerCase()===email);return <MemberStatus paid={p.contributionPaid} status={invite?.status}/>;})()}
                          {pool.participants.some(m=>m.id===p.id)?<><PaymentSwitch checked={p.contributionPaid} disabled={memberBusy} label={t("Pagamento confirmado")} onChange={paid=>void changeMembers(p.id,paid)}/>
                          <button type="button" className="text-btn friend-remove" disabled={memberBusy} onClick={()=>{setMemberRemove(p.id);setMemberError(false);}}><Trash2 size={14}/>{t("Remover participante")}</button></>:<small>{t("Participação histórica")}</small>}
                        </span>
                      </div>
                      <span data-label={t(shareBased?"Cotas":"Percentual")}>
                        {pool.participants.some(m=>m.id===p.id)?<>{shareBased&&p.shares}<small>{divisionPercent(pool,p).toLocaleString(i18n.resolvedLanguage,{maximumFractionDigits:2})}%</small></>:"—"}
                      </span>
                      <span data-label={t("Contribuição")}>
                        {cash(stats.agreedByParticipant[p.id] ?? 0)}{pendingById.has(p.id)&&<small className="pending-balance">{t("Saldo a contribuir")}: {cash(pendingById.get(p.id)!.owedCents)}</small>}{stats.fixedBudget&&(stats.agreedByParticipant[p.id]??0)!==(stats.contribution.byParticipant[p.id]??0)&&<small>{t("Custo rateado")}: {cash(stats.contribution.byParticipant[p.id]??0)}</small>}
                      </span>
                      <strong data-label={t("Prêmio")}>
                        {cash(stats.payout.byParticipant[p.id] ?? 0)}
                      </strong>
                    </div>
                  ))}
                {!pendingOnly&&(stats.unassignedShares>0||stats.contribution.unassigned>0||stats.payout.unassigned>0) && (
                  <div className="participant-table-row unassigned-row">
                    <div>{t(stats.fixedBudget?"Custo ou prêmio não atribuído":"Não atribuídas")}</div>
                    <span data-label={t(shareBased?"Cotas":"Percentual")}>{shareBased&&stats.unassignedShares?stats.unassignedShares:"—"}</span>
                    <span data-label={t("Contribuição")}>
                      {cash(stats.contribution.unassigned)}
                    </span>
                    <strong data-label={t("Prêmio")}>
                      {cash(stats.payout.unassigned)}
                    </strong>
                  </div>
                )}
              </div>
            ) : (
              <div className="empty">
                <Users size={26} />
                <p>
                  {t(pendingOnly?"Nenhuma contribuição pendente":"Nenhum participante. Adicione as pessoas que fazem parte do bolão.")}
                </p>
              </div>
            )}
            <Pagination
              page={Math.min(
                participantPage,
                Math.max(1, Math.ceil(visibleRoster.length / 10)),
              )}
              total={visibleRoster.length}
              size={10}
              onChange={setParticipantPage}
            />
            <small>
              {t("O cálculo usa centavos, distribui resíduos de arredondamento e considera o prêmio integral dos jogos vinculados. Confirme o valor indicado no comprovante oficial antes de efetuar qualquer pagamento.")}
            </small>
          </div>
          <div className="panel pool-participants"><ItemParticipants target={{kind:"pool",id:pool.id}} memberships={memberships} pool={pool} excludePoolMembers onAdd={onGameShare} onRemove={onMemberRemove}/></div>
          <PoolLedger pool={pool} games={games} draws={v.draws}/>
          <div className="section pool-games">
            <div className="spread">
              <div>
                <h2>{t("Jogos do bolão")}</h2>
                <p>{t("{{count}} jogo(s) vinculado(s)",{count:stats.linked.length})}</p>
              </div>
              <div className="pool-actions">
                <button className="secondary" disabled={!stats.linked.length} onClick={()=>setCostsOpen(true)}><Pencil size={17}/>{t("Alterar valores")}</button>
                <button className="secondary pool-delete-trigger" disabled={!stats.linked.length} onClick={()=>setGameRemovalOpen(true)}><Trash2 size={17}/>{t("Excluir jogos")}</button>
                <button className="secondary" onClick={() => setLinks(true)}>
                  <Link2 size={17} />{" "}{t("Vincular")}
                </button>
                <button
                  className="secondary"
                  onClick={() => onRegister(pool.id)}
                >
                  <Plus size={17} />{" "}{t("Registrar jogo")}
                </button>
              </div>
            </div>
            <ActionButton className="primary" busy={refreshing} disabled={!stats.linked.length} onClick={sync}>
              <RefreshCw size={17}/>{t("Conferir resultados")}
            </ActionButton>
            {message.length > 0 && (
              <div role="status" className="notice">
                {message.map(m=>t(m.key,{count:m.count})).join(" ")}
              </div>
            )}
            <PoolReceipts games={stats.linked}/>
            <div className="game-grid pool-game-grid">
              {orderGamesByHits(stats.assessments,v.draws,r=>r.game)
                .slice(
                  (Math.min(
                    gamePage,
                    Math.max(1, Math.ceil(stats.linked.length / 6)),
                  ) -
                    1) *
                    6,
                  Math.min(
                    gamePage,
                    Math.max(1, Math.ceil(stats.linked.length / 6)),
                  ) * 6,
                )
                .map(({ game: g, result: a }) => (
                  <article className={"game-card"+(refreshing?" skeleton-mask":"")} key={g.id} aria-busy={refreshing} inert={refreshing}>
                    <div className="spread">
                      <ModeTag mode={g.mode} contest={g.contest} />
                      <span className={"status " + a.status}>{t(resultLabels[a.status])}</span>
                    </div>
                    <div className="spread game-heading">
                      <div>
                        <h3>{t("Concurso")}{" "}{g.contest}</h3>
                        <small>
                          {t("Sorteio:")}{" "}
                          {formatDate(
                            v.draws[key(g.mode, g.contest)]?.date || g.drawDate,
                          )}{" "}
                          · {money(g.cost)}
                        </small>
                      </div>
                      <button
                        className="icon-btn"
                        aria-label={t("Editar jogo")}
                        onClick={() => onEditGame(g)}
                      >
                        <Pencil size={17} />
                      </button>
                    </div>
                    <GameBalls game={g} draw={v.draws[key(g.mode,g.contest)]}/>
                    <ItemParticipants target={{kind:"game",id:g.id}} game={g} memberships={memberships} onAdd={onManageParticipants} onRemove={onMemberRemove}/>
                    <div className="game-footer">
                      <span><GameMatchCount game={g} draw={v.draws[key(g.mode,g.contest)]}/>{translateAssessmentDetail(a.detail)}</span>
                      {a.status === "won" && (
                        <b>
                          {a.prize === null
                            ? t("Rateio a confirmar")
                            : money(a.prize)}
                        </b>
                      )}
                      {(a.status === "review" ||
                        a.status === "pending" ||
                        a.prize === null ||
                        g.manual) && (
                        <button
                          className="text-btn"
                          onClick={() => onReviewGame(g)}
                        >
                          {t("Conferir manualmente")}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
            </div>
            {!stats.linked.length && (
              <div className="panel empty">
                <TicketCheck size={28} />
                <p>{t("Nenhum jogo vinculado.")}</p>
              </div>
            )}
            <Pagination
              page={Math.min(
                gamePage,
                Math.max(1, Math.ceil(stats.linked.length / 6)),
              )}
              total={stats.linked.length}
              size={6}
              onChange={setGamePage}
            />
          </div>
        </>
      )}
      {importOpen && <ExcelImport createPool close={()=>setImportOpen(false)}/>}
      {exportOpen && <ExportReports kind="pools" ids={pool?[pool.id]:filtered.map(p=>p.id)} close={()=>setExportOpen(false)}/>}
      {edit && (
        <PoolForm
          pool={edit === true ? undefined : edit}
          close={() => setEdit(null)}
          onSaved={id=>open(id)}
        />
      )}
      {links && pool && (
        <PoolLinks poolId={pool.id} close={() => setLinks(false)} />
      )}
      {remove&&<DeletePool pool={remove} close={()=>setRemove(null)} onDeleted={()=>{setRemove(null);setSelected(null);void memberships.refresh();}}/>}
      {gameRemovalOpen&&pool&&stats&&<PoolGameRemoval poolId={pool.id} poolName={pool.name} games={stats.linked} close={()=>setGameRemovalOpen(false)} refreshMemberships={memberships.refresh} onDeleted={count=>{setGamePage(1);setMessage([{key:"{{count}} jogo(s) excluído(s) do bolão.",count}]);}}/>}
      {costsOpen&&pool&&stats&&<PoolGameCosts poolId={pool.id} games={stats.linked} close={()=>setCostsOpen(false)}/>}
      {memberRemove&&pool&&<Modal title={t("Remover participante")} size="compact" close={()=>{if(!memberBusy)setMemberRemove(null);}}><p>{t("O participante perderá o acesso ao bolão. O histórico será preservado.")}</p>{memberError&&<p className="notice warning">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}<div className="modal-actions"><button className="secondary" disabled={memberBusy} onClick={()=>setMemberRemove(null)}>{t("Cancelar")}</button><ActionButton className="danger" busy={memberBusy} onClick={()=>void changeMembers(memberRemove)}>{t("Remover participante")}</ActionButton></div></Modal>}
    </>
  );
}
