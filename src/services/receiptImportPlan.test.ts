import {describe,it,expect} from "vitest";
import type {Game} from "../domain/lotteries";
import {reconcileReceipt,type ReadyReceipt} from "./receiptBatch";
import {planReceiptImport,groupGameReceipts} from "./receiptImportPlan";
import {vault,importSnapshot,hydrateSnapshot,gameSelectors} from "../features/vault";

const fp="a".repeat(64);
const games:Game[]=Array.from({length:34},(_,i)=>({
  id:"saved-"+i,mode:"megasena",contest:1234,numbers:[1,2,3,4,5,i+6],
  cost:6,date:"2026-12-21",createdAt:"2026-12-21",note:"",extra:"",
  source:"pdf",sourceFingerprint:fp,sourceName:"comprovante.pdf",
}));
const original:ReadyReceipt={id:"receipt",status:"ready",name:"comprovante.pdf",source:"pdf",fingerprint:fp,raw:"",parsed:{mode:"megasena",contest:"1234",rows:games.map(g=>g.numbers.join(" ")),expectedRows:34,unitCost:"6"}};
const destination={id:"pool",name:"Comercial",note:"",agreement:"",totalShares:1,participants:[],createdAt:"2026-12-21"};

describe("vínculo de comprovantes existentes",()=>{
  it("vincula os 34 jogos individuais existentes sem duplicar registros e agrupa um PDF",()=>{
    const item=reconcileReceipt(original,games,false,"pool");
    const plan=planReceiptImport([item],{},[],games,"pool");
    expect(plan.toLink).toHaveLength(34);
    expect(plan.files).toHaveLength(1);
    expect(plan.addedValue).toBe(204);
    expect(plan.toLink.map(g=>g.id)).toEqual(games.map(g=>g.id));
    expect(plan.toLink.every(g=>g.poolId==="pool"&&g.sourceFingerprint===fp)).toBe(true);
    let state=vault.reducer(undefined,hydrateSnapshot({version:1,pools:[destination],games,draws:[]}));
    state=vault.reducer(state,importSnapshot({version:1,pools:[],games:plan.toLink,draws:[]}));
    const updated=gameSelectors.selectAll(state);
    expect(updated).toHaveLength(34);
    expect(updated.filter(g=>g.poolId==="pool")).toHaveLength(34);
    expect(groupGameReceipts(updated)).toMatchObject([{fingerprint:fp,name:"comprovante.pdf",games:expect.any(Array)}]);
    expect(groupGameReceipts(updated)[0].games).toHaveLength(34);
  });
  it("combina jogos novos e já salvos na mesma importação parcial",()=>{
    const item=reconcileReceipt(original,games.slice(0,5),false,"pool");
    const staged=games.slice(5).map(g=>({...g,id:"new-"+g.id,poolId:"pool"}));
    const plan=planReceiptImport([item],{receipt:"saved"},staged,games.slice(0,5),"pool");
    expect(plan.toLink).toHaveLength(5);
    expect(plan.addedValue).toBe(204);
    expect(plan.files).toHaveLength(1);
  });
  it("mantém jogos que já pertencem a outro bolão e não vincula novamente os do destino",()=>{
    const existing=games.map((g,i)=>({...g,poolId:i<2?"other":i<5?"pool":undefined}));
    const item=reconcileReceipt(original,existing,false,"pool");
    const plan=planReceiptImport([item],{},[],existing,"pool");
    expect(plan.toLink).toHaveLength(29);
    expect(plan.already).toHaveLength(3);
    expect(plan.otherPool).toHaveLength(2);
    expect(plan.addedValue).toBe(174);
  });
  it("escolhe o jogo já vinculado ao destino antes de outra cópia com mesma dezena",()=>{
    const registered=[{...games[0],id:"other",poolId:"other"},{...games[0],id:"target",poolId:"pool"}];
    const one={...original,parsed:{...original.parsed,rows:[original.parsed.rows[0]],expectedRows:1}};
    const result=reconcileReceipt(one,registered,false,"pool");
    const plan=planReceiptImport([result],{},[],registered,"pool");
    expect(plan.already.map(g=>g.id)).toEqual(["target"]);
    expect(plan.otherPool).toHaveLength(0);
  });
  it("restaura o comprovante sem recriar jogos de uma importação fora de bolões",()=>{
    const item=reconcileReceipt(original,games);
    const plan=planReceiptImport([item],{},[],games);
    expect(plan.files).toHaveLength(1);
    expect(plan.already).toHaveLength(34);
    expect(plan.toLink).toHaveLength(0);
    expect(plan.addedValue).toBe(0);
  });
  it("não restaura jogos apagados ou alterados durante a revisão",()=>{
    const item=reconcileReceipt(original,games,false,"pool");
    const current=games.slice(1).map((g,i)=>i===0?{...g,numbers:[1,2,3,4,5,60]}:g);
    const plan=planReceiptImport([item],{},[],current,"pool");
    expect(plan.unavailable).toEqual(["saved-0","saved-1"]);
    expect(plan.toLink).toHaveLength(32);
  });
  it("não vincula ou arquiva um arquivo que o usuário ignorou",()=>{
    const item=reconcileReceipt(original,games.slice(0,5),false,"pool");
    const plan=planReceiptImport([item],{receipt:"skipped"},[],games.slice(0,5),"pool");
    expect(plan.toLink).toHaveLength(0);
    expect(plan.files).toHaveLength(0);
  });
});

describe("reimportação após exclusão",()=>{
 it("permite cadastrar novamente todas as linhas quando os jogos foram removidos, mesmo com o mesmo hash",()=>{
  expect(reconcileReceipt(original,games).status).toBe("registered");
  const reviewed=reconcileReceipt(original,[],false,"pool");
  expect(reviewed.status).toBe("ready");
  expect(reviewed.status==="ready"&&reviewed.parsed.rows).toHaveLength(34);
  const staged=games.map(g=>({...g,id:"restored-"+g.id,poolId:"pool"}));
  const plan=planReceiptImport([reviewed],{receipt:"saved"},staged,[],"pool");
  expect(plan.addedValue).toBe(204);
  expect(plan.files.map(f=>f.fingerprint)).toEqual([fp]);
  expect(plan.toLink).toHaveLength(0);
  let state=vault.reducer(undefined,hydrateSnapshot({version:1,pools:[destination],games:[],draws:[]}));
  state=vault.reducer(state,importSnapshot({version:1,pools:[],games:staged,draws:[]}));
  expect(groupGameReceipts(gameSelectors.selectAll(state))[0].games).toHaveLength(34);
 });
 it("permite restaurar apenas o arquivo que foi removido, sem duplicar os jogos existentes",()=>{
  const item=reconcileReceipt(original,games.map(g=>({...g,poolId:"pool"})),false,"pool");
  const plan=planReceiptImport([item],{},[],games.map(g=>({...g,poolId:"pool"})),"pool");
  expect(plan.already).toHaveLength(34);expect(plan.files).toHaveLength(1);
  expect(plan.addedValue).toBe(0);expect(plan.toLink).toHaveLength(0);
 });
});
