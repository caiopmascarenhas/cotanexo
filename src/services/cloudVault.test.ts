import {describe,it,expect} from "vitest";
import {parseCloudBackup,snapshotFiles,snapshotsEqual} from "./cloudVault";
import type {Snapshot} from "../features/vault";
const snapshot:Snapshot={version:1,games:[],pools:[],draws:[]};
describe("private cloud backup",()=>{
 it("validates a remote snapshot with a numeric revision",()=>{
  expect(parseCloudBackup({revision:1,updated_at:"2026-12-27",snapshot})).toEqual({revision:1,updatedAt:"2026-12-27",snapshot});
 });
 it("rejects an invalid snapshot or revision before importing",()=>{
  expect(()=>parseCloudBackup({revision:0,updated_at:"2026-12-27",snapshot})).toThrow();
  expect(()=>parseCloudBackup({revision:1,updated_at:"2026-12-27",snapshot:{version:2,games:[]}})).toThrow();
 });
 it("compares snapshots independently of JSONB key ordering",()=>{
  expect(snapshotsEqual(snapshot,{draws:[],pools:[],games:[],version:1})).toBe(true);
  const different={...snapshot,games:[{id:"g"}]} as unknown as Snapshot;
  expect(snapshotsEqual(snapshot,different)).toBe(false);
 });
 it("only considers validated fingerprints linked to games",()=>{
  const fp="a".repeat(64);
  const game={id:"g",mode:"megasena" as const,contest:3100,numbers:[1,2,3,4,5,6],cost:6,date:"2026-12-27",createdAt:"2026-12-27",note:"",extra:"",source:"manual" as const,sourceFingerprint:fp,sourceName:"file.pdf"};
  expect([...snapshotFiles({...snapshot,games:[game,{...game,id:"other"},{...game,id:"bad",sourceFingerprint:"../../other"}]})]).toEqual([[fp,"file.pdf"]]);
 });
});
