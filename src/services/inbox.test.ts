import {expect,it} from "vitest";
import {inboxFriends,pendingInvitationCounts} from "./inbox";
import type {Friend} from "./friends";
import type {Invite} from "./invitations";
const friend:Friend={id:"f",email:"sender@example.com",nickname:"Sender",status:"pending",incoming:true};
const invite:Invite={id:"i",owner_id:"sender",recipient_id:"me",owner_email:"sender@example.com",recipient_email:"me@example.com",kind:"game",item_id:"g",label:"game",status:"pending",paid:false};
it("counts only received pending requests and shared invitations, even when payment is confirmed",()=>{
 expect(pendingInvitationCounts([friend,{...friend,incoming:false},{...friend,status:"accepted"},{...friend,status:"unregistered"}],[{...invite,paid:true},{...invite,status:"accepted"},{...invite,recipient_id:"other",owner_id:"me"}],"me")).toEqual({friendship:1,sharing:1,total:2});
});
it("keeps status history and separates received and sent while prioritizing pending",()=>{
 expect(inboxFriends([friend,{...friend,status:"accepted"},{...friend,incoming:false}],"received")).toEqual([friend,{...friend,status:"accepted"}]);
 expect(inboxFriends([friend,{...friend,incoming:false}],"sent")).toEqual([{...friend,incoming:false}]);
 expect(pendingInvitationCounts([{...friend,status:"accepted"}],[{...invite,status:"declined"}],"me").total).toBe(0);
});
