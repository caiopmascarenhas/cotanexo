import { displayLocale, formatPrizeDescription } from "../i18n/format";
import {useTranslation} from "react-i18next";
import "../screens/Results/Results.i18n";
import { Select, DateField } from "./Pickers";
import { useState } from "react";
import {
  RefreshCw,
  Calendar,
  ExternalLink,
  Search,
  Database,
} from "lucide-react";
import { useGetDrawQuery } from "../services/lotteryApi";
import {
  displayModeKeys,
  modes,
  key,
  money,
  drawSchema,
  isValidDraw,
  type Mode,
  type Draw,
} from "../domain/lotteries";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { saveDraw } from "../features/vault";
import { Balls, ModeTag, Modal } from "./Shared";
import {ActionButton} from "./Feedback/Feedback";
import { ResultSkeleton } from "./Skeleton/Skeleton";
import ContestBrowser, { useLatestContest } from "./ContestBrowser";
import {todayInBrazil} from "../domain/megaVirada";
import { formatDate, knownContestDate, contestMatchesMode } from "../domain/contests";
export function ManualDraw({
  mode,
  contest,
  close,
}: {
  mode: Mode;
  contest?: number;
  close: () => void;
}) {
  const {t}=useTranslation("screens.results");
  const [n, setN] = useState(String(contest ?? "")),
    [date, setDate] = useState(""),
    [numbers, setNumbers] = useState(""),
    [error, setError] = useState("");
  const dispatch = useAppDispatch();
  return (
    <Modal title={t("label0")} close={close}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!contestMatchesMode(mode,Number(n))) { setError("contestMismatch");return; }
          const d = drawSchema.safeParse({
            mode,
            contest: Number(n),
            date,
            numbers: numbers
              .trim()
              .split(/[\s,;]+/)
              .map(Number),
            second: [],
            prizes: [],
            nextDate: "",
            nextPrize: 0,
            accumulated: false,
            extra: "",
            source: "manual",
            updatedAt: new Date().toISOString(),
          });
          const m = modes[mode];
          if (
            !d.success ||
            !numbers.trim() ||
            !isValidDraw(d.data) ||
            d.data.numbers.some((v) => v < m.first || v > m.range)
          ) {
            setError("label1");
            return;
          }
          dispatch(saveDraw(d.data));
          close();
        }}
      >
        <p>
          {t("label2")}
        </p>
        <label>
          {t("label3")}
          <input
            required
            type="number"
            min="1"
            value={n}
            onChange={(e) => setN(e.target.value)}
          />
        </label>
        <label>
          {t("label4")}
          <DateField
            required
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          {t("label5")}
          <textarea
            required
            value={numbers}
            onChange={(e) => setNumbers(e.target.value)}
          />
        </label>
        {error && <p className="error">{t(error)}</p>}
        <button className="primary">{t("label6")}</button>
      </form>
    </Modal>
  );
}
function DrawCard({ d,loading=false }: { d: Draw;loading?:boolean }) {
  const {t}=useTranslation("screens.results");
  return (
    <article className={"draw-card"+(loading?" skeleton-mask":"")} aria-busy={loading} inert={loading}>
      <div className="spread">
        <ModeTag mode={d.mode} contest={d.contest} />
        <span className="muted">{t("label3")} {d.contest}</span>
      </div>
      <h2>{formatDate(d.date)}</h2>
      <Balls mode={d.mode} numbers={d.numbers} />
      {d.second.length > 0 && (
        <>
          <small>{t("label7")}</small>
          <Balls mode={d.mode} numbers={d.second} />
        </>
      )}
      {d.prizes.length > 0 && (
        <div className="prize-table">
          <div>
            <b>{t("label8")}</b>
            <b>{t("label9")}</b>
            <b>{t("label10")}</b>
          </div>
          {d.prizes.map((p, i) => (
            <div key={i}>
              <span>{formatPrizeDescription(p.description)}</span>
              <span>{p.winners.toLocaleString(displayLocale())}</span>
              <span>{money(p.amount)}</span>
            </div>
          ))}
        </div>
      )}
      <small className="muted">
        {t("label11")}{" "}
        {d.source === "manual"
          ? t("label12")
          : d.source === "caixa"
            ? t("label13")
            : "API Guidi"}{" "}
        · {new Date(d.updatedAt).toLocaleString(displayLocale())}
      </small>
    </article>
  );
}
export default function Results() {
  const {t}=useTranslation("screens.results");
  const [mode, setMode] = useState<Mode>("megasena"),
    [input, setInput] = useState(""),
    [contest, setContest] = useState<number>(),
    [manual, setManual] = useState(false);
  const contestConflict = !!input && !contestMatchesMode(mode,Number(input));
  const draws = useAppSelector((s) => s.vault.draws);
  const { latest, upcoming, query: latestQuery } = useLatestContest(mode);
  const scheduledDate = upcoming?.contest === contest ? upcoming?.date : knownContestDate(mode,contest??0);
  const future = !!contest && !!scheduledDate && scheduledDate > todayInBrazil();
  const specific = useGetDrawQuery(
    { mode, contest },
    { skip: !contest || future || contest === latest?.contest, refetchOnMountOrArgChange:true, pollingInterval:60000, refetchOnFocus:true },
  );
  const query =
    !contest || contest === latest?.contest ? latestQuery : specific;
  const current = future
    ? undefined
    : !contest || contest === latest?.contest
      ? latest
      : (specific.currentData ?? draws[key(mode, contest)]);
  const nextDate = upcoming?.contest === contest ? upcoming?.date : knownContestDate(mode, contest ?? 0);
  const selectContest = (selection: { contest: number }) => {
    setContest(selection.contest);
    setInput(String(selection.contest));
    document
      .getElementById("contest-detail")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t("label14")}</h1>
          <p>{t("label15")}</p>
        </div>
        <button className="secondary" onClick={() => setManual(true)}>
          <Database size={18} /> {t("label16")}
        </button>
      </div>
      <form
        className="searchbar panel"
        onSubmit={(e) => {
          e.preventDefault();
          if (contestConflict) return;
          setContest(input ? Number(input) : undefined);
        }}
      >
        <label>
          {t("label17")}
          <Select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as Mode);
              setContest(undefined);
              setInput("");
            }}
          >
            {displayModeKeys.map((k) => (
              <option key={k} value={k}>
                {modes[k].name}
              </option>
            ))}
          </Select>
        </label>
        <label>
          {t("label3")}
          <input
            type="number"
            min="1"
            placeholder={t("label18")}
            value={input}
            aria-invalid={contestConflict}
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        <ActionButton className="primary" type="submit" busy={query.isFetching&&!latestQuery.isFetching} disabled={contestConflict||latestQuery.isFetching}>
          <Search size={18} /> {t("label19")}
        </ActionButton>
        <ActionButton
          className="icon-btn"
          type="button"
          busy={latestQuery.isFetching}
          aria-label={t("label20")}
          disabled={latestQuery.isFetching || query.isFetching}
          onClick={() => {
            void latestQuery.refetch();
            if (contest && !future && contest !== latest?.contest)
              void specific.refetch();
          }}
        >
          <RefreshCw size={20} />
        </ActionButton>
      </form>
      {contestConflict && <p role="alert" className="error">{t("contestMismatch")}</p>}
      {upcoming && current?.contest!==upcoming.contest ? <article className={"draw-card scheduled-card"+(latestQuery.isFetching?" skeleton-mask":"")} aria-busy={latestQuery.isFetching} inert={latestQuery.isFetching} style={{marginBottom:16}}>
        <div className="spread"><strong>{t("label21")}</strong><span className="status pending">{t("label22")}</span></div>
        <div className="spread"><ModeTag mode={mode}/><span>{t("label3")} {upcoming.contest}</span></div>
        {latest?.nextContest === upcoming.contest && latest.nextPrize > 0 && <div><small>{t("label23")}</small><h2>{money(latest.nextPrize)}</h2></div>}
        <div className="draw-meta"><Calendar size={18}/><span>{formatDate(upcoming.date)}</span></div>
      </article>:latestQuery.isFetching?<ResultSkeleton mode={mode} scheduled/>:null}
      <section id="contest-detail" className="contest-detail">
        {!future && query.isFetching && !current && <ResultSkeleton mode={mode}/>}
        {!future && query.isError && (
          <div className="notice warning">
            {t("label25")}{" "}
            {current
              ? t("label26")
              : t("label27")}{" "}
            <a
              href="https://loterias.caixa.gov.br"
              target="_blank"
              rel="noreferrer"
            >
              {t("label13")} <ExternalLink size={13} />
            </a>
          </div>
        )}
        {future && contest !== upcoming?.contest && (
          <article className="draw-card scheduled-card">
            <div className="spread">
              <ModeTag mode={mode} />
              <span className="status pending">{t("label22")}</span>
            </div>
            <h2>{t("label3")} {contest}</h2>
            <div className="draw-meta">
              <Calendar size={18} />
              <span>{t("label28")} {formatDate(nextDate)}</span>
            </div>
            {upcoming?.contest === contest &&
              latest?.nextContest === contest &&
              latest.nextPrize > 0 && (
                <p>
                  {t("label29")}{" "}
                  <b>{money(latest.nextPrize)}</b>
                </p>
              )}
            <p className="muted">
              {t("label30")}
            </p>
          </article>
        )}
        {current && <><h3>{current.contest === latest?.contest ? t("label31") : t("label32")}</h3><DrawCard d={current} loading={query.isFetching}/></>}
      </section>
      <div className="panel contest-panel">
        <ContestBrowser
          key={mode}
          mode={mode}
          latest={latest}
          upcoming={upcoming}
          loading={latestQuery.isFetching}
          error={latestQuery.isError && !latest}
          selected={contest ?? latest?.contest}
          onSelect={selectContest}
        />
      </div>
      {manual && (
        <ManualDraw
          mode={mode}
          contest={contest}
          close={() => setManual(false)}
        />
      )}
    </>
  );
}
