import {describe,it,expect} from "vitest";
import {receivedCatalog,type ReceivedItem} from "./sharedRecords";
import {registeredCost} from "./lotteries";
import type {Invite,SharedGame} from "../services/invitations";

const ticket=(id:string,cost=6):SharedGame=>({id,mode:"megasena",contest:3100,numbers:[1,2,3,4,5,6],date:"2026-12-31",cost,createdAt:"2026-12-31T12:00:00Z"});
const invite=(id:string,kind:Invite["kind"]="pool",status:Invite["status"]="accepted",owner="a"):Invite=>({id,kind,status,owner_id:owner,recipient_id:"b",owner_email:"owner@example.test",recipient_email:"recipient@example.test",item_id:id,label:"Pool",paid:true});
const item=(i:Invite,games:SharedGame[]):ReceivedItem=>({inviteId:i.id,item:{kind:i.kind,label:"Pool",games,totalShares:null}});
describe("received catalog",()=>{
 it("counts a directly shared game and the same game in a shared pool only once",()=>{
  const direct=invite("i1","game"),pool=invite("i2");
  const result=receivedCatalog("b",[direct,pool],[item(direct,[ticket("1")]),item(pool,[ticket("1"),ticket("2")])]);
  expect(result.games).toHaveLength(2);
  expect(registeredCost(result.games.map(x=>x.game))).toBe(12);
  expect(result.games[0].poolLabel).toBe("Pool");
  expect(result.shares[1].games).toHaveLength(2);
 });
 it("does not merge separate identical wagers or records from different owners",()=>{
  const a=invite("i1"),b=invite("i2","pool","accepted","c");
  const result=receivedCatalog("b",[a,b],[item(a,[ticket("1"),ticket("2")]),item(b,[ticket("1")])]);
  expect(result.games).toHaveLength(3);
 });
 it("excludes revoked, pending, wrong-account or unavailable items and updates cost on refresh",()=>{
  const a=invite("i1"),pending=invite("i2","pool","pending"),revoked=invite("i3","pool","revoked");
  const wrong={...invite("i4"),recipient_id:"someone-else"};
  const data=[item(a,[ticket("1",24)]),item(pending,[ticket("2")]),item(revoked,[ticket("3")]),item(wrong,[ticket("4")])];
  const result=receivedCatalog("b",[a,pending,revoked,wrong,invite("unavailable")],data);
  expect(result.games).toHaveLength(1);
  expect(registeredCost(result.games.map(x=>x.game))).toBe(24);
  expect(receivedCatalog("b",[{...a,status:"revoked"}],data).games).toHaveLength(0);
 });
 it("keeps an accepted empty pool visible without inventing tickets",()=>{
  const a=invite("i1");
  const result=receivedCatalog("b",[a],[item(a,[])]);
  expect(result.shares).toHaveLength(1);expect(result.games).toHaveLength(0);
 });
 it("rejects missing identity instead of deduplicating by numbers",()=>{
  const a=invite("i1");
  expect(()=>receivedCatalog("b",[a],[item(a,[ticket("")])])).toThrow();
 });
});
