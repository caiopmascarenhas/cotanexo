import {beforeEach,describe,expect,it,vi} from "vitest";
import {inviteAfterSave} from "./inviteAfterSave";
import {sendInvite} from "./invitations";
vi.mock("./invitations",()=>({sendInvite:vi.fn()}));
describe("invite after saving",()=>{
 beforeEach(()=>vi.clearAllMocks());
 it("forwards initial payment status after the owner snapshot has been saved",async()=>{
  const flush=vi.fn().mockResolvedValue(true);
  vi.mocked(sendInvite).mockResolvedValue("sent");
  const target={kind:"pool" as const,id:"pool"};
  const person={email:"friend@example.test",nickname:"Friend",paid:true};
  expect(await inviteAfterSave(flush,[target],[person])).toBe(true);
  expect(flush).toHaveBeenCalledBefore(vi.mocked(sendInvite));
  expect(sendInvite).toHaveBeenCalledWith(target,person.email,person.nickname,true);
 });
 it("does not request an invite for an empty selection",async()=>{
  const flush=vi.fn();
  expect(await inviteAfterSave(flush,[],[])).toBe(true);
  expect(flush).not.toHaveBeenCalled();
 });
 it("allows retrying an already active invite",async()=>{
  vi.mocked(sendInvite).mockResolvedValue("already");
  expect(await inviteAfterSave(async()=>true,[{kind:"game",id:"game"}],[{email:"friend@example.test",nickname:"Friend",paid:false}])).toBe(true);
 });
});
