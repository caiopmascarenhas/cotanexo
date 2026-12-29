import { describe, it, expect } from "vitest";
import { parseReceipt } from "./receipt";
describe("importação", () => {
  it("reconhece modalidade, concurso e linhas de dezenas", () =>
    expect(
      parseReceipt(
        "MEGA-SENA\nConcurso 1234\nA 01 02 03 04 05 06\nB 03 04 05 06 07 08",
        "quina",
      ),
    ).toEqual({
      mode: "megasena",
      contest: "1234",
      rows: ["1 2 3 4 5 6", "3 4 5 6 7 8"],
    }));
  it("não interpreta números isolados como apostas", () =>
    expect(parseReceipt("Valor 20,00\n2026", "megasena").rows).toEqual([]));
});

it("identifica Mega da Virada e vários jogos rotulados", () => {
  expect(parseReceipt("Mega da Virada\nConcurso 3100\nJogo 1: 01 02 03 04 05 06\nAposta B: 07 08 09 10 11 12", "megasena")).toEqual({
    mode: "megasena", contest: "3100", rows: ["1 2 3 4 5 6","7 8 9 10 11 12"],
  });
});
it("sinaliza arquivos com concursos diferentes", () => {
  expect(parseReceipt("Concurso 100\n01 02 03 04 05 06\nConcurso 101\n01 02 03 04 05 06","megasena").ambiguous).toBe(true);
});

it("lê a tabela da Caixa com concurso ao lado de cada jogo e sugere data e valor", () => {
  const text = "Data da Compra: 24/12/2026\nMega-Sena | Concurso\nLinhas da tabela: 2\n01 02 03 04 05 06 3100\n07 08 09 10 11 12 3100\nTotal da Compra: R$ 12,00";
  expect(parseReceipt(text,"quina")).toEqual({
    mode:"megasena",contest:"3100",rows:["1 2 3 4 5 6","7 8 9 10 11 12"],
    expectedRows:2,purchaseDate:"2026-12-24",unitCost:"6",
  });
});
it("não estima valor quando faltam linhas", () => {
  expect(parseReceipt("Mega-Sena Concurso\nLinhas da tabela: 2\n01 02 03 04 05 06 3100\nTotal da Compra: R$ 12,00","megasena")).toMatchObject({expectedRows:2,rows:["1 2 3 4 5 6"]});
  expect(parseReceipt("Mega-Sena Concurso\nLinhas da tabela: 2\n01 02 03 04 05 06 3100\nTotal da Compra: R$ 12,00","megasena").unitCost).toBeUndefined();
});
it("não mistura concursos encontrados nas colunas da tabela", () => {
  expect(parseReceipt("Mega-Sena Concurso\nLinhas da tabela: 2\n01 02 03 04 05 06 3099\n07 08 09 10 11 12 3100","megasena").ambiguous).toBe(true);
});

describe("comprovante individual da Caixa", () => {
  // Synthetic receipt fixture: no names, documents, or real receipt data.
  const dezenas = Array.from({length:50},(_,i)=>i*2);
  const display = (values:number[]) => values.map(n=>String(n).padStart(2,"0"));
  const rows = (values:number[]) => [
    display(values.slice(0,22)).join(" | ")+" |",
    display(values.slice(22,44)).join(" | ")+" |",
    display(values.slice(44)).join(" | "),
  ].join("\n");
  const receipt = (numbers:string) => [
    "Comprovante de Aposta Lotomania",
    "Hora da aposta: 12:00:00   Data da compra: 01/01/2026",
    "Valor da aposta: R$ 3,00  Hora da compra: 12:00:00",
    "Modalidade: Lotomania   Concurso: 3000",
    "Seus Números:",
    numbers,
    "0800 726 0101   4004 0104",
    "Página: 1 de 1",
  ].join("\n");

  it("reúne as 50 dezenas quebradas em três linhas sem descartar a dezena 00",()=>{
    expect(parseReceipt(receipt(rows(dezenas)),"megasena")).toEqual({
      mode:"lotomania",contest:"3000",rows:[dezenas.join(" ")],purchaseDate:"2026-01-01",unitCost:"3",
    });
  });
  it("aceita separadores compactos e números na mesma linha do título",()=>{
    const input=receipt(display(dezenas).join("|")).replace("Seus Números:\n","Seus Números: ");
    expect(parseReceipt(input,"megasena").rows).toEqual([dezenas.join(" ")]);
  });
  it("reúne fragmentos numéricos da Lotomania também quando o OCR omite as barras",()=>{
    expect(parseReceipt(receipt(rows(dezenas).replace(/\|/g,"")),"megasena").rows).toEqual([dezenas.join(" ")]);
  });
  it("não completa, trunca ou aceita dezenas repetidas",()=>{
    for(const invalid of [dezenas.slice(0,-1),[...dezenas,99],[...dezenas.slice(0,-1),0]]) {
      expect(parseReceipt(receipt(rows(invalid)),"megasena").rows).toEqual([]);
    }
  });
  it("não mistura dois blocos individuais nem atribui valor unitário de recibos múltiplos",()=>{
    const other=dezenas.map(n=>n+1);
    expect(parseReceipt(receipt(rows(dezenas))+"\n"+receipt(rows(other)),"megasena"))
      .toMatchObject({mode:"lotomania",rows:[dezenas.join(" "),other.join(" ")]});
    expect(parseReceipt(receipt(rows(dezenas))+"\n"+receipt(rows(other)),"megasena").unitCost).toBeUndefined();
  });
  it("reúne uma aposta de outra modalidade quando a barra indica continuação",()=>{
    expect(parseReceipt("Mega-Sena\nConcurso: 3000\nSeus Números: 01|02|03|\n04|05|06\nValidade do prêmio: 90 dias","megasena").rows)
      .toEqual(["1 2 3 4 5 6"]);
  });
  it("preserva jogos independentes sem continuação e aceita barras compactas",()=>{
    expect(parseReceipt("Mega-Sena\nConcurso 3000\n01|02|03|04|05|06\n07|08|09|10|11|12","megasena").rows)
      .toEqual(["1 2 3 4 5 6","7 8 9 10 11 12"]);
  });
});
