import type {Game} from "../domain/lotteries";
import {canonical} from "./vaultMerge";

export type PoolGameRemovalConfirmation={games:Game[];all:boolean};

// Restrict deletion to the exact games reviewed in the confirmation. A move
// to another pool, new game in a select-all operation or concurrent edit
// requires another review. Missing games are acceptable only on a retry
// after this operation has already attempted the deletion.
export function planPoolGameRemoval(poolId:string,confirmation:PoolGameRemovalConfirmation,latest:readonly Game[],attempted=false):string[]|null{
 const selected=new Map(confirmation.games.map(g=>[g.id,g]));
 if(!selected.size||selected.size!==confirmation.games.length||confirmation.games.some(g=>g.poolId!==poolId))return null;
 if(confirmation.all&&latest.some(g=>g.poolId===poolId&&!selected.has(g.id)))return null;
 const current=new Map(latest.map(g=>[g.id,g]));
 const ids:string[]=[];
 for(const [id,original] of selected){
  const game=current.get(id);
  if(!game){if(attempted)continue;return null;}
  if(game.poolId!==poolId||canonical(game)!==canonical(original))return null;
  ids.push(id);
 }
 return ids;
}
