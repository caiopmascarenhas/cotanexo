import {gameSchema, type Game} from "./lotteries";
import type {Invite,SharedItem} from "../services/invitations";

export type ReceivedShare={invite:Invite;item:SharedItem;games:Game[]};
export type ReceivedGame={game:Game;invite:Invite;poolLabel?:string};
export type ReceivedItem={inviteId:string;item:SharedItem};

// A shared ticket is identified by its owner and permanent record ID, not its
// numbers, date or file. Two genuinely distinct wagers can have identical numbers.
export function receivedCatalog(userId:string|undefined,invites:Invite[],items:ReceivedItem[]){
 const accepted=new Map(invites.filter(i=>i.recipient_id===userId&&i.status==="accepted"&&i.owner_id!==userId).map(i=>[i.id,i]));
 const shares:ReceivedShare[]=[];
 const unique=new Map<string,ReceivedGame>();
 const seen=new Set<string>();
 for(const {inviteId,item} of items){
  const invite=accepted.get(inviteId);
  if(!invite||!item||item.kind!==invite.kind||seen.has(inviteId))continue;
  seen.add(inviteId);
  const games=new Map<string,Game>();
  for(const g of item.games){
   if(typeof g.id!=="string"||!g.id)throw Error("Missing shared record ID");
   const parsed=gameSchema.safeParse({id:"shared:"+JSON.stringify([invite.owner_id,g.id]),mode:g.mode,contest:g.contest,numbers:g.numbers,cost:g.cost,date:g.date,drawDate:g.drawDate??undefined,extra:g.extra??"",createdAt:g.createdAt??g.date,manual:g.manual??undefined,claimedAt:g.claimedAt??undefined,note:"",source:"manual"});
   if(!parsed.success)throw Error("Invalid shared record");
   const game=parsed.data;
   games.set(game.id,game);
   if(!unique.has(game.id)||invite.kind==="pool")unique.set(game.id,{game,invite,poolLabel:invite.kind==="pool"?item.label:undefined});
  }
  shares.push({invite,item,games:[...games.values()]});
 }
 return {shares,games:[...unique.values()]};
}
