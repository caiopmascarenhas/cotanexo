import {supabase} from "./supabase";
export type Friend={id:string;email:string;nickname:string;status:"accepted"|"pending"|"unregistered"|"declined";incoming:boolean};
export async function listFriends(){const {data,error}=await supabase!.rpc("cotanexo_list_friends");if(error)throw error;return data as Friend[];}
export async function addFriend(email:string,nickname:string){const {error}=await supabase!.rpc("cotanexo_add_friend",{p_email:email.trim(),p_nickname:nickname.trim()});if(error)throw error;}
export async function respondFriend(id:string,accept:boolean){const {error}=await supabase!.rpc("cotanexo_respond_friend",{p_id:id,p_accept:accept});if(error)throw error;}
