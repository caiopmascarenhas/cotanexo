import {describe,it,expect} from "vitest";
import {parseReceipt} from "./receipt";
import {displayMode} from "../domain/lotteries";
import {readReceiptBatch} from "./receiptBatch";

const header=[
  "Detalhamento da compra",
  "Concurso   Situação da Aposta   Valor da Aposta",
  "Número da Compra: 123456789",
  "ID: 12345678901234567890",
  "Situação da Compra: Finalizada - Todas as apostas efetivadas",
  "Data da Compra: 29/12/2026",
  "Hora da Compra: 12:30:00",
  "Mega-Sena",
].join("\n");
const totals=(amount:string)=>"\nTotal da Compra: R$ "+amount+"\nTotal de Apostas Efetivadas: R$ "+amount+"\nTotal de Apostas em Processamento: R$ 0,00";
const footer="\nhttps://www.loteriasonline.caixa.gov.br/silce-web/#/compras/123456789    2/6\n29/12/2026, 16:00    loteriasonline.caixa.gov.br/silce-web/#/compras/123456789";
const row=(numbers:string,contest=3100,price="6,00",state="Efetivada")=>numbers+"   "+contest+"   "+state+"   R$ "+price;

describe("PDF do detalhamento de compra",()=>{
 it("reconhece todas as dezenas, concurso, data e valor das tabelas da Caixa",()=>{
  const raw=header+"\n"+row("01 02 03 04 05 06")+"\n"+row("07 08 09 10 11 12")+totals("12,00");
  const result=parseReceipt(raw,"quina");
  expect(result).toEqual({mode:"megasena",contest:"3100",rows:["1 2 3 4 5 6","7 8 9 10 11 12"],expectedRows:2,purchaseDate:"2026-12-29",unitCost:"6"});
  expect(displayMode(result.mode,Number(result.contest))).toBe("megadavirada");
 });
 it("reúne números e metadados em linhas diferentes, ignorando continuação duplicada na página seguinte",()=>{
  const raw=header+"\n01 02 03 04 05 06\n3100 Efetivada R$ 6,00\n07 08 09 10 11 12\n3100 Efetivada R$ 6 00"+footer+totals("12,00")+"\n3100 Efetivada R$ 6,00";
  expect(parseReceipt(raw,"lotomania")).toMatchObject({contest:"3100",rows:["1 2 3 4 5 6","7 8 9 10 11 12"],expectedRows:2,unitCost:"6"});
 });
 it("lê jogos após o total quando a ordem interna do PDF difere da ordem visual",()=>{
  const raw=header+"\n"+row("01 02 03 04 05 06")+footer+totals("18,00")+"\n"+row("07 08 09 10 11 12")+"\n"+row("13 14 15 16 17 18");
  expect(parseReceipt(raw,"megasena")).toMatchObject({rows:["1 2 3 4 5 6","7 8 9 10 11 12","13 14 15 16 17 18"],expectedRows:3,unitCost:"6"});
 });
 it("não interpreta telefones, datas, ID, rodapé ou apostas não efetivadas como jogos",()=>{
  const raw=header+"\n"+row("01 02 03 04 05 06")+"\n"+row("07 08 09 10 11 12",3100,"6,00","Não efetivada")+"\n"+row("13 14 15 16 17 18",3100,"6,00","Em processamento")+"\nTotal da Compra: R$ 18,00\nTotal de Apostas Efetivadas: R$ 6,00\n0800 104 0104"+footer;
  expect(parseReceipt(raw,"megasena")).toMatchObject({rows:["1 2 3 4 5 6"],expectedRows:1,unitCost:"6"});
 });
 it("mantém combinações realmente repetidas e não confunde repetição com continuação de página",()=>{
  const line=row("01 02 03 04 05 06");
  const raw=header+"\n"+line+"\n"+line+footer+totals("12,00")+"\n3100 Efetivada R$ 6,00";
  expect(parseReceipt(raw,"megasena").rows).toEqual(["1 2 3 4 5 6","1 2 3 4 5 6"]);
 });
 it("sinaliza total diferente e não inventa apostas ou valor unitário",()=>{
  const result=parseReceipt(header+"\n"+row("01 02 03 04 05 06")+totals("18,00"),"megasena");
  expect(result).toMatchObject({rows:["1 2 3 4 5 6"],purchaseIssue:"incomplete"});
  expect(result.unitCost).toBeUndefined();
  expect(result.expectedRows).toBeUndefined();
 });
 it("não calcula preço médio quando os jogos têm valores diferentes",()=>{
  const result=parseReceipt(header+"\n"+row("01 02 03 04 05 06")+"\n"+row("07 08 09 10 11 12 13",3100,"42,00")+totals("48,00"),"megasena");
  expect(result).toMatchObject({expectedRows:2,purchaseIssue:"mixedPrices"});
  expect(result.unitCost).toBeUndefined();
 });
 it("não interpreta jogos em processamento como confirmados",()=>{
  const result=parseReceipt(header+"\n"+row("01 02 03 04 05 06",3100,"6,00","Em processamento")+totals("0,00"),"megasena");
  expect(result).toMatchObject({rows:[],purchaseIssue:"noConfirmed"});
 });
 it("sinaliza concursos e modalidades diferentes",()=>{
  expect(parseReceipt(header+"\n"+row("01 02 03 04 05 06",3100)+"\n"+row("07 08 09 10 11 12",3099)+totals("12,00"),"megasena").ambiguous).toBe(true);
  expect(parseReceipt(header+"\n"+row("01 02 03 04 05 06")+"\nQuina\n"+row("01 02 03 04 05",3100)+totals("12,00"),"megasena").ambiguous).toBe(true);
 });
 it("preserva o formato de tabela extraído por OCR, mesmo com todas as colunas no cabeçalho",()=>{
  const raw="Mega-Sena Concurso Situação da Aposta Valor da Aposta\nLinhas da tabela: 2\n01 02 03 04 05 06 3100\n07 08 09 10 11 12 3100\nTotal da Compra: R$ 12,00";
  expect(parseReceipt(raw,"quina")).toMatchObject({contest:"3100",expectedRows:2,rows:["1 2 3 4 5 6","7 8 9 10 11 12"],unitCost:"6"});
 });
 it("mantém cada PDF como um comprovante separado na fila",async()=>{
  const raw=header+"\n"+row("01 02 03 04 05 06")+totals("6,00");
  const files=[new File(["fake 1"],"a.pdf",{type:"application/pdf"}),new File(["fake 2"],"b.pdf",{type:"application/pdf"})];
  const results=await readReceiptBatch(files,"quina",()=>{},async()=>raw);
  expect(results.map(r=>r.status)).toEqual(["ready","ready"]);
  expect(results[0].fingerprint).not.toBe(results[1].fingerprint);
 });
});
