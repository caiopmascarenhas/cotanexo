import {describe,it,expect} from "vitest";
import {accountNickname,accountDisplayName,profileNameChanges} from "./accountProfile";
import type {Snapshot} from "../features/vault";
describe("apelido da conta",()=>{
 it("prioriza o apelido e não usa e-mail como nome do organizador",()=>{
  expect(accountNickname({user_metadata:{nickname:" Caio ",name:"Outro"}})).toBe("Caio");
  expect(accountDisplayName({user_metadata:{nickname:"   "}},"Você")).toBe("Você");
 });
 it("atualiza somente o participante vinculado ao próprio ID, preservando valores e rateios históricos",()=>{
  const participants=[{id:"owner:user",name:"user@example.test",shares:2,contributionPaid:true,contributionWeight:12000},{id:"manual:1",name:"user@example.test",shares:1,contributionPaid:false,contributionWeight:6000}];
  const snapshot:Snapshot={version:1,draws:[],pools:[{id:"pool",name:"Comercial",totalShares:3,contributionMode:"shares",participants,note:"",createdAt:"2026-12-29",transactions:[{id:"1",participantId:"owner:user",participantName:"user@example.test",kind:"contribution",amountCents:12000,date:"2026-12-29",note:""}]}],games:[{id:"game",poolId:"pool",mode:"megasena",contest:1,numbers:[1,2,3,4,5,6],cost:6,date:"2026-12-29",createdAt:"2026-12-29",note:"",extra:"",source:"manual",poolAllocation:{totalShares:3,participants,contributionMode:"shares"}}]};
  const patch=profileNameChanges(snapshot,"user","Caio");
  expect(patch.pools[0].participants).toEqual([{...participants[0],name:"Caio"},participants[1]]);
  expect(patch.pools[0].transactions?.[0]).toMatchObject({participantName:"Caio",amountCents:12000});
  expect(patch.games[0].poolAllocation?.participants).toEqual([{...participants[0],name:"Caio"},participants[1]]);
  expect(patch.games[0].cost).toBe(6);
  expect(profileNameChanges(patch,"user","Caio").pools).toEqual([]);
  expect(profileNameChanges(snapshot,"different","Caio").pools).toEqual([]);
 });
});
