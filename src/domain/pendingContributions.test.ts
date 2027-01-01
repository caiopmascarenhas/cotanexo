import {describe,it,expect} from "vitest";
import {pendingContributions,pendingPoolDestination,pendingPools} from "./pendingContributions";
import {summarizePool,type Pool} from "./pools";
import type {Game} from "./lotteries";

const pool:Pool={id:"p1",name:"Comercial",totalShares:3,contributionMode:"equal_split",equalContributionCents:12000,note:"",createdAt:"2026-12-31",participants:[
 {id:"a",name:"Ana",shares:1,contributionPaid:false},
 {id:"b",name:"Bia",shares:1,contributionPaid:true},
 {id:"c",name:"Carlos",shares:1,contributionPaid:false}
],transactions:[
 {id:"t1",participantId:"a",participantName:"Ana",kind:"contribution",amountCents:2000,date:"2026-12-31",note:""},
 {id:"t2",participantId:"c",participantName:"Carlos",kind:"contribution",amountCents:12000,date:"2026-12-31",note:""},
 {id:"t3",participantId:"a",participantName:"Ana",kind:"payout",amountCents:5000,date:"2026-12-31",note:""}
]};
describe("contribution destinations",()=>{
 it("selects only actual outstanding balances, net of registered contributions",()=>{
  const pending=pendingContributions(pool,summarizePool(pool,[],{}));
  expect(pending).toEqual([{participantId:"a",name:"Ana",owedCents:10000}]);
 });
 it("opens the precise pool and participant when only one pool has pending balances",()=>{
  const groups=pendingPools([pool,{...pool,id:"p2",participants:pool.participants.map(p=>({...p,contributionPaid:true}))}],[],{});
  expect(groups).toHaveLength(1);
  expect(pendingPoolDestination(groups)).toEqual({poolId:"p1",participantId:"a"});
 });
 it("offers a choice when different pools have pending contributions",()=>{
  const groups=pendingPools([pool,{...pool,id:"p2",name:"Família"}],[],{});
  expect(groups.map(g=>g.poolId)).toEqual(["p1","p2"]);
  expect(pendingPoolDestination(groups)).toBeUndefined();
 });
 it("removes the pending row immediately after confirmation",()=>{
  const updated={...pool,participants:pool.participants.map(p=>p.id==="a"?{...p,contributionPaid:true}:p)};
  expect(pendingPools([updated],[],{})).toEqual([]);
 });
 it("retains historical unpaid balances from locked games",()=>{
  const old={id:"old",name:"Pessoa antiga",shares:1,contributionPaid:false};
  const g:Game={id:"g",poolId:pool.id,mode:"megasena",contest:1,numbers:[1,2,3,4,5,6],cost:6,date:"2026-12-31",source:"manual",note:"",extra:"",createdAt:"2026-12-31",manual:{status:"lost",prize:0},poolAllocation:{totalShares:1,participants:[old]}};
  expect(pendingPools([pool],[g],{})[0].members).toContainEqual({participantId:"old",name:"Pessoa antiga",owedCents:600});
 });
});
