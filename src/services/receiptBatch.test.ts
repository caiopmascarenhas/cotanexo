import { describe, expect, it, vi } from "vitest";
import { MAX_RECEIPTS_PER_SELECTION, nextReceipt, readReceiptBatch, reconcileReceipt, queuedReceiptFingerprints, mergeReceiptReviews, type ReadyReceipt } from "./receiptBatch";

const pdf = new File(["pdf"], "primeiro.PDF", { type: "application/pdf" });
const image = new File(["image"], "segundo.png", { type: "image/png" });
const corrupt = new File(["broken"], "erro.pdf", { type: "application/pdf" });

describe("importação em lote", () => {
  it("processa PDF e imagem individualmente, sem misturar concursos e modalidades", async () => {
    const read = vi.fn()
      .mockResolvedValueOnce("MEGA DA VIRADA\nConcurso 3100\n01 02 03 04 05 06\n07 08 09 10 11 12")
      .mockResolvedValueOnce("LOTOFÁCIL\nConcurso 4000\n01 02 03 04 05 06 07 08 09 10 11 12 13 14 15");
    const results = await readReceiptBatch([pdf, image], "megasena", vi.fn(), read);
    expect(read.mock.calls.map(args => args[0])).toEqual([pdf, image]);
    expect(results).toMatchObject([
      { name: "primeiro.PDF", source: "pdf", status: "ready", parsed: { mode: "megasena", contest: "3100", rows: ["1 2 3 4 5 6","7 8 9 10 11 12"] } },
      { name: "segundo.png", source: "image", status: "ready", parsed: { mode: "lotofacil", contest: "4000" } },
    ]);
    expect(results[0].id).not.toBe(results[1].id);
    expect(nextReceipt(results, {})?.id).toBe(results[0].id);
    expect(nextReceipt(results, { [results[0].id]: "saved" })?.id).toBe(results[1].id);
    expect(nextReceipt(results, { [results[0].id]: "saved", [results[1].id]: "skipped" })).toBeUndefined();
  });
  it("mantém o restante do lote quando um arquivo falha", async () => {
    const read = vi.fn().mockRejectedValueOnce(new Error("PDF inválido"))
      .mockResolvedValueOnce("MEGA-SENA\nConcurso 3099\n01 02 03 04 05 06");
    const results = await readReceiptBatch([corrupt, pdf], "megasena", vi.fn(), read);
    expect(results[0]).toMatchObject({ status: "error", message: {key:"Não foi possível ler este arquivo."} });
    expect(nextReceipt(results, {})?.name).toBe(pdf.name);
  });
  it("não junta concursos diferentes dentro de um só comprovante", async () => {
    const read = vi.fn().mockResolvedValue("MEGA-SENA\nConcurso 100\n01 02 03 04 05 06\nConcurso 101\n07 08 09 10 11 12");
    const results = await readReceiptBatch([pdf], "megasena", vi.fn(), read);
    expect(results[0].status).toBe("error");
  });
  it("rejeita lote acima do limite sem começar a leitura", async () => {
    const read = vi.fn();
    await expect(readReceiptBatch(Array(MAX_RECEIPTS_PER_SELECTION + 1).fill(pdf), "megasena", vi.fn(), read)).rejects.toThrow("20");
    expect(read).not.toHaveBeenCalled();
  });
  it("interrompe a fila quando o modal é fechado", async () => {
    const controller = new AbortController();
    const read = vi.fn(async () => { controller.abort(); return ""; });
    const results = await readReceiptBatch([pdf, image], "megasena", vi.fn(), read, controller.signal);
    expect(read).toHaveBeenCalledTimes(1);
    expect(results).toEqual([]);
  });
});

describe("reimportação de comprovantes", () => {
  const rows = Array.from({length:34},(_,i)=>[1,2,3,4,5,i+6].join(" "));
  const fp = "a".repeat(64);
  const receipt: ReadyReceipt = {
    id:"ocr", status:"ready", name:"long.pdf", source:"pdf", fingerprint:fp, raw:"",
    parsed:{mode:"megasena",contest:"1234",rows,expectedRows:34,unitCost:"6"},
  };
  const games = rows.map((row,i)=>({id:String(i),
    mode:"megasena" as const, contest:1234, numbers:row.split(" ").map(Number), sourceFingerprint:fp,
  }));
  it("informa que os 34 jogos já estão registrados, sem colocá-los novamente na fila", () => {
    const result=reconcileReceipt(receipt,games);
    expect(result).toMatchObject({status:"registered",alreadyRegistered:34});
    expect(nextReceipt([result],{})).toBeUndefined();
  });
  it("recupera os 29 jogos restantes de uma importação parcial sem duplicar os cinco salvos", () => {
    const result=reconcileReceipt(receipt,games.slice(0,5));
    expect(result).toMatchObject({status:"ready",alreadyRegistered:5,parsed:{rows:rows.slice(5),expectedRows:34,unitCost:"6"}});
    expect(nextReceipt([result],{})?.id).toBe(receipt.id);
  });
  it("recupera o último cartão de um print reimportado sem duplicar os dois jogos anteriores", () => {
    const screenshot={...receipt,source:"image" as const,name:"capture.png",parsed:{mode:"megasena" as const,contest:"3100",rows:rows.slice(0,3),unitCost:"6",purchaseSegment:true,croppedCard:true}};
    const saved=games.slice(0,2).map(g=>({...g,contest:3100}));
    const result=reconcileReceipt(screenshot,saved);
    expect(result).toMatchObject({status:"ready",alreadyRegistered:2,parsed:{rows:[rows[2]],unitCost:"6"}});
    expect(reconcileReceipt(screenshot,[...saved,{...games[2],contest:3100}])).toMatchObject({status:"registered",alreadyRegistered:3});
  });
  it("não confunde outro comprovante ou concurso com este", () => {
    expect(reconcileReceipt(receipt,games.map(g=>({...g,sourceFingerprint:"b".repeat(64)})))).toEqual(receipt);
    expect(reconcileReceipt(receipt,games.map(g=>({...g,contest:1235})))).toEqual(receipt);
  });
  it("mantém combinações repetidas legítimas pelo número de ocorrências", () => {
    const repeated={...receipt,parsed:{...receipt.parsed,rows:[rows[0],rows[0]],expectedRows:2}};
    expect(reconcileReceipt(repeated,[games[0]])).toMatchObject({status:"ready",alreadyRegistered:1,parsed:{rows:[rows[0]]}});
  });
  it("não declara uma leitura incompleta como completamente registrada", () => {
    const partial={...receipt,parsed:{...receipt.parsed,rows:rows.slice(0,5)}};
    expect(reconcileReceipt(partial,games.slice(0,5))).toMatchObject({status:"ready",alreadyRegistered:5,parsed:{rows:[],expectedRows:34}});
  });
  it("permite nova leitura após falha, leitura vazia ou comprovante ignorado", () => {
    const failed={id:"previous",status:"error" as const,name:receipt.name,source:"pdf" as const,fingerprint:fp,message:{key:"error"}};
    const empty={...receipt,id:"empty",parsed:{...receipt.parsed,rows:[]}};
    expect(queuedReceiptFingerprints([failed,empty,receipt],{ocr:"skipped"}).size).toBe(0);
    expect(queuedReceiptFingerprints([receipt],{}).has(fp)).toBe(true);
    expect(queuedReceiptFingerprints([receipt],{ocr:"saved"}).has(fp)).toBe(true);
    expect(mergeReceiptReviews([failed,empty],[receipt])).toEqual([receipt]);
  });
  it("só permite cadastrar de novo os 34 jogos por escolha explícita", () => {
    expect(reconcileReceipt(receipt,games,true)).toEqual(receipt);
  });
});
