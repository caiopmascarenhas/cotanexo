import {z} from "zod";
import {supabase} from "./supabase";
import {notifyInboxChanged} from "./inbox";

const friendSchema=z.object({
  id:z.string().uuid(),
  email:z.string().min(1),
  nickname:z.string().min(1),
  status:z.enum(["accepted","pending","unregistered","declined"]),
  incoming:z.boolean(),
});
export type Friend=z.infer<typeof friendSchema>;
export const parseFriends=(data:unknown):Friend[]=>z.array(friendSchema).parse(data);
export const canSelectFriend=(friend:Friend)=>friend.status==="accepted";

export async function listFriends(){
  const {data,error}=await supabase!.rpc("cotanexo_list_friends").abortSignal(AbortSignal.timeout(12000));
  if(error)throw error;
  return parseFriends(data);
}
export async function addFriend(email:string,nickname:string){
  const {data,error}=await supabase!.rpc("cotanexo_add_friend",{p_email:email.trim(),p_nickname:nickname.trim()});
  if(error)throw error;
  const id=z.string().uuid().parse(data);notifyInboxChanged();return id;
}
export async function respondFriend(id:string,accept:boolean){
  const {data,error}=await supabase!.rpc("cotanexo_respond_friend",{p_id:id,p_accept:accept});
  if(error||data!==true)throw error??Error("Friend request unavailable");
  notifyInboxChanged();
}
export async function removeFriend(id:string){
  const {data,error}=await supabase!.rpc("cotanexo_remove_friend",{p_id:id});
  if(error||data!==true)throw error??Error("Friend unavailable");
  notifyInboxChanged();
}
