import { assess, key, contestMode,type Draw,type Game,type Mode } from "./lotteries";
import { knownContestDate,toDateInput } from "./contests";
import { todayInBrazil } from "./megaVirada";

export type DrawTarget={mode:Mode;contest:number};
export function pendingTargets(games:Game[],draws:Record<string,Draw>,today=todayInBrazil(),includeUnknown=false):DrawTarget[]{
  const latest=new Map<Mode,number>();
  for(const d of Object.values(draws))if(d.source!=="manual")latest.set(d.mode,Math.max(latest.get(d.mode)??0,d.contest));
  const list=new Map<string,DrawTarget>();
  for(const g of games){
    const mode=contestMode(g.mode,g.contest),id=key(mode,g.contest),draw=draws[id],a=assess(g,draw);
    if(g.manual||a.status==="lost"||(a.status==="won"&&a.prize!==null))continue;
    // Other modalities need manual validation; an existing complete draw is not worth querying repeatedly.
    if(a.status==="review"&&draw&&draw.source!=="manual")continue;
    const date=toDateInput(draw?.date)||knownContestDate(mode,g.contest)||toDateInput(g.drawDate);
    if(date&&date>today)continue;
    if(!date&&!includeUnknown&&g.contest>(latest.get(mode)??0))continue;
    list.set(id,{mode,contest:g.contest});
  }
  return [...list.values()];
}
export function claimDeadline(drawDate?:string):string|undefined{
  const date=toDateInput(drawDate);if(!date)return;
  const end=new Date(date+"T00:00:00Z");end.setUTCDate(end.getUTCDate()+90);
  return end.toISOString().slice(0,10);
}

// An item can still need manual confirmation even if there is no API request
// to make (a future draw, an incomplete prize or a manual-review modality).
export function needsGameReview(a:ReturnType<typeof assess>){
  return a.status==="pending"||a.status==="review"||(a.status==="won"&&a.prize===null);
}
