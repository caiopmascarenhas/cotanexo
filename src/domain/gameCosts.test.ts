import {describe,it,expect} from "vitest";
import {applyGameCosts,parseCostCents,planGameCosts} from "./gameCosts";
import type {Game} from "./lotteries";
const game=(id:string,cost=3):Game=>({id,mode:"quina",contest:1,numbers:[1,2,3,4,5],date:"2026-12-28",cost,note:"original",extra:"",source:"manual",poolId:"pool",createdAt:"2026-12-28"});
describe("pool game cost corrections",()=>{
 const games=[game("a"),game("b"),game("c")];
 it("validates decimal costs without silently rounding",()=>{
  expect(parseCostCents("1,05")).toBe(105);expect(parseCostCents("999.99")).toBe(99999);
  for(const invalid of ["","-1","1.234","1,234","1,2,3","NaN","1e5","10000000000000000"])expect(parseCostCents(invalid)).toBeUndefined();
 });
 it("sets the same cost, distributes cents exactly, and permits individual changes",()=>{
  expect(planGameCosts(games,"unit","5,25",{})?.map(g=>g.cents)).toEqual([525,525,525]);
  expect(planGameCosts(games,"total","10,00",{})?.map(g=>g.cents)).toEqual([334,333,333]);
  expect(planGameCosts(games,"individual","",{a:"1,01",b:"0",c:"3,00"})?.map(g=>g.cents)).toEqual([101,0,300]);
  expect(planGameCosts(games,"individual","",{a:"1",b:"2"})).toBeUndefined();
 });
 it("only changes costs and preserves other edits",()=>{
  const latest=[{...games[0],note:"updated elsewhere"},games[1],games[2],{...game("else"),poolId:"other"}];
  const plan=planGameCosts(games,"unit","5",{})!;
  expect(applyGameCosts("pool",games,latest,plan)).toEqual(latest.slice(0,3).map(g=>({...g,cost:5})));
  expect(applyGameCosts("pool",games,latest.slice(1),plan)).toBeUndefined();
  expect(applyGameCosts("pool",games,[{...games[0],cost:7},...games.slice(1)],plan)).toBeUndefined();
  expect(applyGameCosts("pool",games,games.map(g=>({...g,cost:5})),plan)).toEqual([]);
 });
});
