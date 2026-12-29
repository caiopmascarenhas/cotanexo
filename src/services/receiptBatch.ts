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
export type ReadyReceipt = ReceiptBase & {
  status: "ready";
  raw: string;
  parsed: ParsedReceipt;
  alreadyRegistered?: number;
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
  games: readonly Pick<Game, "sourceFingerprint" | "mode" | "contest" | "numbers">[],
  allowReimport = false,
): ReceiptReview {
  if (allowReimport || item.status !== "ready" || !item.fingerprint ||
      !item.parsed.contest || !item.parsed.rows.length) return item;
  const counts = new Map<string, number>();
  for (const game of games) {
    if (game.sourceFingerprint !== item.fingerprint) continue;
    const signature = gameSignature({ ...game, extra: "" });
    counts.set(signature, (counts.get(signature) ?? 0) + 1);
  }
  const rows = item.parsed.rows.filter(row => {
    const signature = gameSignature({
      mode: item.parsed.mode, contest: Number(item.parsed.contest),
      numbers: row.split(" ").map(Number), extra: "",
    });
    const count = counts.get(signature) ?? 0;
    if (!count) return true;
    counts.set(signature, count - 1);
    return false;
  });
  const alreadyRegistered = item.parsed.rows.length - rows.length;
  if (!alreadyRegistered) return item;
  // An incomplete scan still needs review, even if all readable rows exist.
  if (!rows.length && (!item.parsed.expectedRows || item.parsed.expectedRows === alreadyRegistered))
    return { ...item, status: "registered", alreadyRegistered };
  return { ...item, alreadyRegistered, parsed: { ...item.parsed, rows } };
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
