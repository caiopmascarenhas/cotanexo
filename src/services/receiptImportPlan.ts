import type {Game} from "../domain/lotteries";
import {gameSignature} from "../domain/importIdentity";
import type {ReceiptReview, ReviewStatus} from "./receiptBatch";

// Reuse the actual saved IDs, rather than creating new games for rows
// already recognized in the same receipt. No existing pool is overwritten.
export function planReceiptImport(
  items: readonly ReceiptReview[],
  completed: Readonly<Record<string,ReviewStatus>>,
  staged: readonly Game[],
  games: readonly Game[],
  initialPoolId?: string,
) {
  const byId=new Map(games.map(game=>[game.id,game]));
  const files=items.filter(item=>item.status==="registered" || item.status==="ready" && completed[item.id]==="saved");
  const toLink:Game[]=[], already:Game[]=[], otherPool:Game[]=[], unavailable:string[]=[];
  const seen=new Set<string>();
  for(const item of files){
    if(item.status==="error")continue;
    const related=staged.filter(game=>item.fingerprint && game.sourceFingerprint===item.fingerprint);
    const poolId=initialPoolId??(related.length>0&&related.every(game=>game.poolId===related[0].poolId)?related[0].poolId:undefined);
    for(const match of item.matches??[]){
      if(seen.has(match.id))continue;
      seen.add(match.id);
      const game=byId.get(match.id);
      if(!game||game.sourceFingerprint!==match.fingerprint||gameSignature({...game,extra:""})!==match.signature){
        unavailable.push(match.id);continue;
      }
      if(!poolId||game.poolId===poolId){already.push(game);continue;}
      if(game.poolId){otherPool.push(game);continue;}
      const {poolAllocation:_,...current}=game;
      toLink.push({...current,poolId});
    }
  }
  const addedValue=[...staged,...toLink].reduce((sum,g)=>sum+Math.round(g.cost*100),0)/100;
  return {files,toLink,already,otherPool,unavailable,addedValue};
}

export function groupGameReceipts(games:readonly Game[]){
  const groups=new Map<string,{fingerprint:string;name:string;games:Game[]}>();
  for(const game of games){
    if(!game.sourceFingerprint)continue;
    const group=groups.get(game.sourceFingerprint);
    if(group)group.games.push(game);
    else groups.set(game.sourceFingerprint,{fingerprint:game.sourceFingerprint,name:game.sourceName||"",games:[game]});
  }
  return [...groups.values()];
}
