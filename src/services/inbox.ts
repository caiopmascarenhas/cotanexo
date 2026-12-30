import type {Friend} from "./friends";
import type {Invite} from "./invitations";

export const INBOX_CHANGED="cotanexo:inbox-changed";
export function notifyInboxChanged(){
 if(typeof window!=="undefined")window.dispatchEvent(new Event(INBOX_CHANGED));
}
export function pendingInvitationCounts(friends:Friend[],invites:Invite[],uid:string|undefined){
 const friendship=friends.filter(f=>f.incoming&&f.status==="pending").length;
 const sharing=uid?invites.filter(i=>i.recipient_id===uid&&i.status==="pending").length:0;
 return {friendship,sharing,total:friendship+sharing};
}
export function inboxFriends(friends:Friend[],direction:"received"|"sent"){
 return friends.filter(f=>f.incoming===(direction==="received")).sort((a,b)=>Number(b.status==="pending")-Number(a.status==="pending"));
}
