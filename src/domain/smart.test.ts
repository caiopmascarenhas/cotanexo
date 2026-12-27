import {describe,it,expect} from "vitest";
import {assess,type Game,type Draw} from "./lotteries";
import {pendingTargets,claimDeadline} from "./synchronization";
import {duplicateGames,gameSignature} from "./importIdentity";
const game:Game={id:"a",mode:"megasena",contest:2,numbers:[1,2,3,4,5,6],cost:6,date:"2026-12-24",drawDate:"2026-12-24",note:"",extra:"",source:"manual",createdAt:"2026-12-24"};
const draw:Draw={mode:"duplasena",contest:2,date:"2026-12-24",numbers:[1,2,3,4,20,30],second:[1,2,3,21,22,23],prizes:[{description:"4 acertos - 1º sorteio",amount:100,winners:2},{description:"3 acertos - 2º sorteio",amount:20,winners:2}],nextDate:"",nextPrize:0,accumulated:false,extra:"",source:"caixa",updatedAt:"2026-12-24"};
describe("smart local tools",()=>{
 it("deduplicates unordered numbers but preserves positional order",()=>{
  const other={...game,id:"b",numbers:[6,5,4,3,2,1]};
  expect(duplicateGames([other],[game])).toEqual([other]);
  expect(gameSignature({...game,mode:"supersete"})).not.toEqual(gameSignature({...other,mode:"supersete"}));
 });
 it("skips future draws and deduplicates pending contests",()=>{
  expect(pendingTargets([game,{...game,id:"b"},{...game,contest:3,drawDate:"2027-01-01"}],{},"2026-12-27")).toEqual([{mode:"megasena",contest:2}]);
  expect(claimDeadline("24/12/2026")).toBe("2027-03-24");
 });
 it("checks both Dupla Sena draws without inventing payout",()=>{
  const g={...game,mode:"duplasena" as const};
  expect(assess(g,draw)).toMatchObject({status:"won",prize:120});
  expect(assess(g,{...draw,second:[]})).toMatchObject({status:"review",prize:null});
  expect(assess(g,{...draw,prizes:[]})).toMatchObject({status:"won",prize:null});
 });
 it("handles Dia de Sorte when month data is complete",()=>{
  const g={...game,mode:"diadesorte" as const,numbers:[1,2,3,4,5,6,7],extra:"março"};
  const d={...draw,mode:"diadesorte" as const,numbers:[1,2,3,4,25,26,27],extra:"MARÇO",prizes:[{description:"4 acertos",amount:5,winners:10},{description:"Mês da Sorte",amount:2,winners:10}]};
  expect(assess(g,d)).toMatchObject({status:"won",prize:7});
  expect(assess({...g,extra:""},d).status).toBe("review");
 });
});
