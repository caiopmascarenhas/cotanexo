import {useAccount} from "./AccountWorkspace";
import {inviteAfterSave} from "../services/inviteAfterSave";
import { formatMessage, type LocalizedMessage } from "../i18n/messages";
import { formatReceiptPreview } from "../i18n/format";
import { displayLocale } from "../i18n/format";
import {useTranslation} from "react-i18next";
import "../screens/Games/Editor/Editor.i18n";
import { Select, DateField } from "./Pickers";
import { useState, type FormEvent } from "react";
import { Plus, Check, Trash2 } from "lucide-react";
import {
  gameSchema,
  contestMode,
  displayMode,
  modes,
  displayModeKeys,
  type Game,
  type Mode,
} from "../domain/lotteries";
import type { ReadyReceipt } from "../services/receiptBatch";
import { useAppDispatch } from "../app/hooks";
import { saveGame, poolSelectors,gameSelectors,importSnapshot } from "../features/vault";

import { LoadingHint } from "./Skeleton/Skeleton";
import ContestBrowser, { useLatestContest } from "./ContestBrowser";
import { toDateInput, knownContestDate, contestMatchesMode } from "../domain/contests";
import { useGetDrawQuery } from "../services/lotteryApi";
import { duplicateGames, gameSignature } from "../domain/importIdentity";
import { useAppSelector } from "../app/hooks";
import { key } from "../domain/lotteries";
import NumberPicker from "./NumberPicker/NumberPicker";
import { makeDraft, ticketNumbers, validDraft } from "./NumberPicker/numbers.helpers";
export default function GameEditor({
  existing,
  initialPoolId,
  receipt,
  onSaved,
  onSkip,
  disabled = false,
  batch = false,
  onModeChange,
}: {
  existing?: Game;
  initialPoolId?: string;
  receipt?: ReadyReceipt;
  onSaved: (games: Game[]) => void;
  onSkip?: () => void;
  disabled?: boolean;
  batch?: boolean;
  onModeChange?: (mode: Mode) => void;
}) {
  const {t}=useTranslation("screens.games.editor");
  const dispatch = useAppDispatch();
  const account=useAccount();
  const {t:common}=useTranslation();
  const [validatedGames,setValidatedGames]=useState<Game[]|null>(null);
  const [people,setPeople]=useState<{id:string;email:string;nickname:string}[]>([]);
  const pools = useAppSelector((s) => poolSelectors.selectAll(s.vault.pools));
  const existingGames=useAppSelector(s=>gameSelectors.selectAll(s.vault));
  const [duplicatesConfirmed,setDuplicatesConfirmed]=useState("");
  const [poolId, setPoolId] = useState(existing?.poolId ?? initialPoolId ?? "");
  const [mode, setMode] = useState<Mode>((existing ? displayMode(existing.mode,existing.contest) : receipt?.parsed.mode ? displayMode(receipt.parsed.mode,Number(receipt.parsed.contest)) : undefined) ?? "megasena"),
    [contest, setContest] = useState<string | undefined>(
      existing ? String(existing.contest) : receipt?.parsed.contest,
    ),
    [enteredDrawDate, setEnteredDrawDate] = useState<string | undefined>(
      undefined,
    ),
    [showContests, setShowContests] = useState(false),
    [drafts, setDrafts] = useState<number[][]>(() =>
      receipt?.parsed.rows.length
        ? receipt.parsed.rows.map(row => makeDraft(receipt.parsed.mode, row.split(" ").map(Number)))
        : [makeDraft(existing?.mode ?? receipt?.parsed.mode ?? "megasena", existing?.numbers)]
    ),
    [pickerVersion, setPickerVersion] = useState(0),
    [cost, setCost] = useState(existing ? String(existing.cost) : receipt?.parsed.unitCost ?? ""),
    [date, setDate] = useState(
      existing?.date ?? receipt?.parsed.purchaseDate ?? new Date().toLocaleDateString("sv-SE"),
    ),
    [note, setNote] = useState(existing?.note ?? ""),
    [extra, setExtra] = useState(existing?.extra ?? ""),
    [error, setError] = useState<LocalizedMessage | null>(null),
    [review, setReview] = useState(!!receipt);
  const source = existing?.source ?? receipt?.source ?? "manual";
  const recognizedCount = receipt?.parsed.rows.length ?? 0;
  const { latest, upcoming, query: latestQuery } = useLatestContest(mode);
  const contestValue = contest ?? (upcoming ? String(upcoming.contest) : "");
  const contestNumber = Number(contestValue);
  const contestConflict = contestNumber > 0 && !contestMatchesMode(mode,contestNumber);
  const cachedDraw = useAppSelector(
    (s) => s.vault.draws[key(mode, contestNumber)],
  );
  const [lookupContest, setLookupContest] = useState<number | undefined>(
    existing?.contest ?? (receipt?.parsed.contest ? Number(receipt.parsed.contest) : undefined),
  );
  const specific = useGetDrawQuery(
    { mode, contest: lookupContest },
    {
      skip:
        contestConflict || !lookupContest ||
        lookupContest !== contestNumber ||
        lookupContest === upcoming?.contest ||
        (mode !== "megadavirada" && (!latest || lookupContest > latest.contest)) ||
        !!cachedDraw,
    },
  );
  const derivedDate = contestConflict ? "" :
    contestNumber === upcoming?.contest
      ? upcoming.date
      : toDateInput(
          specific.currentData?.date ??
            cachedDraw?.date ??
            (contestNumber === latest?.contest ? latest?.date : undefined) ??
            knownContestDate(mode, contestNumber),
        );
  const drawDate =
    enteredDrawDate ??
    (existing?.contest === contestNumber && contestMode(existing.mode,existing.contest) === contestMode(mode,contestNumber)
      ? derivedDate || toDateInput(existing.drawDate)
      : derivedDate);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    setError(null);
    if (!drafts.length || !contestValue || !cost || !date) {
      setError({key:"required",ns:"screens.games.editor"});
      return;
    }
    if (!contestMatchesMode(mode,contestNumber)) {
      setError({key:"contestMismatch",ns:"screens.games.editor"});return;
    }
    if (drafts.some(d => !validDraft(mode, d))) {
      setError({key:"complete",ns:"screens.games.editor"}); return;
    }
    const parsed = drafts.map((draft) =>
      gameSchema.safeParse({
        id: existing?.id ?? crypto.randomUUID(),
        mode,
        contest: contestNumber,
        drawDate: drawDate || undefined,
        poolId: poolId || undefined,
        poolAllocation:existing?.poolId===poolId?existing?.poolAllocation:undefined,
        numbers: ticketNumbers(mode, draft),
        cost: Number(cost),
        date,
        note,
        extra,
        source,
        sourceFingerprint: existing?.sourceFingerprint ?? receipt?.fingerprint,
        sourceName: existing?.sourceName ?? receipt?.name,
        claimedAt: existing&&gameSignature(existing)===gameSignature({mode,contest:contestNumber,numbers:ticketNumbers(mode,draft),extra})?existing.claimedAt:undefined,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        manual:
          existing?.manual &&
          contestMode(existing.mode,existing.contest) === contestMode(mode,contestNumber) &&
          existing.contest === contestNumber &&
          existing.numbers.join(" ") ===
            ticketNumbers(mode, draft).join(" ")
            ? existing.manual
            : undefined,
      }),
    );
    const invalid = parsed.findIndex((p) => !p.success);
    if (invalid >= 0) {
      setError(
        {key:"invalid",ns:"screens.games.editor",values:{number:invalid+1}},
      );
      return;
    }
    if (existing && drafts.length !== 1) {
      setError({key:"single",ns:"screens.games.editor"});
      return;
    }
    const games=parsed.flatMap(p=>p.success?[p.data]:[]);
    const signature=games.map(gameSignature).join("|");
    if(duplicatesConfirmed!==signature && duplicateGames(games,existingGames.filter(g=>g.id!==existing?.id)).length){
      setError({key:"duplicateCheck",ns:"screens.games.editor"});setDuplicatesConfirmed(signature);return;
    }
    if(!poolId&&!initialPoolId&&!existing){setValidatedGames(games);return;}
    dispatch(importSnapshot({version:1,games,pools:[],draws:[]}));
    onSaved(games);
  };
  if(validatedGames)return <form className="form" onSubmit={e=>{e.preventDefault();dispatch(importSnapshot({version:1,games:validatedGames,pools:[],draws:[]}));void inviteAfterSave(account?.flush,validatedGames.map(g=>({kind:"game",id:g.id})),people);onSaved(validatedGames);}}>
    <section className="form"><h3>{common("Adicionar participante")} <small>({common("Opcional")})</small></h3>{people.map(p=><div className="participant-editor" key={p.id}><label>{common("Apelido")}<input maxLength={100} value={p.nickname} onChange={e=>setPeople(old=>old.map(x=>x.id===p.id?{...x,nickname:e.target.value}:x))}/></label><label>{common("E-mail do amigo")}<input type="email" maxLength={320} value={p.email} onChange={e=>setPeople(old=>old.map(x=>x.id===p.id?{...x,email:e.target.value}:x))}/></label><button type="button" className="secondary" onClick={()=>setPeople(old=>old.filter(x=>x.id!==p.id))}><Trash2 size={16}/>{common("Remover")}</button></div>)}<button type="button" className="secondary" disabled={people.length>=20} onClick={()=>setPeople(old=>[...old,{id:crypto.randomUUID(),email:"",nickname:""}])}><Plus size={18}/>{common("Adicionar participante")}</button></section>
    <button type="submit" className="primary wide">{t("save")}</button>
    <button type="button" className="secondary wide" onClick={()=>setValidatedGames(null)}>{common("Voltar")}</button>
  </form>;
  return (
      <form onSubmit={submit} className="form" inert={disabled}>
        {receipt && (
          <>
            <div className={"notice " + (recognizedCount ? "" : "warning")}>
              <Check size={20} />
              {recognizedCount
                ? t("recognized",{count:recognizedCount}) + (receipt.parsed.expectedRows && receipt.parsed.expectedRows !== recognizedCount ? t("missing",{count:receipt.parsed.expectedRows}) : "") + t("verify")
                : t("notRecognized")}
            </div>
            <details>
              <summary>{t("raw")}</summary>
              <pre className="ocr-text">{formatReceiptPreview(receipt.raw)}</pre>
            </details>
          </>
        )}
        <label>
          {t("mode")}
          <Select
            value={mode}
            onChange={(e) => {
              const nextMode = e.target.value as Mode;
              if (!((mode === "megasena" || mode === "megadavirada") &&
                (nextMode === "megasena" || nextMode === "megadavirada"))) {
                setDrafts([makeDraft(nextMode)]);
                setPickerVersion(v => v + 1);
              }
              setMode(nextMode);
              setError(null);
              onModeChange?.(nextMode);
              setReview(false);
              setContest(undefined);
              setLookupContest(undefined);
              setEnteredDrawDate(undefined);
            }}
          >
            {displayModeKeys.map((k) => (
              <option key={k} value={k}>
                {modes[k].name}
              </option>
            ))}
          </Select>
        </label>
        <div className="form-grid">
          <label>
            {t("contest")}
            <input
              required
              inputMode="numeric"
              type="number"
              min="1"
              value={contestValue}
              onChange={(e) => {
                setContest(e.target.value);
                setError(null);
                setEnteredDrawDate(undefined);
              }}
              onBlur={() => {
                const n = Number(contestValue);
                setLookupContest(contestMatchesMode(mode,n) ? n : undefined);
              }}
              aria-invalid={contestConflict}
              placeholder={t("example")}
            />
          </label>
          <label>
            {t("purchase")}
            <DateField
              required
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        </div>
        {contestConflict && <p className="error" role="alert">{t("contestMismatch")}</p>}
        <div className="form-grid contest-date-fields">
          <label>
            {t("draw")}
            <DateField
              type="date"
              value={drawDate}
              onChange={(e) => setEnteredDrawDate(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="secondary"
            onClick={() => setShowContests((v) => !v)}
          >
            {showContests ? t("hide") : t("select")}
          </button>
        </div>
        {latestQuery.isFetching && !latest && (
          <LoadingHint label={t("calendar")} />
        )}
        {specific.isFetching && !drawDate && <LoadingHint label={t("loading")} />}
        {specific.isError && !drawDate && <small>{t("unavailable")}</small>}
        {showContests && (
          <ContestBrowser
            key={mode}
            mode={mode}
            latest={latest}
            upcoming={upcoming}
            loading={latestQuery.isFetching && !latest}
            error={latestQuery.isError && !latest}
            selected={contestNumber}
            compact
            onSelect={(selection) => {
              if (!contestMatchesMode(mode,selection.contest)) return;
              setContest(String(selection.contest));
              setError(null);
              setEnteredDrawDate(selection.date || undefined);
              setLookupContest(selection.contest);
              setShowContests(false);
            }}
          />
        )}
        <NumberPicker key={pickerVersion} mode={mode} drafts={drafts}
          onChange={setDrafts} single={!!existing} recognized={review && recognizedCount > 0} />
        <div className="form-grid">
          <label>
            {t("cost")}
            <input
              required
              type="number"
              min="0"
              step=".01"
              inputMode="decimal"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              placeholder={new Intl.NumberFormat(displayLocale(),{minimumFractionDigits:2}).format(0)}
            />
          </label>
          <label>
            {t("extra")}
            <input
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              maxLength={100}
              placeholder={t("extraHint")}
            />
          </label>
        </div>
        {pools.length > 0 && (
          <label>
            {t("pool")}
            <Select value={poolId} onChange={(e) => setPoolId(e.target.value)}>
              <option value="">{t("individual")}</option>
              {pools.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <small>
              {t("poolHint")}
            </small>
          </label>
        )}
        <label>
          {t("note")}
          <textarea
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("noteHint")}
          />
        </label>

        {error && (
          <p role="alert" className="error">
            {formatMessage(error)}
          </p>
        )}
        <button className="primary wide" disabled={disabled || contestConflict} type="submit">
          <Plus size={19} />
          {duplicatesConfirmed?t("saveDuplicate"):existing ? t("saveEdit") : batch ? t("saveFile") : t("save")}
        </button>
        {onSkip && <button type="button" className="secondary wide" onClick={onSkip} disabled={disabled}>{t("skip")}</button>}
      </form>
  );
}
