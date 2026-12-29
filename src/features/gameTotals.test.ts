import {describe,it,expect} from "vitest";
import {vault,hydrateSnapshot,deletePool,deletePoolAndGames,deleteGames,saveGame,linkPoolGames,importSnapshot,gameSelectors} from "./vault";
import {registeredCost,type Game} from "../domain/lotteries";
import {summarizePool,type Pool} from "../domain/pools";
import {gameWritesConfirmed} from "../services/gameWrites";

const pool:Pool={id:"pool",name:"Comercial",totalShares:1,participants:[{id:"person",name:"Pessoa",shares:1,contributionPaid:false}],note:"",createdAt:"2026-12-28"};
const otherPool={...pool,id:"other"};
const game=(id:string,cost:number,poolId?:string):Game=>({id,cost,poolId,mode:"quina",contest:1,numbers:[1,2,3,4,5],date:"2026-12-28",createdAt:"2026-12-28",note:"",extra:"",source:"manual"});
const individual=game("individual",0.1),linked=game("linked",12.5,"pool"),other=game("other-game",0.2,"other");
const initial=()=>vault.reducer(undefined,hydrateSnapshot({version:1,games:[individual,linked,other],pools:[pool,otherPool],draws:[]}));
const total=(state:ReturnType<typeof initial>)=>registeredCost(gameSelectors.selectAll(state));
describe("totais e atualização imediata",()=>{
 it("deletes a pool and its games in one action without deleting unrelated games",()=>{
  const state=initial();
  expect(total(state)).toBe(12.8);
  const next=vault.reducer(state,deletePoolAndGames(pool.id));
  expect(total(next)).toBe(0.3);
  expect(next.pools.entities[pool.id]).toBeUndefined();
  expect(next.pools.entities[otherPool.id]).toEqual(otherPool);
  expect(next.entities[individual.id]).toEqual(individual);
  expect(next.entities[other.id]).toEqual(other);
 });
 it("keeps the recorded total when unlinking and preserving games",()=>{
  const next=vault.reducer(initial(),deletePool(pool.id));
  expect(total(next)).toBe(12.8);
  expect(next.entities[linked.id]?.poolId).toBeUndefined();
 });
 it("updates global and pool totals as soon as a game is added, linked, edited or removed",()=>{
  let state=initial();
  const added=game("added",6.75,"pool");
  state=vault.reducer(state,importSnapshot({version:1,games:[added],pools:[],draws:[]}));
  expect(total(state)).toBe(19.55);
  expect(summarizePool(pool,gameSelectors.selectAll(state),state.draws).totalCost).toBe(1925);
  state=vault.reducer(state,linkPoolGames({poolId:pool.id,gameIds:[linked.id,added.id,individual.id]}));
  expect(total(state)).toBe(19.55);
  expect(summarizePool(pool,gameSelectors.selectAll(state),state.draws).totalCost).toBe(1935);
  state=vault.reducer(state,saveGame({...added,cost:7.5}));
  expect(total(state)).toBe(20.3);
  state=vault.reducer(state,deleteGames([added.id,individual.id]));
  expect(total(state)).toBe(12.7);
  expect(summarizePool(pool,gameSelectors.selectAll(state),state.draws).totalCost).toBe(1250);
 });
 it("does not treat a conflicting cloud merge as a successful game write",()=>{
  expect(gameWritesConfirmed([linked],initial().entities)).toBe(true);
  expect(gameWritesConfirmed([{...linked,poolId:undefined}],initial().entities)).toBe(false);
  expect(gameWritesConfirmed([{...linked,cost:1}],initial().entities)).toBe(false);
  expect(gameWritesConfirmed([game("missing",1)],initial().entities)).toBe(false);
 });
});
