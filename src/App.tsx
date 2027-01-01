import "./components/drawer.css";
import Friends from "./components/Friends";
import Home from "./screens/Home/Home";
import { Preferences, usePreferences } from "./components/Preferences";
import { Select } from "./components/Pickers";
import ExportReports from "./components/ExportReports";
import { formatDate } from "./domain/contests";
import { useState, useMemo, useEffect,useRef } from "react";
import {
  LayoutDashboard,
  Menu,
  X,
  Ticket,
  ChartNoAxesCombined,
  Trophy,
  Settings,
  Plus,
  ShieldCheck,
  ArrowDownToLine,
  Search,
  Trash2,
  Pencil,
  RefreshCw,
  CheckCircle2,
  Clock,
  Wallet,
  TicketCheck,
  Users,
  UserRoundPlus,
  Mail,
  Share2,
} from "lucide-react";
import { useAppDispatch, useAppSelector, useAppStore } from "./app/hooks";
import {
  gameSelectors,
  poolSelectors,
  deleteGame,
  saveGame,
  savePool,
  importSnapshot,
  snapshotSchema,
} from "./features/vault";
import {
  assess,
  translateAssessmentDetail,
  key,
  modes,
  displayModeKeys,
  displayMode,
  money,
  registeredCost,
  type Game,
  type Mode,
} from "./domain/lotteries";
import { lotteryApi } from "./services/lotteryApi";
import { GameBalls, GameMatchCount, ModeTag, Modal, Pagination } from "./components/Shared";
import GameForm from "./components/GameForm";
import Results from "./components/Results";
import Pools from "./components/Pools";
import Insights from "./components/Insights";
import {useAccount} from "./components/AccountWorkspace";
import Invitations from "./components/Invitations";
import {useInvitationInbox} from "./components/useInvitationInbox";
import PoolForm from "./components/PoolForm";
import ManualGameParticipants from "./components/ManualGameParticipants";
import {actInvite,type Target} from "./services/invitations";
import {ItemParticipants,useMemberships,type ParticipantRemoval} from "./components/ItemParticipants";
import CloudSettings from "./components/CloudSettings";
import ArchiveSettings from "./components/ArchiveSettings";
import BackupSettings from "./components/BackupSettings";
import InstallSettings from "./components/InstallSettings";
import {canonical} from "./services/vaultMerge";
import {gameWritesConfirmed} from "./services/gameWrites";
import {syncResults} from "./app/syncResults";
import {claimDeadline,needsGameReview} from "./domain/synchronization";
import {downloadBlob} from "./services/localVault";
import {getReceiptFile} from "./services/cloudVault";
import "./components/smart.css";
import CleanupSettings from "./components/Cleanup/CleanupSettings";
import {ActionButton} from "./components/Feedback/Feedback";
import {orderGamesByHits} from "./domain/gameOrdering";
import type {PendingPoolFocus} from "./domain/pendingContributions";
import {ReceivedGameCard,ShareTabs,type RecordScope} from "./components/ReceivedShares";
import {GameCardSkeleton} from "./components/Skeleton/Skeleton";
type Page = "home" | "games" | "pools" | "results" | "prizes" | "settings" | "friends";
const baseNav = [
  { id: "home", label: "Visão geral", short: "Início", icon: LayoutDashboard },
  { id: "games", label: "Meus jogos", short: "Jogos", icon: Ticket },
  { id: "pools", label: "Bolões", short: "Bolões", icon: Users },
  { id: "friends", label: "Amigos", short: "Amigos", icon: UserRoundPlus },
  { id: "results", label: "Resultados", short: "Resultados", icon: ChartNoAxesCombined },
  { id: "prizes", label: "Premiações", short: "Prêmios", icon: Trophy },
  { id: "settings", label: "Configurações", short: "Ajustes", icon: Settings },
] as const;
const statusLabels = {
  won: "Premiado",
  lost: "Não premiado",
  pending: "Aguardando",
  review: "Conferir manualmente",
};
export default function App({loading=false}:{loading?:boolean}) {
  const account=useAccount();
  const memberships=useMemberships(account?.user.id,!loading);
  const inbox=useInvitationInbox(account?.user.id);
  const [memberRemove,setMemberRemove]=useState<ParticipantRemoval|null>(null),[memberBusy,setMemberBusy]=useState(false),[memberError,setMemberError]=useState(false),[accountSync,setAccountSync]=useState(false),[recoveryDismissed,setRecoveryDismissed]=useState(false);
  const [menuOpen,setMenuOpen]=useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    const media = window.matchMedia("(max-width: 1100px)");
    const root = document.documentElement;
    const body = document.body;
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const originalTheme = theme?.content;
    const rootBackground = root.style.backgroundColor;
    const bodyBackground = body.style.backgroundColor;
    const restore = () => {
      root.style.backgroundColor = rootBackground;
      body.style.backgroundColor = bodyBackground;
      if (theme && originalTheme !== undefined) theme.content = originalTheme;
    };
    const update = () => {
      if (!media.matches) {
        restore();
        return;
      }
      const sidebar = document.getElementById("main-sidebar");
      const color = sidebar ? getComputedStyle(sidebar).backgroundColor : "#ffffff";
      root.style.backgroundColor = color;
      body.style.backgroundColor = color;
      if (theme) theme.content = color;
    };
    update();
    media.addEventListener("change", update);
    window.addEventListener("keydown", escape);
    return () => {
      restore();
      media.removeEventListener("change", update);
      window.removeEventListener("keydown", escape);
    };
  }, [menuOpen]);
  const preferences = usePreferences();
  const {t} = preferences;
  const nav = baseNav.map(n=>({...n,label:t(n.label),short:t(n.short)}));
  const [inviteWarning,setInviteWarning]=useState<string[]>([]);
  useEffect(()=>{const listener=(event:Event)=>setInviteWarning(old=>[...new Set([...old,...(event as CustomEvent<string[]>).detail])]);window.addEventListener("cotanexo:invite-warning",listener);return()=>window.removeEventListener("cotanexo:invite-warning",listener);},[]);
  const [invites,setInvites]=useState<Target|true|null>(null);
  const [manageTarget,setManageTarget]=useState<Target|null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const dispatch = useAppDispatch(),
    store = useAppStore();
  const v = useAppSelector((s) => s.vault);
  const managedGame=manageTarget?.kind==="game"?v.entities[manageTarget.id]:undefined;
  const managedPool=manageTarget?.kind==="pool"?v.pools.entities[manageTarget.id]:undefined;
  const games = useMemo(() => gameSelectors.selectAll(v), [v]);
  const sharedById = useMemo(()=>new Map(inbox.receivedGames.map(r=>[r.game.id,r])),[inbox.receivedGames]);
  const accessibleGames = useMemo(()=>[...games,...inbox.receivedGames.map(r=>r.game)].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),[games,inbox.receivedGames]);
  const records = useMemo(
    () => accessibleGames.map((g) => ({g,a:assess(g,v.draws[key(g.mode,g.contest)]),shared:sharedById.get(g.id)})),
    [accessibleGames,v.draws,sharedById],
  );
  const orderedRecords=useMemo(()=>orderGamesByHits(records,v.draws,r=>r.g),[records,v.draws]);
  const [recordScope,setRecordScope]=useState<RecordScope>("all");
  const [poolFocus,setPoolFocus]=useState<PendingPoolFocus|null>(null);
  const sharedPending=inbox.items.filter(i=>i.recipient_id===account?.user.id&&i.status==="pending");
  const dataLoading=loading||inbox.loading;
  const [page, setPage] = useState<Page>("home"),
    [form, setForm] = useState<Game | true | null>(null),
    [formPoolId, setFormPoolId] = useState<string | undefined>(undefined),
    [filter, setFilter] = useState("all"),
    [modeFilter, setModeFilter] = useState("all"),
    [search, setSearch] = useState(""),
    [listPage, setListPage] = useState(1),
    [deleteTarget, setDeleteTarget] = useState<Game | null>(null),
    [deleteBusy,setDeleteBusy]=useState(false),[deleteError,setDeleteError]=useState(false),
    [manualBusy,setManualBusy]=useState(false),[manualError,setManualError]=useState(false),
    [manualGame, setManualGame] = useState<Game | null>(null),
    [manualStatus, setManualStatus] = useState<"won" | "lost">("won"),
    [manualPrize, setManualPrize] = useState(""),
    [sync, setSync] = useState(false),
    [message, setMessage] = useState<{key:string;count?:number}[]>([]);
  const previousGameIds=useRef(new Set(games.map(g=>g.id)));
  useEffect(()=>{if(games.some(g=>!previousGameIds.current.has(g.id)))setListPage(1);previousGameIds.current=new Set(games.map(g=>g.id));},[games]);
  const won = records.filter((r) => r.a.status === "won"),
    pending = records.filter(
      (r) => r.a.status === "pending" || r.a.status === "review",
    ),
    spent = registeredCost(accessibleGames),
    earned = won.reduce((s, r) => s + (r.a.prize ?? 0), 0);
  const displayedPrizeRecords=filter==="unclaimed"?won.filter(r=>!r.shared&&!r.g.claimedAt):won;
  async function removeParticipant(){
    if(!memberRemove||memberBusy||!account)return;
    setMemberBusy(true);setMemberError(false);
    try{
      if(memberRemove.inviteId){
        await actInvite(memberRemove.inviteId,"revoke");
        await account.refresh();
      }else if(memberRemove.memberId){
        if(!await account.refresh())throw Error("sync");
        if(memberRemove.target.kind==="game"){
          const game=store.getState().vault.entities[memberRemove.target.id];
          if(game)dispatch(saveGame({...game,manualParticipants:(game.manualParticipants??[]).filter(p=>p.id!==memberRemove.memberId)}));
          if(!await account.flush())throw Error("sync");
          if(store.getState().vault.entities[memberRemove.target.id]?.manualParticipants?.some(p=>p.id===memberRemove.memberId))throw Error("concurrent change");
        }else{
        const pool=store.getState().vault.pools.entities[memberRemove.target.id];
        if(pool)dispatch(savePool({...pool,participants:pool.participants.filter(p=>p.id!==memberRemove.memberId)}));
        if(!await account.flush())throw Error("sync");
        if(store.getState().vault.pools.entities[memberRemove.target.id]?.participants.some(p=>p.id===memberRemove.memberId))throw Error("concurrent change");
        }
      }
      await memberships.refresh();setMemberRemove(null);
    }catch{setMemberError(true);}finally{setMemberBusy(false);}
  }
  function requestMemberRemoval(member:ParticipantRemoval){setMemberError(false);setMemberRemove(member);}
  async function syncAccount(){if(!account||accountSync)return;setAccountSync(true);try{if(!await account.refresh())setMessage([{key:"Sincronização indisponível. Tente novamente."}]);else setMessage([{key:"Sincronizado com a nuvem"}]);}finally{setAccountSync(false);}}
  const [downloading,setDownloading]=useState<string|null>(null);
  const go = (p: Page) => {
    setMenuOpen(false);
    setPage(p);
    setPoolFocus(null);
    setListPage(1);
    setFilter("all");
    setRecordScope("all");
    setModeFilter("all");
    setSearch("");
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  async function downloadReceipt(g:Game){
    setDownloading(g.id);
    try{const f=await getReceiptFile(g.sourceFingerprint!,g.sourceName||"",account?.user.id);downloadBlob(f.blob,f.name);}
    catch{setMessage([{key:"Arquivo original indisponível neste dispositivo."}]);}finally{setDownloading(null);}
  }
  async function syncAll(manual=true,reportGlobal=true) {
    if(!navigator.onLine){if(manual&&reportGlobal)setMessage([{key:"Sincronização indisponível. Tente novamente."}]);return null;}
    if(manual){setSync(true);setListPage(1);if(reportGlobal)setMessage([]);void inbox.refresh();}
    try{
      const {updated,errors,newWinners}=await syncResults({manual,additionalGames:inbox.receivedGames.map(r=>r.game)});
      if((manual&&reportGlobal)||(!manual&&newWinners))setMessage([
        {key:"{{count}} concurso(s) atualizado(s).",count:updated},
        ...(errors?[{key:"{{count}} não puderam ser consultados.",count:errors}]:[]),
        ...(newWinners?[{key:"{{count}} novo(s) jogo(s) premiado(s).",count:newWinners}]:[])
      ]);
      if(newWinners&&typeof Notification!=="undefined"&&Notification.permission==="granted"){
        const title=t("Novos resultados");const body=t("{{count}} novo(s) jogo(s) premiado(s).",{count:newWinners});
        if(navigator.serviceWorker)void navigator.serviceWorker.ready.then(reg=>reg.showNotification(title,{body})).catch(()=>{});
        else try{new Notification(title,{body});}catch{}
      }
      return {updated,errors,newWinners};
    }catch{if(manual&&reportGlobal)setMessage([{key:"Sincronização indisponível. Tente novamente."}]);return null;}finally{if(manual)setSync(false);}
  }
  useEffect(()=>{
    const check=()=>{if(!loading&&document.visibilityState==="visible"&&accessibleGames.length)void syncAll(false);};
    check();const timer=window.setInterval(check,15*60_000);
    window.addEventListener("focus",check);window.addEventListener("online",check);
    return()=>{window.clearInterval(timer);window.removeEventListener("focus",check);window.removeEventListener("online",check);};
  },[accessibleGames.length,loading]);
  function backup() {
    const state = store.getState().vault;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            version: 1,
            games: gameSelectors.selectAll(state),
            draws: Object.values(state.draws),
            pools: poolSelectors.selectAll(state.pools),
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = t("cotanexo-backup.json");
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function restore(file?: File) {
    if (!file) return;
    try {
      if (file.size > 20 * 1024 * 1024) throw Error();
      const snap = snapshotSchema.parse(JSON.parse(await file.text()));
      dispatch(importSnapshot(snap));
      setMessage([{key:"Backup importado. Os jogos e bolões foram mesclados por identificador."}]);
    } catch {
      setMessage([{key:"Backup inválido ou incompatível."}]);
    }
  }
  const filtered = orderedRecords.filter(
    ({ g, a, shared }) =>
      (recordScope==="all"||(recordScope==="shared"?!!shared:!shared)) &&
      (page !== "prizes" || a.status === "won") &&
      (filter === "all" || (filter==="needs-review"?needsGameReview(a):filter==="unclaimed"?!shared&&a.status==="won"&&!g.claimedAt:a.status === filter)) &&
      (modeFilter === "all" || displayMode(g.mode,g.contest) === modeFilter) &&
      (!search ||
        [modes[displayMode(g.mode,g.contest)].name, String(g.contest), g.note, g.numbers.join(" ")]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase())),
  );
  const p = Math.min(listPage, Math.max(1, Math.ceil(filtered.length / 8)));
  const renderGame = ({ g, a, shared }: (typeof records)[number]) => shared ? <ReceivedGameCard key={g.id} record={shared} draw={v.draws[key(g.mode,g.contest)]} sync={sync}/> : (
    <article className={"game-card"+(sync?" skeleton-mask":"")} key={g.id} aria-busy={sync} inert={sync}>
      <div className="spread">
        <ModeTag mode={g.mode} contest={g.contest} />
        <span className={"status " + a.status}>{t(statusLabels[a.status])}</span>
      </div>
      <div className="spread game-heading">
        <div>
          <h3>{t("Concurso")}{" "}{g.contest}</h3>
          {g.poolId && v.pools.entities[g.poolId] && (
            <small className="pool-game-label">
              <Users size={13} /> {v.pools.entities[g.poolId]?.name}
            </small>
          )}
          <small>
            {t("Compra:")}{" "}{formatDate(g.date)} · {money(g.cost)}
          </small>
          <small className="game-draw-date">
            {t("Sorteio:")}{" "}
            {formatDate(v.draws[key(g.mode, g.contest)]?.date || g.drawDate)}
          </small>
        </div>
        <div className="actions">
          <button className="icon-btn" title={t("Compartilhar")} aria-label={t("Compartilhar")} onClick={()=>setInvites({kind:"game",id:g.id})}><Share2 size={17}/></button>
          <button
            className="icon-btn"
            title={t("Editar")}
            aria-label={t("Editar jogo")}
            onClick={() => setForm(g)}
          >
            <Pencil size={17} />
          </button>
          <button
            className="icon-btn"
            title={t("Excluir")}
            aria-label={t("Excluir jogo")}
            onClick={() => {setDeleteError(false);setDeleteTarget(g);}}
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>
      <GameBalls game={g} draw={v.draws[key(g.mode,g.contest)]}/>
      {g.extra && <small>{g.extra}</small>}
      {g.note && <p className="note">{g.note}</p>}
      {g.sourceFingerprint&&<ActionButton className="text-btn" busy={downloading===g.id} disabled={!!downloading} onClick={()=>void downloadReceipt(g)}>{t("Baixar comprovante")}</ActionButton>}
      {a.status==="won"&&<div className="form"><small>{g.claimedAt?t("Resgate registrado"):t("Resgate não registrado")}{!g.claimedAt&&claimDeadline(v.draws[key(g.mode,g.contest)]?.date)?" · "+formatDate(claimDeadline(v.draws[key(g.mode,g.contest)]?.date)):""}</small><button className="secondary" onClick={()=>dispatch(saveGame({...g,claimedAt:g.claimedAt?undefined:new Date().toISOString()}))}>{t(g.claimedAt?"Desfazer resgate":"Marcar resgatado")}</button></div>}
      {g.poolId&&v.pools.entities[g.poolId]&&<ItemParticipants target={{kind:"pool",id:g.poolId}} pool={v.pools.entities[g.poolId]} showPoolMembers memberships={memberships} onAdd={setManageTarget} onRemove={requestMemberRemoval}/>}
      <ItemParticipants target={{kind:"game",id:g.id}} game={g} memberships={memberships} onAdd={setManageTarget} onRemove={requestMemberRemoval}/>
      <div className="game-footer">
        <span>
          <GameMatchCount game={g} draw={v.draws[key(g.mode,g.contest)]}/>
          {translateAssessmentDetail(a.detail)}
        </span>
        {a.status === "won" && (
          <b>{a.prize === null ? t("Rateio a confirmar") : money(a.prize)}</b>
        )}
        {(a.status === "review" ||
          a.status === "pending" ||
          a.prize === null ||
          !!g.manual) && (
          <button
            className="text-btn"
            onClick={() => {
              setManualGame(g);
              setManualStatus("won");
              setManualPrize("");
            }}
          >
            {t("Conferir manualmente")}
          </button>
        )}
      </div>
    </article>
  );
  const stats = [
    {
      label: t("Jogos registrados"),
      value: String(accessibleGames.length),
      icon: Ticket,
      small: t("{{count}} a conferir",{count:pending.length}),
    },
    {
      label: t("Valor registrado"),
      value: money(spent),
      icon: Wallet,
      small: t("Comprovantes próprios e compartilhados"),
    },
    {
      label: t("Jogos premiados"),
      value: String(won.length),
      icon: TicketCheck,
      small: t("Resultados conferidos"),
    },
    {
      label: t("Prêmios conhecidos"),
      value: money(earned),
      icon: Trophy,
      small:
        t("{{count}} com valor a confirmar",{count:won.filter(r=>r.a.prize===null).length}),
    },
  ];
  return (
    <div className="app" aria-busy={loading} inert={loading}>
      {menuOpen&&<button className="drawer-overlay" aria-label={t("Fechar")} onClick={()=>setMenuOpen(false)}/>}
      <aside id="main-sidebar" className={"sidebar"+(menuOpen?" drawer-open":"")}>
        <button className="drawer-close icon-btn" aria-label={t("Fechar")} onClick={()=>setMenuOpen(false)}><X size={22}/></button>
        <button className="brand" onClick={() => go("home")} aria-label={t("CotaNexo, início")}>
          <span className="logo"><TicketCheck size={25} /></span>
          <span className="brand-text">CotaNexo<span className="brand-sub">{t("MEUS COMPROVANTES")}</span></span>
        </button>
        <nav aria-label={t("Navegação principal")}>
          {nav.map((n) => (
            <button
              key={n.id}
              className={page === n.id ? "selected" : ""}
              aria-current={page === n.id ? "page" : undefined}
              aria-label={n.id==="friends"&&inbox.counts.friendship?n.label+" · "+t("Convites pendentes: {{count}}",{count:inbox.counts.friendship}):n.label}
              onClick={() => go(n.id)}
            >
              <n.icon size={21} aria-hidden="true" />
              <span className="nav-label">{n.label}</span>
              <span className="nav-short">{n.short}</span>
              {n.id==="friends"&&inbox.counts.friendship>0&&<span aria-hidden="true" className="friend-nav-badge">{inbox.counts.friendship>99?"99+":inbox.counts.friendship}</span>}
            </button>
          ))}
        </nav>
        <div className="private">
          <ShieldCheck size={20} />
          <div>
            <b>{t("Seus dados, só seus")}</b>
            <small>{t("Sincronização privada na nuvem")}</small>
          </div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <div className="header-context">
            <button className="mobile-brand drawer-toggle" onClick={() => setMenuOpen(v=>!v)} aria-label={t("Navegação principal")} aria-expanded={menuOpen} aria-controls="main-sidebar">
              <span className="logo"><Menu size={22} /></span>
            </button>
            <div className="crumb">
              <span className="crumb-prefix">{t("Meu painel")}{" "}<span>/</span></span>
              <strong>{nav.find((n) => n.id === page)?.label}</strong>
            </div>
          </div>
          <div className="account-top-actions"><button className="secondary inbox-trigger" title={t("Convites")} aria-label={inbox.counts.total?t("Convites pendentes: {{count}}",{count:inbox.counts.total}):t("Convites")} onClick={()=>setInvites(true)}><Mail size={19}/><span className="invite-label">{t("Convites")}</span>{inbox.counts.total>0&&<span className="inbox-badge" aria-hidden="true">{inbox.counts.total>99?"99+":inbox.counts.total}</span>}</button><span className="inbox-announcement" role="status" aria-live="polite">{inbox.counts.total>0?t("Convites pendentes: {{count}}",{count:inbox.counts.total}):""}</span><button className="primary" onClick={() => setForm(true)}>
            <Plus size={20} /> <span>{t("Novo jogo")}</span>
          </button></div>
        </header>
        <div className="content">
          {inviteWarning.length>0&&<div className="notice warning" role="alert">{t("Não foi possível concluir. Confira os dados e tente novamente.")} {inviteWarning.join(", ")} <button className="text-btn" onClick={()=>setInviteWarning([])}>{t("Fechar")}</button></div>}
          {account&&(account.status==="error"||account.status==="conflict")&&<div className="notice warning account-sync-notice" role="status"><span>{t(account.status==="conflict"?"Não foi possível guardar uma cópia do rascunho. Exporte-o antes de continuar.":"Sincronização indisponível. Tente novamente.")}</span><ActionButton className="secondary" busy={accountSync} onClick={()=>void syncAccount()}><RefreshCw size={16}/>{t("Sincronizar agora")}</ActionButton><button className="text-btn" onClick={()=>go("settings")}>{t("Configurações")}</button></div>}
          {account?.recovery&&account.status!=="conflict"&&!loading&&!recoveryDismissed&&<div className="notice account-sync-notice" role="status"><span>{t("Alterações de outra sessão foram reconciliadas. Uma cópia local está disponível.")}</span><button className="text-btn" onClick={()=>void account.downloadRecovery()}>{t("Baixar alterações preservadas")}</button><button className="icon-btn" title={t("Fechar")} aria-label={t("Fechar")} onClick={()=>setRecoveryDismissed(true)}><X size={16}/></button></div>}
          {!loading&&v.storageError && (
            <div className="notice warning">
              {t("Armazenamento indisponível ou cheio. Exporte um backup antes de sair.")}
            </div>
          )}
          {message.length > 0 && (
            <div className="notice" role="status">
              {message.map(m=>t(m.key,{count:m.count})).join(" ")}
              <button className="text-btn" onClick={() => setMessage([])}>
                {t("Fechar")}
              </button>
            </div>
          )}
          {inbox.sharedFailed&&["home","games","pools","prizes"].includes(page)&&<div className="notice warning" role="alert">{t("Não foi possível atualizar os compartilhamentos.")} <ActionButton className="secondary" busy={inbox.loading} onClick={()=>void inbox.refresh()}>{t("Atualizar")}</ActionButton></div>}
          {page === "home" && <><Home loading={dataLoading} hasGames={dataLoading||!!accessibleGames.length} recentGames={dataLoading?Array.from({length:2},(_,i)=><GameCardSkeleton key={i}/>):records.slice(0,4).map(renderGame)} stats={stats} onCreate={()=>setForm(true)} onResults={()=>go("results")} onGames={()=>go("games")}/><Insights onGames={()=>{go("games");setFilter("needs-review");}} onPrizes={()=>{go("prizes");setFilter("unclaimed");setRecordScope("own");}} onPools={focus=>{go("pools");setPoolFocus(focus);}} onCheck={()=>syncAll(true,false)} syncing={sync} loading={dataLoading} sharedGames={inbox.receivedGames.map(r=>r.game)}/></> }
          {(page === "games" || page === "prizes") && (
            <>
              <div className="page-head">
                <div>
                  <h1>{page === "games" ? t("Meus jogos") : t("Premiações")}</h1>
                  <p>
                    {page === "games"
                      ? t("Organize e confira seus comprovantes.")
                      : t("Acompanhe os valores e resultados registrados.")}
                  </p>
                </div>
                <div className="page-actions"><ActionButton className="secondary" busy={sync} disabled={!accessibleGames.length} onClick={()=>void syncAll()}>
                  <RefreshCw size={18}/>{t("Conferir resultados")}
                </ActionButton>
                <button className="secondary" onClick={() => setExportOpen(true)}><ArrowDownToLine size={18}/> {t("Exportar jogos")}</button></div>
              </div>
              {page === "prizes" && (
                <div className="total-banner">
                  <Trophy size={26} />
                  <div>
                    <small>{t(filter==="unclaimed"?"Prêmios sem resgate registrado":"Prêmios conhecidos")}</small>
                    <strong>{money(displayedPrizeRecords.reduce((sum,r)=>sum+(r.a.prize??0),0))}</strong>
                    <small>
                      {t("{{count}} jogos premiados · valores pendentes não incluídos",{count:displayedPrizeRecords.length})}
                    </small>
                  </div>
                </div>
              )}
              <ShareTabs scope={recordScope} onChange={scope=>{setRecordScope(scope);setListPage(1);if(scope==="shared"&&filter==="unclaimed")setFilter("all");}} own={records.filter(r=>!r.shared&&(page!=="prizes"||r.a.status==="won")).length} shared={records.filter(r=>r.shared&&(page!=="prizes"||r.a.status==="won")).length}/>
              {page==="games"&&sharedPending.length>0&&<div className="notice">{t("Convites pendentes: {{count}}",{count:sharedPending.length})} <button className="text-btn" onClick={()=>setInvites(true)}>{t("Convites")}</button></div>}
              <div className="filters panel">
                <label>
                  <Search size={18} />
                  <input
                    placeholder={t("Buscar concurso ou dezenas")}
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setListPage(1);
                    }}
                  />
                </label>
                <Select
                  aria-label={t("Modalidade")}
                  value={modeFilter}
                  onChange={(e) => {
                    setModeFilter(e.target.value);
                    setListPage(1);
                  }}
                >
                  <option value="all">{t("Todas modalidades")}</option>
                  {displayModeKeys.map((k) => (
                    <option key={k} value={k}>
                      {modes[k].name}
                    </option>
                  ))}
                </Select>
                {page === "games" && (
                  <Select
                    aria-label={t("Status")}
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setListPage(1);
                    }}
                  >
                    <option value="all">{t("Todos os status")}</option>
                    <option value="needs-review">{t("A conferir")}</option>
                    {Object.entries(statusLabels).map(([k, l]) => (
                      <option key={k} value={k}>
                        {t(l)}
                      </option>
                    ))}
                  </Select>
                )}
                {page==="prizes"&&<Select aria-label={t("Status do resgate")} value={filter} onChange={e=>{setFilter(e.target.value);setListPage(1);if(e.target.value==="unclaimed")setRecordScope("own");}}>
                  <option value="all">{t("Todos os prêmios")}</option><option value="unclaimed">{t("Prêmios sem resgate registrado")}</option>
                </Select>}
              </div>
              
              <p className="muted">{t("{{count}} registro(s)",{count:filtered.length})}</p>
              {dataLoading ? <div className="game-grid"><GameCardSkeleton/><GameCardSkeleton/></div> : filtered.length ? (
                <div className="game-grid">
                  {filtered.slice((p - 1) * 8, p * 8).map(renderGame)}
                </div>
              ) : (
                <div className="empty panel">
                  <Clock size={25} />
                  <h3>{t("Nenhum registro encontrado")}</h3>
                  <p>
                    {t("Os resultados e os filtros aparecerão conforme você registrar seus comprovantes.")}
                  </p>
                </div>
              )}
              <Pagination
                page={p}
                total={filtered.length}
                size={8}
                onChange={setListPage}
              />
            </>
          )}
          {page === "pools" && (
            <Pools pendingFocus={poolFocus} receivedShares={inbox.receivedShares.filter(s=>s.invite.kind==="pool")} receivedLoading={dataLoading} receivedFailed={inbox.sharedFailed} refreshReceived={inbox.refresh} pendingReceived={sharedPending.filter(i=>i.kind==="pool").length} onReceivedInvites={()=>setInvites(true)} memberships={memberships} onMemberRemove={requestMemberRemoval} onGameShare={setInvites} onManageParticipants={setManageTarget}
              onShare={(id)=>setInvites({kind:"pool",id})}
              onRegister={(id) => {
                setFormPoolId(id);
                setForm(true);
              }}
              onEditGame={(g) => setForm(g)}
              onReviewGame={(g) => {
                setManualGame(g);
                setManualStatus(g.manual?.status ?? "won");
                setManualPrize(
                  g.manual?.prize == null ? "" : String(g.manual.prize),
                );
              }}
            />
          )}
          {page === "friends" && <Friends inbox={inbox}/>}
          {page === "results" && <Results />}
          {page === "settings" && (
            <>
              <div className="page-head">
                <div>
                  <h1>{t("Configurações")}</h1>
                  <p>{t("Controle seus dados e sua privacidade.")}</p>
                </div>
              </div>
              <Preferences {...preferences}/>
              <section className="panel settings"><h2>{t("Notificações")}</h2><p>{t("Receba avisos de novos resultados enquanto o aplicativo estiver aberto.")}</p><button className="secondary" onClick={()=>{if(typeof Notification!=="undefined")void Notification.requestPermission().then(p=>setMessage([{key:p==="granted"?"Notificações autorizadas.":"Notificações não autorizadas."}]));else setMessage([{key:"Notificações indisponíveis neste dispositivo."}]);}}>{t("Ativar notificações")}</button></section>
              <ArchiveSettings/>
              <InstallSettings/>
              <BackupSettings backup={backup} restore={restore}/>
              <CleanupSettings backup={backup} onDeleted={count=>setMessage([{key:"{{count}} jogo(s) excluído(s) do dispositivo.",count}])}/>
              <section className="panel settings">
                <h2>{t("Privacidade")}</h2>
                <p>
                  {t("A leitura de imagens e PDFs acontece no dispositivo. Os serviços de resultados recebem apenas a modalidade e o concurso solicitado. O reconhecimento utiliza modelos de idioma hospedados neste site, sem transferir os comprovantes.")}
                </p>
                <p>
                  {t("Este aplicativo não realiza apostas nem substitui a conferência oficial dos bilhetes.")}
                </p>
              </section>
            </>
          )}
          <CloudSettings visible={page === "settings"}/>
          <footer>
            {t("Conferência pessoal · confirme premiações no")}{" "}
            <a
              href="https://loterias.caixa.gov.br"
              target="_blank"
              rel="noreferrer"
            >
              {t("Portal das Loterias Caixa")}
            </a>
            .
          </footer>
        </div>
      </main>
      {managedGame&&<ManualGameParticipants key={managedGame.id} game={managedGame} close={()=>setManageTarget(null)} onInvite={()=>{setInvites({kind:"game",id:managedGame.id});setManageTarget(null);}}/>}
      {managedPool&&<PoolForm key={managedPool.id} pool={managedPool} participantsOnly close={()=>setManageTarget(null)} onSaved={()=>void memberships.refresh()}/>}
      {invites&&<Invitations key={invites===true?"inbox":invites.kind+":"+invites.id} inbox={inbox} target={invites===true?undefined:invites} close={()=>setInvites(null)}/>}
      {exportOpen && <ExportReports kind="games" ids={filtered.map(r=>r.g.id)} close={()=>setExportOpen(false)}/>}
      {form && (
        <GameForm
          existing={form === true ? undefined : form}
          initialPoolId={formPoolId}
          close={() => {
            setForm(null);
            setFormPoolId(undefined);
          }}
        />
      )}
      {deleteTarget&&<Modal size="compact" title={t("Excluir registro?")} closeDisabled={deleteBusy} close={()=>setDeleteTarget(null)}>
        <p>{t("Este jogo será removido da sua conta. O comprovante original não será afetado.")}</p>
        {deleteError&&<p className="error" role="alert">{t("Não foi possível confirmar a exclusão. Tente novamente para sincronizar.")}</p>}
        <div className="modal-actions"><button className="secondary" disabled={deleteBusy} onClick={()=>setDeleteTarget(null)}>{t("Cancelar")}</button>
        <ActionButton className="danger" busy={deleteBusy} onClick={async()=>{
         if(deleteBusy)return;setDeleteBusy(true);setDeleteError(false);
         try{
          if(account&&!await account.refresh())throw Error("sync");
          const current=store.getState().vault.entities[deleteTarget.id];
          if(current&&canonical(current)!==canonical(deleteTarget))throw Error("concurrent change");
          if(current)dispatch(deleteGame(deleteTarget.id));
          if(account&&!await account.flush())throw Error("sync");
          if(store.getState().vault.entities[deleteTarget.id])throw Error("not deleted");
          void memberships.refresh();setDeleteTarget(null);
         }catch{setDeleteError(true);}finally{setDeleteBusy(false);}
        }}>{t("Excluir")}</ActionButton></div>
      </Modal>}
      {manualGame && (
        <Modal title={t("Conferência manual")} closeDisabled={manualBusy} close={() => {setManualError(false);setManualGame(null);}}>
          <form
            className="form"
            onSubmit={async(e) => {
              e.preventDefault();if(manualBusy)return;setManualBusy(true);setManualError(false);
              try{
               if(account&&!await account.refresh())throw Error("sync");
               const current=store.getState().vault.entities[manualGame.id];
               if(!current||current.mode!==manualGame.mode||current.contest!==manualGame.contest||current.numbers.join()!==manualGame.numbers.join()||current.extra!==manualGame.extra)throw Error("changed");
               const updated={...current,manual:{status:manualStatus,prize:manualStatus==="lost"?0:manualPrize===""?null:Number(manualPrize)}};
               dispatch(saveGame(updated));
               if(account&&!await account.flush())throw Error("sync");
               if(!gameWritesConfirmed([updated],store.getState().vault.entities))throw Error("sync");
               setManualGame(null);
              }catch{setManualError(true);}finally{setManualBusy(false);}
            }}
          >
            <p>
              {t("Confira o bilhete e os rateios oficiais antes de registrar o resultado.")}
            </p>
            <label>
              {t("Status")}
              <Select
                value={manualStatus}
                onChange={(e) =>
                  setManualStatus(e.target.value as "won" | "lost")
                }
              >
                <option value="won">{t("Premiado")}</option>
                <option value="lost">{t("Não premiado")}</option>
              </Select>
            </label>
            {manualStatus === "won" && (
              <label>
                {t("Valor confirmado (opcional)")}
                <input
                  type="number"
                  min="0"
                  step=".01"
                  value={manualPrize}
                  onChange={(e) => setManualPrize(e.target.value)}
                />
              </label>
            )}
            {manualError&&<p role="alert" className="error">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}
            <ActionButton className="primary" busy={manualBusy} type="submit"><CheckCircle2 size={18}/>{t("Confirmar registro")}</ActionButton>
          </form>
        </Modal>
      )}
      {memberRemove&&<Modal title={t("Remover participante")} size="compact" close={()=>{if(!memberBusy)setMemberRemove(null);}}>
        <p><strong>{memberRemove.name}</strong></p>
        <p>{t(memberRemove.memberId?(memberRemove.target.kind==="pool"?"O participante será removido do bolão. O histórico será preservado.":"O cadastro manual será removido somente deste jogo."):memberRemove.target.kind==="pool"?"O participante perderá o acesso ao bolão. O histórico será preservado.":"O participante perderá o acesso a este jogo. A amizade será mantida.")}</p>
        {memberError&&<p role="alert" className="error">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}
        <div className="modal-actions"><button className="secondary" disabled={memberBusy} onClick={()=>setMemberRemove(null)}>{t("Cancelar")}</button><ActionButton className="danger" busy={memberBusy} onClick={()=>void removeParticipant()}>{t("Remover participante")}</ActionButton></div>
      </Modal>}
    </div>
  );
}
