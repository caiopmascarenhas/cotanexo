import "./components/drawer.css";
import Friends from "./components/Friends";
import Home from "./screens/Home/Home";
import { Preferences, usePreferences } from "./components/Preferences";
import { Select } from "./components/Pickers";
import ExportReports from "./components/ExportReports";
import { formatDate } from "./domain/contests";
import { useState, useMemo, useEffect } from "react";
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
  Upload,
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
  type Game,
  type Mode,
} from "./domain/lotteries";
import { lotteryApi } from "./services/lotteryApi";
import { Balls, ModeTag, Modal, Pagination } from "./components/Shared";
import GameForm from "./components/GameForm";
import Results from "./components/Results";
import Pools from "./components/Pools";
import Insights from "./components/Insights";
import {useAccount} from "./components/AccountWorkspace";
import Invitations from "./components/Invitations";
import type {Target} from "./services/invitations";
import CloudSettings from "./components/CloudSettings";
import ArchiveSettings from "./components/ArchiveSettings";
import InstallSettings from "./components/InstallSettings";
import {syncResults} from "./app/syncResults";
import {claimDeadline} from "./domain/synchronization";
import {getArchivedFile,downloadBlob} from "./services/localVault";
import "./components/smart.css";
import CleanupSettings from "./components/Cleanup/CleanupSettings";
import {ActionButton,ListSkeleton} from "./components/Feedback/Feedback";
import { Skeleton, ResultSkeleton } from "./components/Skeleton/Skeleton";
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
export default function App() {
  const account=useAccount();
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
  const [exportOpen, setExportOpen] = useState(false);
  const dispatch = useAppDispatch(),
    store = useAppStore();
  const v = useAppSelector((s) => s.vault);
  const games = useMemo(() => gameSelectors.selectAll(v), [v]);
  const records = useMemo(
    () =>
      games.map((g) => ({ g, a: assess(g, v.draws[key(g.mode, g.contest)]) })),
    [games, v.draws],
  );
  const [page, setPage] = useState<Page>("home"),
    [form, setForm] = useState<Game | true | null>(null),
    [formPoolId, setFormPoolId] = useState<string | undefined>(undefined),
    [filter, setFilter] = useState("all"),
    [modeFilter, setModeFilter] = useState("all"),
    [search, setSearch] = useState(""),
    [listPage, setListPage] = useState(1),
    [deleteId, setDeleteId] = useState<string | null>(null),
    [manualGame, setManualGame] = useState<Game | null>(null),
    [manualStatus, setManualStatus] = useState<"won" | "lost">("won"),
    [manualPrize, setManualPrize] = useState(""),
    [sync, setSync] = useState(false),
    [message, setMessage] = useState<{key:string;count?:number}[]>([]);
  const won = records.filter((r) => r.a.status === "won"),
    pending = records.filter(
      (r) => r.a.status === "pending" || r.a.status === "review",
    ),
    spent = games.reduce((s, g) => s + g.cost, 0),
    earned = won.reduce((s, r) => s + (r.a.prize ?? 0), 0);
  const [downloading,setDownloading]=useState<string|null>(null);
  const go = (p: Page) => {
    setMenuOpen(false);
    setPage(p);
    setListPage(1);
    setFilter("all");
    setModeFilter("all");
    setSearch("");
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  async function downloadReceipt(g:Game){
    setDownloading(g.id);
    try{const f=await getArchivedFile(g.sourceFingerprint!);if(!f)throw Error();downloadBlob(f.blob,f.name);}
    catch{setMessage([{key:"Arquivo original indisponível neste dispositivo."}]);}finally{setDownloading(null);}
  }
  async function syncAll(manual=true) {
    if(!navigator.onLine)return;
    if(manual){setSync(true);setMessage([]);}
    try{
      const {updated,errors,newWinners}=await syncResults({manual});
      if(manual||newWinners)setMessage([
        {key:"{{count}} concurso(s) atualizado(s).",count:updated},
        ...(errors?[{key:"{{count}} não puderam ser consultados.",count:errors}]:[]),
        ...(newWinners?[{key:"{{count}} novo(s) jogo(s) premiado(s).",count:newWinners}]:[])
      ]);
      if(newWinners&&typeof Notification!=="undefined"&&Notification.permission==="granted"){
        const title=t("Novos resultados");const body=t("{{count}} novo(s) jogo(s) premiado(s).",{count:newWinners});
        if(navigator.serviceWorker)void navigator.serviceWorker.ready.then(reg=>reg.showNotification(title,{body})).catch(()=>{});
        else try{new Notification(title,{body});}catch{}
      }
    }finally{if(manual)setSync(false);}
  }
  useEffect(()=>{
    const check=()=>{if(document.visibilityState==="visible"&&games.length)void syncAll(false);};
    check();const timer=window.setInterval(check,15*60_000);
    window.addEventListener("focus",check);window.addEventListener("online",check);
    return()=>{window.clearInterval(timer);window.removeEventListener("focus",check);window.removeEventListener("online",check);};
  },[games.length]);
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
  const filtered = records.filter(
    ({ g, a }) =>
      (page !== "prizes" || a.status === "won") &&
      (filter === "all" || a.status === filter) &&
      (modeFilter === "all" || displayMode(g.mode,g.contest) === modeFilter) &&
      (!search ||
        [modes[displayMode(g.mode,g.contest)].name, String(g.contest), g.note, g.numbers.join(" ")]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase())),
  );
  const p = Math.min(listPage, Math.max(1, Math.ceil(filtered.length / 8)));
  const renderGame = ({ g, a }: (typeof records)[number]) => (
    <article className="game-card" key={g.id}>
      <div className="spread">
        <ModeTag mode={g.mode} contest={g.contest} />
        {sync && a.status === "pending" && !v.draws[key(g.mode, g.contest)] ? <Skeleton width={83} height={23}/> : <span className={"status " + a.status}>{t(statusLabels[a.status])}</span>}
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
            onClick={() => setDeleteId(g.id)}
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>
      <Balls
        mode={g.mode}
        numbers={g.numbers}
        hits={
          g.mode === "supersete" || g.mode === "loteca"
            ? []
            : v.draws[key(g.mode, g.contest)]?.numbers
        }
      />
      {g.extra && <small>{g.extra}</small>}
      {g.note && <p className="note">{g.note}</p>}
      {g.sourceFingerprint&&<ActionButton className="text-btn" busy={downloading===g.id} disabled={!!downloading} onClick={()=>void downloadReceipt(g)}>{t("Baixar comprovante")}</ActionButton>}
      {a.status==="won"&&<div className="form"><small>{g.claimedAt?t("Resgate registrado"):t("Resgate não registrado")}{!g.claimedAt&&claimDeadline(v.draws[key(g.mode,g.contest)]?.date)?" · "+formatDate(claimDeadline(v.draws[key(g.mode,g.contest)]?.date)):""}</small><button className="secondary" onClick={()=>dispatch(saveGame({...g,claimedAt:g.claimedAt?undefined:new Date().toISOString()}))}>{t(g.claimedAt?"Desfazer resgate":"Marcar resgatado")}</button></div>}
      <div className="game-footer">
        {sync && a.status === "pending" && !v.draws[key(g.mode, g.contest)] ? <div className="skeleton-game-result"><Skeleton width="75%"/><Skeleton width="45%" height={10}/></div> : <>
        <span>
          {a.hits !== null ? t("{{count}} acertos",{count:a.hits}) + " · " : ""}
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
        </>}
      </div>
    </article>
  );
  const stats = [
    {
      label: t("Jogos registrados"),
      value: String(games.length),
      icon: Ticket,
      small: t("{{count}} a conferir",{count:pending.length}),
    },
    {
      label: t("Valor registrado"),
      value: money(spent),
      icon: Wallet,
      small: t("Valor integral dos comprovantes"),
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
    <div className="app">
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
              aria-label={n.label}
              onClick={() => go(n.id)}
            >
              <n.icon size={21} aria-hidden="true" />
              <span className="nav-label">{n.label}</span>
              <span className="nav-short">{n.short}</span>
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
          <div className="account-top-actions"><button className="secondary" title={t("Convites")} aria-label={t("Convites")} onClick={()=>setInvites(true)}><Mail size={19}/><span className="invite-label">{t("Convites")}</span></button><button className="primary" onClick={() => setForm(true)}>
            <Plus size={20} /> <span>{t("Novo jogo")}</span>
          </button></div>
        </header>
        <div className="content">
          {inviteWarning.length>0&&<div className="notice warning" role="alert">{t("Não foi possível concluir. Confira os dados e tente novamente.")} {inviteWarning.join(", ")} <button className="text-btn" onClick={()=>setInviteWarning([])}>{t("Fechar")}</button></div>}
          {account&&(account.status==="error"||account.status==="conflict")&&<div className="notice warning" role="status">{t(account.status==="conflict"?"Outra sessão alterou os registros. Seu rascunho foi preservado.":"Sincronização indisponível. Tente novamente.")} <button className="text-btn" onClick={()=>go("settings")}>{t("Configurações")}</button></div>}
          {v.storageError && (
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
          {page === "home" && <><Home hasGames={!!games.length} recentGames={records.slice(0,4).map(renderGame)} stats={stats} onCreate={()=>setForm(true)} onResults={()=>go("results")} onGames={()=>go("games")}/><Insights onPrizes={()=>go("prizes")} onPools={()=>go("pools")} onCheck={()=>void syncAll()} syncing={sync}/></>}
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
                <div className="page-actions"><ActionButton className="secondary" busy={sync} disabled={!games.length} onClick={()=>void syncAll()}>
                  <RefreshCw size={18}/>{t("Conferir resultados")}
                </ActionButton>
                <button className="secondary" onClick={() => setExportOpen(true)}><ArrowDownToLine size={18}/> {t("Exportar jogos")}</button></div>
              </div>
              {page === "prizes" && (
                <div className="total-banner">
                  <Trophy size={26} />
                  <div>
                    <small>{t("Prêmios conhecidos")}</small>
                    <strong>{money(earned)}</strong>
                    <small>
                      {t("{{count}} jogos premiados · valores pendentes não incluídos",{count:won.length})}
                    </small>
                  </div>
                </div>
              )}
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
                    {Object.entries(statusLabels).map(([k, l]) => (
                      <option key={k} value={k}>
                        {t(l)}
                      </option>
                    ))}
                  </Select>
                )}
              </div>
              
              <p className="muted">{t("{{count}} registro(s)",{count:filtered.length})}</p>
              {sync?<ListSkeleton count={Math.min(8,filtered.length)||3}/>:filtered.length ? (
                <div className="game-grid">
                  {filtered.slice((p - 1) * 8, p * 8).map(renderGame)}
                </div>
              ) : sync && page === "prizes" ? <ResultSkeleton/> : (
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
            <Pools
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
          {page === "friends" && <Friends />}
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
              <section className="panel settings">
                <h2>{t("Backup dos dados")}</h2>
                <p>
                  {t("Os registros são sincronizados com sua conta. Você também pode exportar uma cópia de segurança. O backup não contém os arquivos originais.")}
                </p>
                <button className="secondary" onClick={backup}>
                  <ArrowDownToLine size={19} />{" "}{t("Exportar backup")}
                </button>
                <label className="secondary file-btn">
                  <Upload size={19} />{" "}{t("Importar backup")}
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => void restore(e.target.files?.[0])}
                  />
                </label>
              </section>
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
      {invites&&<Invitations target={invites===true?undefined:invites} close={()=>setInvites(null)}/>}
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
      {deleteId && (
        <Modal size="compact" title={t("Excluir registro?")} close={() => setDeleteId(null)}>
          <p>
            {t("Este jogo será removido da sua conta. O comprovante original não será afetado.")}
          </p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setDeleteId(null)}>
              {t("Cancelar")}
            </button>
            <button
              className="danger"
              onClick={() => {
                dispatch(deleteGame(deleteId));
                setDeleteId(null);
              }}
            >
              {t("Excluir")}
            </button>
          </div>
        </Modal>
      )}
      {manualGame && (
        <Modal title={t("Conferência manual")} close={() => setManualGame(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              dispatch(
                saveGame({
                  ...manualGame,
                  manual: {
                    status: manualStatus,
                    prize:
                      manualStatus === "lost"
                        ? 0
                        : manualPrize === ""
                          ? null
                          : Number(manualPrize),
                  },
                }),
              );
              setManualGame(null);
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
            <button className="primary">
              <CheckCircle2 size={18} />{" "}{t("Confirmar registro")}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
