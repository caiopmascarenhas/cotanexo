import {describe,expect,it,vi} from "vitest";
import {synchronizeVault,type SyncIO} from "./vaultSync";
import type {Draft} from "./accountDraft";
import type {CloudBackup} from "./cloudVault";
import type {Snapshot} from "../features/vault";
import type {Game} from "../domain/lotteries";
const game=(id:string,note=""):Game=>({id,mode:"quina",contest:7197,numbers:[4,26,44,49,58],cost:3,date:"2026-12-28",createdAt:"2026-12-28",note,extra:"",source:"manual"});
const snap=(...games:Game[]):Snapshot=>({version:1,games,pools:[],draws:[]});
function fixture(initial:Draft,remote:CloudBackup){
 let draft=initial,cloud=remote;
 const backups:Snapshot[]=[];
 const status=vi.fn();
 const io:SyncIO={active:()=>true,getDraft:()=>draft,read:async()=>cloud,
  save:async(snapshot,revision)=>{if(revision!==cloud.revision)throw Error("CAS");cloud={revision:cloud.revision+1,updatedAt:"now",snapshot};return cloud;},
  install:next=>{draft=next;status(next.dirty?"pending":"saved");},update:next=>{draft=next;status(next.dirty?"pending":"saved");},
  preserve:async(snapshot)=>{backups.push(snapshot);return true;},status};
 return {io,backups,status,get cloud(){return cloud;},set cloud(value){cloud=value;},get draft(){return draft;},set draft(value){draft=value;}};
}
describe("account synchronization worker",()=>{
 it("reads remote data on manual sync even if local is clean",async()=>{
  const base=snap(game("a")),f=fixture({snapshot:base,base,revision:1,dirty:false},{revision:2,updatedAt:"now",snapshot:snap(game("a"),game("remote"))});
  expect(await synchronizeVault(f.io,true)).toBe(true);expect(f.draft.snapshot.games.map(g=>g.id)).toEqual(["a","remote"]);expect(f.draft.revision).toBe(2);
 });
 it("retries a compare-and-swap lost to another session without blocking later writes",async()=>{
  const base=snap(game("a")),f=fixture({snapshot:snap(game("a"),game("local")),base,revision:1,dirty:true},{revision:1,updatedAt:"now",snapshot:base});
  const save=f.io.save;let first=true;
  f.io.save=async(s,r)=>{if(first){first=false;f.cloud={revision:2,updatedAt:"now",snapshot:snap(game("a"),game("remote"))};throw Error("CAS");}return save(s,r);};
  expect(await synchronizeVault(f.io,true)).toBe(true);
  expect(f.cloud.snapshot.games.map(g=>g.id).sort()).toEqual(["a","local","remote"]);expect(f.backups).toHaveLength(0);expect(f.draft.dirty).toBe(false);
  f.draft={...f.draft,snapshot:snap(...f.draft.snapshot.games,game("next")),dirty:true};
  expect(await synchronizeVault(f.io,false)).toBe(true);expect(f.cloud.snapshot.games.some(g=>g.id==="next")).toBe(true);
 });
 it("preserves a legacy conflicting draft rather than reviving remotely deleted games",async()=>{
  const old=snap(game("old")),f=fixture({snapshot:old,revision:1,dirty:true},{revision:2,updatedAt:"now",snapshot:snap()});
  expect(await synchronizeVault(f.io,true)).toBe(true);expect(f.backups).toEqual([old]);expect(f.draft.dirty).toBe(false);expect(f.cloud.snapshot.games).toEqual([]);
 });
 it("preserves edits made while a save is in progress",async()=>{
  const base=snap(game("a")),f=fixture({snapshot:snap(game("a","first")),base,revision:1,dirty:true},{revision:1,updatedAt:"now",snapshot:base});
  const save=f.io.save;let first=true;
  f.io.save=async(s,r)=>{if(first){first=false;f.draft={...f.draft,snapshot:snap(game("a","second")),dirty:true};}return save(s,r);};
  expect(await synchronizeVault(f.io,false)).toBe(true);expect(f.cloud.snapshot.games[0].note).toBe("second");expect(f.draft.dirty).toBe(false);
 });
 it("does not overwrite the draft if recovery storage fails and can retry later",async()=>{
  const old=snap(game("old")),f=fixture({snapshot:old,revision:1,dirty:true},{revision:2,updatedAt:"now",snapshot:snap()});
  const preserve=f.io.preserve;f.io.preserve=async()=>false;
  expect(await synchronizeVault(f.io,true)).toBe(false);expect(f.draft.snapshot).toEqual(old);expect(f.status).toHaveBeenCalledWith("conflict");
  f.io.preserve=preserve;
  expect(await synchronizeVault(f.io,true)).toBe(true);expect(f.backups).toEqual([old]);expect(f.draft.dirty).toBe(false);
 });
});

describe("alterações diretas na base com a mesma revisão",()=>{
 it("remove os jogos realmente excluídos antes de uma nova importação",async()=>{
  const base=snap(game("old")),f=fixture({snapshot:base,base,revision:3,dirty:false},{revision:3,updatedAt:"new",snapshot:snap()});
  expect(await synchronizeVault(f.io,true)).toBe(true);
  expect(f.draft.snapshot.games).toEqual([]);
 });
 it("não ressuscita jogos excluídos quando outro jogo local aguarda envio",async()=>{
  const base=snap(game("old")),f=fixture({snapshot:snap(game("old"),game("new")),base,revision:3,dirty:true},{revision:3,updatedAt:"new",snapshot:snap()});
  expect(await synchronizeVault(f.io,true)).toBe(true);
  expect(f.cloud.snapshot.games.map(g=>g.id)).toEqual(["new"]);
 });
});
