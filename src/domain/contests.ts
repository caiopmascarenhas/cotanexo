import { viradaEdition, nextVirada, viradaResultCandidates, isViradaContest } from "./megaVirada";
import { displayLocale, translate } from "../i18n/format";
import type { Draw, Mode } from "./lotteries";

export type ContestSelection = {
  contest: number;
  date: string;
  status: "completed" | "scheduled";
};

export function toDateInput(value?: string): string {
  if (!value) return "";
  const formatted = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : /^\d{2}\/\d{2}\/\d{4}$/.test(value)
      ? value.split("/").reverse().join("-")
      : "";
  if (!formatted) return "";
  const date = new Date(formatted + "T00:00:00Z");
  return !Number.isNaN(date.valueOf()) &&
    date.toISOString().slice(0, 10) === formatted
    ? formatted
    : "";
}

export function formatDate(value?: string): string {
  const date = toDateInput(value);
  return date ? new Intl.DateTimeFormat(displayLocale(), {day:"2-digit", month:"2-digit", year:"numeric", timeZone:"UTC"}).format(new Date(date+"T00:00:00Z")) : translate("Data não divulgada");
}

export function scheduledContest(draw?: Draw): ContestSelection | undefined {
  if (
    !draw ||
    draw.source === "manual" ||
    !draw.nextContest ||
    draw.nextContest <= draw.contest
  )
    return undefined;
  return {
    contest: draw.nextContest,
    date: toDateInput(draw.nextDate),
    status: "scheduled",
  };
}

export function historicalNumbers(
  latest: number,
  page: number,
  size = 5,
  previous?: number,
): number[] {
  if (!Number.isInteger(latest) || latest < 1 || page < 1 || size < 1)
    return [];
  // Prefer the actual predecessor published by the API (some series skip numbers).
  const prior =
    previous && previous > 0 && previous < latest ? previous : latest - 1;
  const start = (page - 1) * size;
  return Array.from({ length: size }, (_, i) => {
    const offset = start + i;
    return offset === 0 ? latest : prior - offset + 1;
  }).filter((n) => n > 0);
}

// UI validation is separate from canonical storage/CAIXA's shared Mega-Sena API.
export function contestMatchesMode(mode: Mode, contest: number): boolean {
  if (!Number.isInteger(contest) || contest < 1) return false;
  if (mode === "megasena") return !isViradaContest(contest);
  if (mode === "megadavirada") return isViradaContest(contest);
  return true;
}

export function upcomingForMode(mode: Mode, draw?: Draw): ContestSelection | undefined {
  if(mode==="megadavirada"){const next=nextVirada(draw?.contest);return next?{contest:next.contest,date:next.date,status:"scheduled"}:undefined;}
  const scheduled = scheduledContest(draw);
  return scheduled && contestMatchesMode(mode, scheduled.contest) ? scheduled : undefined;
}
export function contestHistory(mode: Mode, latest: Draw | undefined, page: number, size = 5): number[] {
  if(mode==="megadavirada")return viradaResultCandidates().slice((page-1)*size,page*size).map(e=>e.contest);
  if (mode !== "megasena") return latest ? historicalNumbers(latest.contest, page, size, latest.previousContest) : [];
  if (!latest || page < 1 || size < 1) return [];
  // Filter before paging, so special draws never leave gaps or duplicate regular draws.
  const all = historicalNumbers(latest.contest, 1, latest.contest, latest.previousContest)
    .filter(n => contestMatchesMode(mode, n));
  return all.slice((page - 1) * size, page * size);
}
export const knownContestDate = (mode: Mode, contest: number): string | undefined =>
  mode === "megasena" || mode === "megadavirada" ? viradaEdition(contest)?.date : undefined;
