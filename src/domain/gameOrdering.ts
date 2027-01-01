import {gameMatchIndices,key,type Draw,type Game} from "./lotteries";

type OrderableGame=Pick<Game,"mode"|"contest"|"numbers">&Partial<Pick<Game,"createdAt"|"date">>;

/** Sort the entire list before pagination, independently of prize status.
 * A verified zero-match draw is different from a result not yet available. */
export function orderGamesByHits<T>(items:readonly T[],draws:Record<string,Draw>,getGame:(item:T)=>OrderableGame):T[]{
 return items.map((item,index)=>{
  const game=getGame(item);
  const hits=gameMatchIndices(game,draws[key(game.mode,game.contest)])?.length??-1;
  return {item,index,hits,createdAt:game.createdAt??game.date??""};
 }).sort((a,b)=>b.hits-a.hits||b.createdAt.localeCompare(a.createdAt)||a.index-b.index).map(r=>r.item);
}
