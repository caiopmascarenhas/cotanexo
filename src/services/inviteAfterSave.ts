import {sendInvite,type Target} from "./invitations";
export type InvitePerson={email:string;nickname:string};
export async function inviteAfterSave(flush:(()=>Promise<boolean>)|undefined,targets:Target[],people:InvitePerson[]){
 const recipients=people.filter(p=>p.email.trim());
 if(!recipients.length)return;
 const failures=new Set<string>();
 try{
  if(!flush||!await flush())throw Error("sync");
  for(const target of targets)for(const person of recipients){
   try{const result=await sendInvite(target,person.email,person.nickname);if(result!=="sent"&&result!=="already")failures.add(person.email);}
   catch{failures.add(person.email);}
  }
 }catch{recipients.forEach(p=>failures.add(p.email));}
 if(failures.size)window.dispatchEvent(new CustomEvent("cotanexo:invite-warning",{detail:[...failures]}));
}
