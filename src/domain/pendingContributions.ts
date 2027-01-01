import {summarizePool,type Pool} from "./pools";
import type {Draw,Game} from "./lotteries";

export type PendingContribution={participantId:string;name:string;owedCents:number};
export type PendingPool={poolId:string;poolName:string;members:PendingContribution[]};
export type PendingPoolFocus={poolId:string;participantId?:string};

// Use the same outstanding-balance rule for the overview, direct navigation
// and participant highlight. Recorded partial payments reduce the balance.
export function pendingContributions(pool:Pool,summary:ReturnType<typeof summarizePool>):PendingContribution[]{
 const recorded=new Map<string,number>();
 for(const e of pool.transactions??[]){
  if(e.kind==="contribution")recorded.set(e.participantId,(recorded.get(e.participantId)??0)+e.amountCents);
 }
 return summary.historicalParticipants.flatMap(p=>{
  const owed=p.contributionPaid?0:Math.max(0,(summary.agreedByParticipant[p.id]??0)-(recorded.get(p.id)??0));
  return owed>0?[{participantId:p.id,name:p.name,owedCents:owed}]:[];
 });
}
export function pendingPools(pools:Pool[],games:Game[],draws:Record<string,Draw>):PendingPool[]{
 return pools.flatMap(pool=>{
  const members=pendingContributions(pool,summarizePool(pool,games,draws));
  return members.length?[{poolId:pool.id,poolName:pool.name,members}]:[];
 });
}
export function pendingPoolDestination(groups:PendingPool[]):PendingPoolFocus|undefined{
 return groups.length===1?{poolId:groups[0].poolId,participantId:groups[0].members[0]?.participantId}:undefined;
}
