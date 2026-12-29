import { LocalizedError, messageFromError, type LocalizedMessage } from "../i18n/messages";
import i18n from "../i18n";
import "./ExcelImport/ExcelImport.i18n";
const t=(key:string,options?:Record<string,unknown>)=>i18n.t(key,{...options,ns:"services.excelImport"});
import { gameSchema, displayMode, modes, modeKeys, type Game, type Mode } from "../domain/lotteries";

type Sheet = { SheetNames: string[]; Sheets: Record<string, unknown> };
type Excel = {
  read: (data: ArrayBuffer, options: object) => Sheet;
  utils: {
    sheet_to_json: (sheet: unknown, options: object) => unknown[][];
    aoa_to_sheet: (rows: unknown[][]) => unknown;
    book_new: () => Sheet;
    book_append_sheet: (book: Sheet, sheet: unknown, name: string) => void;
  };
  writeFile: (book: Sheet, name: string) => void;
};
const url = "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";
const load = async (): Promise<Excel> => await import(/* @vite-ignore */ url) as Excel;
const normalize = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const headers = () => [t("mode"), t("contest"), t("numbers"), t("amount"), t("date"), t("note")];
export async function downloadTemplate() {
  const x = await load();
  const book = x.utils.book_new();
  x.utils.book_append_sheet(book, x.utils.aoa_to_sheet([headers(), ["Mega-Sena", 2955, "01 02 03 04 05 06", 6, "2026-12-24", t("example")]]), t("games"));
  x.writeFile(book, t("filename"));
}
export type ExcelDraft = { mode?: Mode; contest?: number; numbers: string; cost?: number; date: string; drawDate: string; note: string };
export type ExcelRow = { id: string; label: string; draft?: ExcelDraft; fingerprint?: string; sourceName?:string; suggestedMode?: Mode; suggestedContest?: number; error?: LocalizedMessage; rowNumber?: number };
export type ExcelBatch = { rows: ExcelRow[]; participants: string[]; name: string };
import { fileFingerprint } from "./localVault";
import { toDateInput, contestMatchesMode, knownContestDate } from "../domain/contests";
import { viradaEditions } from "../domain/megaVirada";
import {isCandidateName,uniqueParticipantNames} from "../domain/participantDetection";

const keys = {
  mode: ["modalidade","tipo","mode","lottery"],
  contest: ["concurso","draw","sorteo"],
  numbers: ["dezenas","numeros","numbers","numerosjogados","dezenasjogadas","combinacao","aposta","jogo","bet"],
  cost: ["valor","valorporjogo","amount","importe","cost","preco"],
  date: ["datadacompra","data","purchasedate","fechadecompra","datacompra"],
  drawDate: ["datadosorteio","drawdate","fechadelsorteo","sorteiodata"],
  note: ["observacao","note","observacion"],
  participant: ["participante","nome","nomedoparticipante","participant","name","nombre","apostador","member","cotista","integrante","nombrecompleto","nomecompleto","nomedocotista"],
};
const numColumn = (s: string) => /^(?:d|dezena|numero|num|n|bola|ball|number)\d+$/.test(s) || /^\d{1,2}a?dezena$/.test(s);
const indexColumn = (s: string) => /^(?:jogo|aposta|game|bet|id|ordem|linha|index|n|no|numerodojogo)$/.test(s);
const generic = (s: string) => /^(?:planilha|sheet|hoja|aba|jogos?|games?|apostas?|bets?|numeros|dezenas|resumo|summary|consolidado|todos|total|boloes?|bolao|pools?|participantes?|members?|participants?|resultados?|results?|mega|megasena|megadavirada|dados|geral|controle|lista|loteria|loterias)(?:\d+)?$/.test(normalize(s));
const participantName = (s: string) => isCandidateName(s) && !generic(s) && !parseMode(s);
const parseMode = (v: unknown): Mode | undefined => {
  const n = normalize(v);
  if (n.includes("megadavirada") || n.includes("megasenadavirada")) return "megadavirada";
  return modeKeys.find(k => n === normalize(k) || n === normalize(modes[k].name)) ??
    modeKeys.find(k => n.includes(normalize(modes[k].name)) && normalize(modes[k].name).length > 5);
};
const text = (v: unknown) => String(v ?? "").trim();
export const parseAmount = (v: unknown): number | undefined => {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : undefined;
  const s = text(v).replace(/^(R\$|BRL)\s*/i,"").replace(/\s/g,"");
  if (!s || !/^\d+(?:[.,]\d+)*$/.test(s)) return undefined;
  const n = Number(s.includes(",") ? s.replace(/\./g,"").replace(",",".") : s);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
export const parseNumbers = (v: unknown): number[] => {
  const s = text(v);
  return /^\d+(?:[\s,;|–-]+\d+)*$/.test(s) ? s.split(/[\s,;|–-]+/).map(Number) : [];
};
const validSequence = (v: unknown) => { const n = parseNumbers(v); return n.length >= 2 && n.length <= 50 && n.every(x => x <= 99999); };
const hasHeader = (row: unknown[]) => row.some(v => Object.values(keys).some(k => k.includes(normalize(v))) || numColumn(normalize(v)));
export function parseExcelSheet(file: string, name: string, rows: unknown[][]): Pick<ExcelBatch,"rows"|"participants"> {
  const result: ExcelRow[] = [], participants = new Set<string>();
  const header = rows.findIndex((row,i) => i < 12 && hasHeader(row));
  const columns = header < 0 ? [] : rows[header].map(normalize);
  const get = (row: unknown[], k: keyof typeof keys) => row[columns.findIndex(c => keys[k].includes(c))];
  const numberCols = columns.flatMap((c,i) => numColumn(c) ? [i] : []);
  const indexed = columns.findIndex(indexColumn);
  const modeHint = parseMode(file) ?? parseMode(name);
  const year = file.match(/20\d{2}/)?.[0];
  const edition = modeHint === "megadavirada" ? viradaEditions.find(e => String(e.year) === year) : undefined;
  const metadataColumn = (i: number) => Object.entries(keys).some(([k,aliases]) => k !== "numbers" && aliases.includes(columns[i])) || i === indexed;
  const body = rows.slice(header + 1);
  const candidates = body.filter(r => r.some(v=>text(v)));
  const indexLike = header < 0 && !!modeHint && candidates.length > 1 && candidates.every((r,i) =>
    r.filter(v=>text(v)).length === modes[modeHint].min + 1 && Number(r[0]) === i+1 && r.slice(1).filter(v=>text(v)).every(v=>/^\d{1,2}$/.test(text(v))));
  for (const [i,row] of body.entries()) {
    if (row.every(v => !text(v))) continue;
    const who = text(get(row,"participant"));
    if (participantName(who)) participants.add(who);
    let numbers = text(get(row,"numbers"));
    if (!validSequence(numbers)) {
      if (numberCols.length) numbers = numberCols.map(c=>text(row[c])).filter(Boolean).join(" ");
      else {
        const candidate = row.filter((v,j)=> !metadataColumn(j) && !(indexLike && j===0) && text(v) && !/^(?:jogo|aposta|game|bet)\s*\d+$/i.test(text(v)));
        const sequence = candidate.find(validSequence);
        numbers = sequence ? text(sequence) : candidate.length >= 5 && candidate.every(v=>/^\d{1,2}$/.test(text(v))) ? candidate.map(text).join(" ") : "";
      }
    }
    const explicitGame = columns.some(c => keys.numbers.includes(c)) || numberCols.length > 0;
    // Participant and summary tabs are not games; explicit game rows remain editable even when malformed.
    if (!numbers && !explicitGame && !text(get(row,"contest")) && row.filter(v=>/^\d{1,2}$/.test(text(v))).length<3) continue;
    const declaredMode = parseMode(get(row,"mode"));
    const contest = Number(get(row,"contest")) || undefined;
    // Official spreadsheet exports use the general Mega-Sena name for special draws.
    const mode = declaredMode === "megasena" && contest ? displayMode(declaredMode,contest) : declaredMode;
    result.push({ id: crypto.randomUUID(), label: file+" / "+name, rowNumber: header+i+2, suggestedMode:modeHint,suggestedContest:edition?.contest,
      draft: {mode,contest,numbers,cost:parseAmount(get(row,"cost")),date:toDateInput(text(get(row,"date"))),drawDate:toDateInput(text(get(row,"drawDate"))),note:text(get(row,"note"))} });
  }
  if (result.length && participantName(name)) participants.add(name.trim());
  if (!result.length && header < 0 && /^(participantes|members|participants|nombres|nomes|cotistas|integrantes)$/.test(normalize(name))) {
    for (const row of rows) { const n = text(row[0]); if (participantName(n)) participants.add(n); }
  }
  if (!result.length && header >= 0 && columns.some(c=>keys.participant.includes(c))) {
    for (const row of body) { const n = text(get(row,"participant")); if (participantName(n)) participants.add(n); }
  }
  return {rows:result,participants:uniqueParticipantNames([...participants])};
}
export function completeExcelRow(row: ExcelRow, defaults: Partial<ExcelDraft>): Game | undefined {
  if (!row.draft) return;
  const d = row.draft;
  const mode = d.mode ?? defaults.mode, contest = d.contest ?? defaults.contest;
  if (!mode || !contest || !contestMatchesMode(mode,contest)) return;
  const matching = (!d.mode || d.mode === defaults.mode || ([d.mode,defaults.mode].every(m=>m==="megasena"||m==="megadavirada"))) && (!d.contest || d.contest === defaults.contest);
  const drawDate = d.drawDate || (matching ? defaults.drawDate : "") || knownContestDate(mode,contest) || "";
  const date = d.date || defaults.date || drawDate;
  if (!toDateInput(date)) return;
  const parsed = gameSchema.safeParse({ id:row.id, mode,contest,numbers:parseNumbers(d.numbers),cost:d.cost ?? defaults.cost,date,drawDate:drawDate||undefined,note:d.note,extra:"",source:"manual",sourceFingerprint:row.fingerprint,sourceName:row.sourceName,createdAt:new Date().toISOString() });
  return parsed.success ? parsed.data : undefined;
}
export async function readExcel(files: File[]): Promise<ExcelBatch> {
  const x = await load(), rows: ExcelRow[] = [], participants = new Set<string>();
  for (const file of files) {
    try {
      if (file.size > 10 * 1024 * 1024) throw new LocalizedError({key:"size",ns:"services.excelImport"});
      const fingerprint=await fileFingerprint(file);
      const book = x.read(await file.arrayBuffer(), { type: "array" });
      for (const name of book.SheetNames) {
        const data = x.utils.sheet_to_json(book.Sheets[name], {header:1,defval:"",raw:false});
        const parsed = parseExcelSheet(file.name,name,data);
        if (rows.length+parsed.rows.length > 2000) throw new LocalizedError({key:"limit",ns:"services.excelImport"});
        rows.push(...parsed.rows.map(row=>({...row,fingerprint,sourceName:file.name})));
        parsed.participants.forEach(n=>participants.add(n));
      }
    } catch (e) { rows.push({id:crypto.randomUUID(),label:file.name,error:messageFromError(e,{key:"error",ns:"services.excelImport"})}); }
  }
  return {rows,participants:uniqueParticipantNames([...participants]),name:files[0]?.name.replace(/\.[^.]+$/,"").replace(/_/g," ").slice(0,120)??""};
}
