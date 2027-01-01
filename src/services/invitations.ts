import {supabase} from "./supabase";
export type Target={kind:"game"|"pool";id:string};
export type Invite={id:string;owner_id:string;recipient_id:string;owner_email:string;recipient_email:string;recipient_nickname?:string|null;kind:Target["kind"];item_id:string;label:string;status:"pending"|"accepted"|"declined"|"revoked";paid:boolean};
export type SharedGame={id:string;createdAt?:string;manual?:import("../domain/lotteries").Game["manual"];claimedAt?:string;mode:import("../domain/lotteries").Mode;contest:number;numbers:number[];cost:number;date:string;drawDate?:string;extra?:string};
export type SharedItem={kind:Target["kind"];label:string;games:SharedGame[];totalShares:number|null;contributionMode?:import("../domain/poolDivision").DivisionMode|null};
export const INVITATIONS_CHANGED="cotanexo:invitations-changed";
const changed=()=>{if(typeof window!=="undefined")window.dispatchEvent(new Event(INVITATIONS_CHANGED));};
export async function listOwnedActiveInvites(userId:string){
 const rows:Invite[]=[];for(let offset=0;;offset+=500){const {data,error}=await supabase!.from("cotanexo_invitations").select("*").eq("owner_id",userId).in("status",["accepted","pending"]).order("id").range(offset,offset+499).abortSignal(AbortSignal.timeout(12000));if(error)throw error;rows.push(...(data as Invite[]));if(data.length<500)return rows;}
}
export async function listInvites(){
 const rows:Invite[]=[];
 for(let offset=0;;offset+=500){
  const {data,error}=await supabase!.from("cotanexo_invitations").select("*").order("updated_at",{ascending:false}).order("id").range(offset,offset+499).abortSignal(AbortSignal.timeout(12000));
  if(error)throw error;
  rows.push(...(data as Invite[]));if(data.length<500)return rows;
 }
}
export async function sendInvite(target:Target,email:string,nickname?:string,paid?:boolean){const {data,error}=await supabase!.rpc("cotanexo_send_invite",{p_kind:target.kind,p_item_id:target.id,p_email:email.trim(),...(paid===undefined?(nickname===undefined?{}:{p_nickname:nickname.trim()}):{p_nickname:nickname?.trim()??"",p_paid:paid})});if(error)throw error;if(data==="sent"||data==="already")changed();return data as string;}
export async function actInvite(id:string,action:"accept"|"decline"|"revoke"|"paid"|"unpaid"){const {data,error}=await supabase!.rpc("cotanexo_act_invite",{p_id:id,p_action:action});if(error||!data)throw error??Error("Invalid action");changed();}
export async function sharedItem(id:string){const {data,error}=await supabase!.rpc("cotanexo_shared_item",{p_id:id});if(error||!data)throw error??Error("Unavailable");return data as SharedItem;}

export async function listReceivedItems(){const {data,error}=await supabase!.rpc("cotanexo_received_items").abortSignal(AbortSignal.timeout(15000));if(error||!Array.isArray(data))throw error??Error("Invalid shared items");return data as import("../domain/sharedRecords").ReceivedItem[];}
