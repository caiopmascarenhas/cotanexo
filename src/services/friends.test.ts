import {describe,expect,it} from "vitest";
import {canSelectFriend,parseFriends,type Friend} from "./friends";
const friend:Friend={id:"00000000-0000-4000-8000-000000000001",email:"friend@example.test",nickname:"Friend",status:"accepted",incoming:false};
describe("friend RPC contract",()=>{
  it("accepts the empty list and a correctly shaped response",()=>{
    expect(parseFriends([])).toEqual([]);
    expect(parseFriends([friend])).toEqual([friend]);
  });
  it("rejects malformed responses instead of rendering invalid rows",()=>{
    expect(()=>parseFriends(null)).toThrow();
    expect(()=>parseFriends([{...friend,status:"unknown"}])).toThrow();
  });
  it("allows only accepted friends to be selected",()=>{
    expect(canSelectFriend(friend)).toBe(true);
    for(const status of ["pending","unregistered","declined"] as const)expect(canSelectFriend({...friend,status})).toBe(false);
  });
});
