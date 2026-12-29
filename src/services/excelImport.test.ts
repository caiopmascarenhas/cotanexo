import {describe,it,expect} from "vitest";
import {parseExcelSheet,completeExcelRow,parseAmount} from "./excelImport";
describe("assisted spreadsheet import",()=>{
  it("reads number columns and suggests a participant and Virada edition from sheet/file names",()=>{
    const result=parseExcelSheet("Jogos_Mega_Sena_da_Virada_2026.xlsx","Andressa",[
      ["Jogo","D1","D2","D3","D4","D5","D6"],[1,4,15,21,33,45,59],[2,5,12,20,32,44,58]
    ]);
    expect(result.participants).toEqual(["Andressa"]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toMatchObject({suggestedMode:"megadavirada",suggestedContest:3100,draft:{numbers:"4 15 21 33 45 59"}});
    const game=completeExcelRow(result.rows[0],{mode:"megadavirada",contest:3100,drawDate:"2027-01-01",cost:6});
    expect(game).toMatchObject({contest:3100,drawDate:"2027-01-01",date:"2027-01-01",cost:6,numbers:[4,15,21,33,45,59]});
  });
  it("reads a named sheet without a header without dropping the first game",()=>{
    const r=parseExcelSheet("Jogos.xlsx","Caio",[[4,15,21,33,45,59],[5,12,20,32,44,58]]);
    expect(r.rows.map(x=>x.draft?.numbers)).toEqual(["4 15 21 33 45 59","5 12 20 32 44 58"]);
    expect(r.participants).toEqual(["Caio"]);
  });
  it("reads packed numbers and explicit metadata, preserves valid cost and dates",()=>{
    const r=parseExcelSheet("x.xlsx","Jogos", [["Modalidade","Concurso","Dezenas","Valor","Data da compra"],["Mega-Sena",3100,"01-02-03-04-05-06","R$ 6,50","24/12/2026"]]);
    expect(completeExcelRow(r.rows[0],{cost:10,drawDate:"2027-01-01",mode:"megadavirada",contest:3100})).toMatchObject({cost:6.5,date:"2026-12-24",drawDate:"2027-01-01"});
  });
  it("rejects conflicting manual defaults and row overrides without losing explicitly recognized special contests",()=>{
    const r=parseExcelSheet("x.xlsx","Jogos",[[1,2,3,4,5,6]]).rows[0];
    const defaults={mode:"megasena" as const,contest:3100,cost:6,drawDate:"2027-01-01"};
    expect(completeExcelRow(r,defaults)).toBeUndefined();
    expect(completeExcelRow(r,{...defaults,mode:"megadavirada"})).toMatchObject({contest:3100});
    expect(completeExcelRow({...r,draft:{...r.draft!,mode:"megasena",contest:3100}},{...defaults,mode:"megadavirada"})).toBeUndefined();
    expect(completeExcelRow(r,{...defaults,mode:"megadavirada",contest:3099})).toBeUndefined();
  });
  it("reads participant-only sheets without inventing games",()=>{
    expect(parseExcelSheet("x.xlsx","Participantes",[["Nome"],["Jessica"],["Caio"]])).toEqual({rows:[],participants:["Jessica","Caio"]});
  });
  it("recognizes cotistas with a name column and deduplicates accents",()=>{
    expect(parseExcelSheet("x.xlsx","Cotistas",[["Nome completo","Cotas"],["João Silva",1],["Joao Silva",2],["Maria Souza",1],["Total",4]]).participants).toEqual(["João Silva","Maria Souza"]);
  });
  it("keeps invalid game rows for correction instead of manufacturing numbers",()=>{
    const r=parseExcelSheet("x.xlsx","Jogos",[["Dezenas"],["x y z"]]).rows;
    expect(r).toHaveLength(1);
    expect(completeExcelRow(r[0],{mode:"megasena",contest:3100,cost:6,drawDate:"2027-01-01"})).toBeUndefined();
  });
  it("parses localized prices and rejects empty amounts",()=>{
    expect(parseAmount("R$ 1.234,56")).toBe(1234.56);
    expect(parseAmount("")).toBeUndefined();
  });
});
