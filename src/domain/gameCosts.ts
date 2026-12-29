import type { Game } from "./lotteries";

export type CostMode = "unit" | "total" | "individual";
export function parseCostCents(value: string): number | undefined {
  const input = value.trim();
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(input)) return undefined;
  const [whole, decimal = ""] = input.split(/[,.]/);
  const cents = Number(whole) * 100 + Number(decimal.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= 1_000_000_000_000 ? cents : undefined;
}
export function planGameCosts(games: readonly Game[], mode: CostMode, value: string, individual: Record<string,string>) {
  if (!games.length) return undefined;
  const amount = parseCostCents(value);
  const costs = games.map((game,index) => {
    const cents = mode === "individual" ? parseCostCents(individual[game.id] ?? "") :
      amount === undefined ? undefined : mode === "unit" ? amount :
      Math.floor(amount / games.length) + (index < amount % games.length ? 1 : 0);
    return {id:game.id,cents};
  });
  if(costs.some(c=>c.cents===undefined)||!Number.isSafeInteger(costs.reduce((n,c)=>n+(c.cents??0),0)))return undefined;
  return costs as {id:string;cents:number}[];
}
// Preserve current metadata, and never overwrite a game moved/deleted or edited
// in a different session. Matching the intended price supports sync retries.
export function applyGameCosts(poolId:string, original:readonly Game[], latest:readonly Game[], plan:readonly {id:string;cents:number}[]) {
  const current=latest.filter(g=>g.poolId===poolId);
  if(current.length!==original.length||original.some(g=>!current.some(c=>c.id===g.id)))return undefined;
  const changed:Game[]=[];
  for(const {id,cents} of plan){
    const before=original.find(g=>g.id===id),game=current.find(g=>g.id===id);
    if(!before||!game||(![Math.round(before.cost*100),cents].includes(Math.round(game.cost*100))))return undefined;
    if(game.cost!==cents/100)changed.push({...game,cost:cents/100});
  }
  return changed;
}
