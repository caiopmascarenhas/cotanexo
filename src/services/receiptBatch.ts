import { LocalizedError, messageFromError, type LocalizedMessage } from "../i18n/messages";
import { translate } from "../i18n/format";
import type { Mode, Game } from "../domain/lotteries";
import { fileFingerprint } from "./localVault";
import { parseReceipt, readReceipt } from "./receipt";
import { gameSignature } from "../domain/importIdentity";

export const MAX_RECEIPTS_PER_SELECTION = 20;
type ParsedReceipt = ReturnType<typeof parseReceipt>;
type ReceiptBase = {
  id: string;
  name: string;
  source: Game["source"];
  fingerprint?: string;
};
export type ReceiptMatch = { id: string; signature: string; fingerprint: string };
export type ReadyReceipt = ReceiptBase & {
  status: "ready";
  raw: string;
  parsed: ParsedReceipt;
  alreadyRegistered?: number;
  matches?: ReceiptMatch[];
};
export type RegisteredReceipt = Omit<ReadyReceipt, "status" | "alreadyRegistered"> & {
  status: "registered";
  alreadyRegistered: number;
};
export type FailedReceipt = ReceiptBase & {
  status: "error";
  message: LocalizedMessage;
};
export type ReceiptReview = ReadyReceipt | RegisteredReceipt | FailedReceipt;

export const receiptSource = (file: Pick<File, "type" | "name">): ReceiptBase["source"] =>
  file.type === "application/pdf" || /\.pdf$/i.test(file.name) ? "pdf" : "image";

export async function readReceiptBatch(
  files: readonly File[],
  preferred: Mode,
  onProgress: (message: string) => void,
  reader: typeof readReceipt = readReceipt,
  signal?: AbortSignal,
): Promise<ReceiptReview[]> {
  if (files.length > MAX_RECEIPTS_PER_SELECTION)
    throw new LocalizedError({key:"Selecione até {{count}} arquivos por vez.",values:{count:MAX_RECEIPTS_PER_SELECTION}});
  const results: ReceiptReview[] = [];
  for (const [index, file] of files.entries()) {
    if (signal?.aborted) break;
    const base: ReceiptBase = { id: crypto.randomUUID(), name: file.name, source: receiptSource(file) };
    const prefix = translate("Arquivo {{index}} de {{total}} · {{name}}:",{index:index+1,total:files.length,name:file.name}) + " ";
    try {
      onProgress(prefix + translate("Preparando…"));
      if (file.size <= 15 * 1024 * 1024) base.fingerprint = await fileFingerprint(file);
      const raw = await reader(file, message => { if (!signal?.aborted) onProgress(prefix + message); });
      if (signal?.aborted) break;
      const parsed = parseReceipt(raw, preferred);
      if (parsed.ambiguous)
        throw new LocalizedError({key:"O arquivo reúne concursos diferentes. Separe os comprovantes por concurso."});
      results.push({ ...base, status: "ready", raw, parsed });
    } catch (error) {
      if (signal?.aborted) break;
      results.push({ ...base, status: "error", message: messageFromError(error,{key:"Não foi possível ler este arquivo."}) });
    }
  }
  return results;
}

export type ReviewStatus = "saved" | "skipped";
export function nextReceipt(
  items: readonly ReceiptReview[],
  completed: Readonly<Record<string, ReviewStatus>>,
): ReadyReceipt | undefined {
  return items.find((item): item is ReadyReceipt => item.status === "ready" && !completed[item.id]);
}

// A receipt can have many games. Finding its hash on one saved game does
// not prove the other rows were saved. Match each recognized row against
// the saved games of the same receipt, preserving repeated combinations.
export function reconcileReceipt(
  item: ReceiptReview,
  games: readonly Pick<Game, "id" | "poolId" | "sourceFingerprint" | "mode" | "contest" | "numbers">[],
  allowReimport = false,
  targetPoolId?: string,
): ReceiptReview {
  if (allowReimport || item.status !== "ready" || !item.fingerprint ||
      !item.parsed.contest || !item.parsed.rows.length) return item;
  const matches: ReceiptMatch[] = [];
  const candidates = new Map<string, ReceiptMatch[]>();
  // Prefer the requested pool, then individual games. Never move games
  // from another pool just because their receipt was selected again.
  const rank = (game: {poolId?:string}) => targetPoolId && game.poolId === targetPoolId ? 0 : !game.poolId ? 1 : 2;
  for (const game of [...games].sort((a,b)=>rank(a)-rank(b))) {
    if (game.sourceFingerprint !== item.fingerprint) continue;
    const signature = gameSignature({ ...game, extra: "" });
    const available=candidates.get(signature)??[];
    available.push({id:game.id,signature,fingerprint:item.fingerprint});
    candidates.set(signature,available);
  }
  const rows = item.parsed.rows.filter(row => {
    const signature = gameSignature({
      mode: item.parsed.mode, contest: Number(item.parsed.contest),
      numbers: row.split(" ").map(Number), extra: "",
    });
    const match=candidates.get(signature)?.shift();
    if (!match) return true;
    matches.push(match);
    return false;
  });
  const alreadyRegistered = item.parsed.rows.length - rows.length;
  if (!alreadyRegistered) return item;
  // An incomplete scan still needs review, even if all readable rows exist.
  if (!rows.length && !item.parsed.purchaseIssue && (!item.parsed.expectedRows || item.parsed.expectedRows === alreadyRegistered))
    return { ...item, status: "registered", alreadyRegistered, matches };
  return { ...item, alreadyRegistered, matches, parsed: { ...item.parsed, rows } };
}

// Only unfinished reviews with actual new rows, or staged/saved reviews,
// reserve a hash. Failed, skipped, empty and previously registered scans
// can be selected again without closing the modal.
export function queuedReceiptFingerprints(
  items: readonly ReceiptReview[], completed: Readonly<Record<string, ReviewStatus>>,
): Set<string> {
  return new Set(items.flatMap(item => item.status === "ready" && item.fingerprint &&
    completed[item.id] !== "skipped" && (completed[item.id] === "saved" || item.parsed.rows.length > 0)
    ? [item.fingerprint] : []));
}

export function mergeReceiptReviews(old: readonly ReceiptReview[], incoming: readonly ReceiptReview[]) {
  const replaced = new Set(incoming.flatMap(item => item.fingerprint ? [item.fingerprint] : []));
  return [...old.filter(item => !item.fingerprint || !replaced.has(item.fingerprint)), ...incoming];
}
