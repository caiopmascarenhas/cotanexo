import {drawCounts} from "../domain/lotteries";
import {ActionButton} from "./Feedback/Feedback";
import {useTranslation} from "react-i18next";
import "./ContestBrowser/ContestBrowser.i18n";
import { DateField } from "./Pickers";
import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Check,
  Clock,
  ExternalLink,
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { lotteryApi, useGetDrawQuery } from "../services/lotteryApi";
import { type Draw, type Mode, key } from "../domain/lotteries";
import {
  formatDate,
  contestHistory,
  contestMatchesMode,
  upcomingForMode,
  knownContestDate,
  toDateInput,
  type ContestSelection,
} from "../domain/contests";
import { ContestSkeleton, Skeleton } from "./Skeleton/Skeleton";
import { Balls } from "./Shared";
import { viradaEdition, viradaResultCandidates, isViradaContest, previousRegularContest } from "../domain/megaVirada";

export function useLatestContest(mode: Mode) {
  const special=mode==="megadavirada";
  const target=special?viradaResultCandidates()[0]?.contest:undefined;
  const query = useGetDrawQuery({ mode, contest:target }, { refetchOnMountOrArgChange: true,pollingInterval:60000,refetchOnFocus:true,skip:special&&!target });
  const latestOfficial = query.currentData;
  const previous = mode === "megasena" && latestOfficial && isViradaContest(latestOfficial.contest)
    ? previousRegularContest(latestOfficial.previousContest ? latestOfficial.previousContest + 1 : latestOfficial.contest)
    : undefined;
  const regularQuery = useGetDrawQuery({mode, contest:previous}, {skip:!previous,refetchOnMountOrArgChange:true,pollingInterval:60000});
  const cached = useAppSelector((s) =>
    Object.values(s.vault.draws)
      .filter((d) => (special?d.mode==="megasena"&&isViradaContest(d.contest):d.mode===mode&&contestMatchesMode(mode,d.contest)) && d.source !== "manual")
      .reduce<Draw | undefined>(
        (latest, d) => (!latest || d.contest > latest.contest ? d : latest),
        undefined,
      ),
  );
  const candidates = [latestOfficial, regularQuery.currentData, cached].filter((d): d is Draw => !!d && contestMatchesMode(mode,d.contest));
  const latest = candidates.reduce<Draw | undefined>((best,d)=>!best || d.contest>best.contest || (d.contest===best.contest && d.updatedAt>best.updatedAt) ? d : best,undefined);
  // The common API may return Virada as its latest draw. Its announced successor
  // is still the next regular contest (if published); do not expose Virada itself.
  const upcoming = upcomingForMode(mode, previous && latestOfficial && (!latest || latestOfficial.contest>latest.contest) ? latestOfficial : latest);
  return { latest, upcoming, query: previous ? regularQuery : query };
}

function ContestRow({
  mode,
  contest,
  latest,
  selected,
  onSelect,
  compact,
}: {
  mode: Mode;
  contest: number;
  latest?: Draw;
  selected?: number;
  onSelect: (s: ContestSelection) => void;
  compact?: boolean;
}) {
  const {t}=useTranslation("components.contestBrowser");
  const cached = useAppSelector((s) => s.vault.draws[key(mode, contest)]);
  const existing = contest === latest?.contest ? latest : cached;
  const query = useGetDrawQuery(
    { mode, contest },
    { skip: !!existing && existing.source !== "manual" },
  );
  const draw = query.currentData ?? existing;
  const loading = query.isFetching;
  if(loading&&!draw)return <ContestSkeleton compact={compact} count={drawCounts[mode]??6}/>;
  return (
    <button
      type="button"
      aria-busy={loading} disabled={loading}
      className={
        "contest-row " + (selected === contest ? "contest-selected" : "")+(loading?" skeleton-mask":"")
      }
      onClick={() =>
        onSelect({
          contest,
          date: toDateInput(draw?.date) || knownContestDate(mode, contest) || "",
          status: "completed",
        })
      }
    >
      <span className="contest-row-info">
        <b>{mode === "megadavirada" && viradaEdition(contest) ? t("edition",{year:viradaEdition(contest)?.year}) + " · " : ""}{t("contest",{number:contest})}</b>
        <small>
          {draw
            ? formatDate(draw.date)
            : knownContestDate(mode, contest)
              ? formatDate(knownContestDate(mode, contest))
              : query.isFetching
              ? <Skeleton width={85} height={11} />
              : t("unavailable")}
        </small>
      </span>
      {!compact && (draw ? <Balls mode={mode} numbers={draw.numbers} /> : loading &&
        <span className="balls">{Array.from({length: 6}, (_, i) => <Skeleton key={i} width={26} height={26} round />)}</span>)}
      <span className="contest-row-tail">
        {selected === contest ? (
          <Check size={17} />
        ) : loading ? (
          <Skeleton width={62} height={23} />
        ) : (
          <span className={"status " + (draw ? "won" : "pending")}>
            {draw ? t("completed") : t("notChecked")}
          </span>
        )}
      </span>
    </button>
  );
}

export default function ContestBrowser({
  mode,
  latest,
  upcoming,
  selected,
  onSelect,
  compact = false,
  loading = false,
  error = false,
}: {
  mode: Mode;
  latest?: Draw;
  upcoming?: ContestSelection;
  selected?: number;
  onSelect: (s: ContestSelection) => void;
  compact?: boolean;
  loading?: boolean;
  error?: boolean;
}) {
  const {t}=useTranslation("components.contestBrowser");
  const [page, setPage] = useState(1);
  const dispatch = useAppDispatch();
  const cache = useAppSelector(s => s.vault.draws);
  const [month, setMonth] = useState("");
  const [found, setFound] = useState<number[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  async function searchMonth() {
    if (!month) return;
    if(mode==="megadavirada"){setFound(viradaResultCandidates().filter(e=>e.date.startsWith(month)).map(e=>e.contest));setPage(1);setSearchError("");return;}
    if(!latest)return;
    setSearching(true); setFound(null); setSearchError("");
    const matches: number[] = [];
    try {
      let n = latest.contest, attempts = 0;
      while (n > 0 && attempts++ < 6000) {
        let d = cache[key(mode,n)] ?? (n === latest.contest ? latest : undefined);
        if (!d || d.source === "manual") {
          const req = dispatch(lotteryApi.endpoints.getDraw.initiate({mode,contest:n},{subscribe:false}));
          try { d = await req.unwrap(); } finally { req.unsubscribe(); }
        }
        const date = toDateInput(d.date);
        if (!date) throw Error("missing-draw-date");
        if (date.slice(0,7) < month) break;
        if (date.startsWith(month) && contestMatchesMode(mode,n)) matches.push(n);
        n = d.previousContest && d.previousContest < n ? d.previousContest : n-1;
      }
      if (attempts >= 6000) setSearchError("limit");
    } catch { setSearchError("incomplete"); }
    finally { setFound(matches); setPage(1); setSearching(false); }
  }
  const next = upcoming ?? upcomingForMode(mode, latest);
  const numbers = searching ? [] : found === null ? contestHistory(mode, latest, page) : found.slice((page-1)*5,page*5);
  const hasMore = found === null ? contestHistory(mode, latest, page + 1).length > 0 : found.length > page*5;
  return (
    <section className={"contest-browser " + (compact ? "compact" : "")}>
      <div className="spread">
        <h3>
          <CalendarDays size={18} /> {t("upcoming")}
        </h3>
        <span className="muted">{t("calendar")}</span>
      </div>
      {loading ? <ContestSkeleton compact/> : next ? (
        <button
          type="button"
          className={
            "contest-row upcoming-row " +
            (selected === next.contest ? "contest-selected" : "")
          }
          onClick={() => onSelect(next)}
        >
          <span className="contest-row-info">
            <b>{mode === "megadavirada" && viradaEdition(next.contest) ? t("edition",{year:viradaEdition(next.contest)?.year}) + " · " : ""}{t("contest",{number:next.contest})}</b>
            <small>{t("drawDate",{date:formatDate(next.date)})}</small>
          </span>
          <span className="contest-row-tail">
            <span className="status pending">
              <Clock size={13} /> {t("expected")}
            </span>
            {selected === next.contest && <Check size={17} />}
          </span>
        </button>
      ) : loading ? (
        <div role="status" aria-label={t("loadingNext")}><ContestSkeleton compact /></div>
      ) : (
        <p className="muted">{error ? t("calendarError") : t("noNext")}</p>
      )}
      <small>
        {t("later")}{" "}
        <a
          href="https://loterias.caixa.gov.br/Paginas/regras-sorteios.aspx"
          target="_blank"
          rel="noreferrer"
        >
          {t("official")} <ExternalLink size={12} />
        </a>
        .
      </small>
      <div className="form">
        <label>{t("month")}<DateField type="month" value={month} disabled={searching} onChange={e=>setMonth(e.target.value)}/></label>
        <ActionButton type="button" className="secondary" busy={searching} disabled={!month||(!latest&&mode!=="megadavirada")} onClick={()=>void searchMonth()}>{t("search")}</ActionButton>
        <button type="button" className="text-btn" disabled={searching} onClick={()=>{setFound(null);setMonth("");setPage(1);setSearchError("");}}>{t("clear")}</button>
        
        {searchError && <p role="alert" className="error">{t(searchError)}</p>}
        {!searchError && found?.length===0 && <p>{t("empty")}</p>}
      </div>
      <div className="spread contest-list-heading">
        <h3>{t("previous")}</h3>
        {numbers.length > 0 && <small>{t("recentFirst")}</small>}
      </div>
      {loading||searching?<div className="contest-list">{Array.from({length:5},(_,i)=><ContestSkeleton key={i} compact={compact} count={drawCounts[mode]??6}/>)}</div>:numbers.length > 0 ? (
        <>
          <div className="contest-list">
            {numbers.map((contest) => (
              <ContestRow
                key={contest}
                mode={mode}
                contest={contest}
                latest={latest}
                selected={selected}
                onSelect={onSelect}
                compact={compact}
              />
            ))}
          </div>
          <div className="pagination contest-pagination">
            <button
              type="button"
              className="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              aria-label={t("newer")}
            >
              <ChevronLeft size={18} />
            </button>
            <span>{t("page",{page})}</span>
            <button
              type="button"
              className="secondary"
              disabled={!hasMore}
              onClick={() => setPage((p) => p + 1)}
              aria-label={t("older")}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </>
      ) : loading ? (
        <div className="contest-list" role="status" aria-label={t("loadingPrevious")}>
          {Array.from({length: 5}, (_, i) => <ContestSkeleton key={i} compact={compact} count={drawCounts[mode]??6}/>)}
        </div>
      ) : (
        <p className="muted">{error ? t("previousError") : t("noPrevious")}</p>
      )}
    </section>
  );
}
