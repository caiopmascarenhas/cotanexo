import {describe,expect,it} from "vitest";
import {EMPTY_SNAPSHOT,mergeVault} from "./vaultMerge";
import {snapshotsEqual} from "./cloudVault";
import type {Snapshot} from "../features/vault";
import type {Game,Draw} from "../domain/lotteries";
import type {Pool,Participant} from "../domain/pools";

const game=(id:string,patch:Partial<Game>={}):Game=>({id,mode:"quina",contest:7197,numbers:[4,26,44,49,58],cost:3,date:"2026-12-28",drawDate:"2026-12-28",createdAt:"2026-12-28",note:"",extra:"",source:"manual",...patch});
const member=(id:string):Participant=>({id,name:id,shares:1,contributionPaid:false});
const pool=(members:Participant[],patch:Partial<Pool>={}):Pool=>({id:"pool",name:"Pool",totalShares:2,participants:members,note:"",createdAt:"2026-12-28",...patch});
const snap=(games:Game[]=[],pools:Pool[]=[]):Snapshot=>({...EMPTY_SNAPSHOT,games,pools});
const draw=(source:Draw["source"],updatedAt:string):Draw=>({mode:"quina",contest:7197,date:"2026-12-28",numbers:[4,26,44,49,58],second:[],prizes:[],nextDate:"",nextPrize:0,accumulated:false,extra:"",source,updatedAt});
describe("multi-session vault reconciliation",()=>{
 it("merges independent game additions without losing either session",()=>{
  const result=mergeVault(snap([game("base")]),snap([game("base"),game("local")]),snap([game("base"),game("remote")]));
  expect(result.conflicts).toBe(0);expect(result.snapshot.games.map(g=>g.id).sort()).toEqual(["base","local","remote"]);
 });
 it("does not restore games deleted in another session, preserving the conflict signal for edited drafts",()=>{
  const result=mergeVault(snap([game("old")]),snap([game("old",{note:"local edit"}),game("new")]),snap());
  expect(result.snapshot.games.map(g=>g.id)).toEqual(["new"]);expect(result.conflicts).toBe(1);
 });
 it("propagates local deletion while retaining unrelated remote edits",()=>{
  const result=mergeVault(snap([game("a"),game("b")]),snap([game("b")]),snap([game("a"),game("b",{note:"remote"})]));
  expect(result.snapshot.games).toEqual([game("b",{note:"remote"})]);expect(result.conflicts).toBe(0);
 });
 it("preserves bilateral membership removal while merging an unrelated pool edit",()=>{
  const p=pool([member("a"),member("b")]);
  const result=mergeVault(snap([],[p]),snap([],[{...p,note:"new note"}]),snap([],[pool([member("b")])]));
  expect(result.snapshot.pools[0].participants).toEqual([member("b")]);expect(result.snapshot.pools[0].note).toBe("new note");expect(result.conflicts).toBe(0);
 });
 it("preserves the fixed per-person contribution when another session changes the roster",()=>{
  const original=pool([member("a")],{contributionMode:"equal_split",totalShares:1,equalContributionCents:12000});
  const result=mergeVault(snap([],[original]),snap([],[{...original,note:"local note"}]),snap([],[{...original,totalShares:2,participants:[member("a"),member("b")]}]));
  expect(result.conflicts).toBe(0);
  expect(result.snapshot.pools[0].equalContributionCents).toBe(12000);
  expect(result.snapshot.pools[0].participants).toHaveLength(2);
 });
 it("preserves remote membership deletion rather than re-adding a locally edited member",()=>{
  const p=pool([member("a"),member("b")]);
  const result=mergeVault(snap([],[p]),snap([],[pool([{...member("a"),contributionPaid:true},member("b")])]),snap([],[pool([member("b")])]));
  expect(result.snapshot.pools[0].participants).toEqual([member("b")]);expect(result.conflicts).toBe(1);
 });
 it("does not produce an invalid pool when two people assign the same remaining share",()=>{
  const p=pool([member("a")]);
  const result=mergeVault(snap([],[p]),snap([],[pool([member("a"),member("b")])]),snap([],[pool([member("a"),member("c")])]));
  expect(result.snapshot.pools[0].participants).toEqual([member("a"),member("c")]);expect(result.conflicts).toBe(1);
 });
 it("treats simultaneous result-cache updates as cache data rather than draft conflicts",()=>{
  const result=mergeVault(snap(),{...snap(),draws:[draw("guidi","2026-12-28T22:00:00Z")]},{...snap(),draws:[draw("caixa","2026-12-28T21:00:00Z")]});
  expect(result.snapshot.draws[0].source).toBe("caixa");expect(result.conflicts).toBe(0);
 });
 it("keeps the cloud version on competing changes to the same game and signals a recoverable backup",()=>{
  const result=mergeVault(snap([game("a")]),snap([game("a",{note:"local"})]),snap([game("a",{note:"remote"})]));
  expect(result.snapshot.games[0].note).toBe("remote");expect(result.conflicts).toBe(1);
 });
 it("compares record ordering independent of server JSONB and Redux sort order",()=>{
  expect(snapshotsEqual(snap([game("a"),game("b")]),snap([game("b"),game("a")]))).toBe(true);
 });
});
