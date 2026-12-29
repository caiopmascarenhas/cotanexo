import type {User} from "@supabase/supabase-js";
import type {Snapshot} from "../features/vault";

export const normalizeNickname=(value:unknown)=>typeof value==="string"?value.trim().slice(0,100):"";
export const accountNickname=(user?:Pick<User,"user_metadata">)=>normalizeNickname(user?.user_metadata?.nickname)||normalizeNickname(user?.user_metadata?.name);
export const accountDisplayName=(user:Pick<User,"user_metadata">|undefined,fallback:string)=>accountNickname(user)||fallback;

// Match only the explicit organizer identity; a guest with the same name
// is not the account owner. Rename labels without altering any agreements.
export function profileNameChanges(snapshot:Snapshot,userId:string,nickname:string):Snapshot {
 const id="owner:"+userId,name=normalizeNickname(nickname);
 if(!name)return {version:1,games:[],pools:[],draws:[]};
 const needs=(p:{id:string;name:string})=>p.id===id&&p.name!==name;
 const renamed=<T extends {id:string;name:string}>(p:T):T=>needs(p)?{...p,name}:p;
 const pools=snapshot.pools.flatMap(pool=>{
  const changed=pool.participants.some(needs)||pool.transactions?.some(t=>t.participantId===id&&t.participantName!==name);
  return changed?[{...pool,participants:pool.participants.map(renamed),transactions:pool.transactions?.map(t=>t.participantId===id?{...t,participantName:name}:t)}]:[];
 });
 const games=snapshot.games.flatMap(game=>{
  if(!game.poolAllocation?.participants.some(needs)&&!game.manualParticipants?.some(needs))return [];
  return [{...game,poolAllocation:game.poolAllocation?{...game.poolAllocation,participants:game.poolAllocation.participants.map(renamed)}:undefined,manualParticipants:game.manualParticipants?.map(renamed)}];
 });
 return {version:1,games,pools,draws:[]};
}
