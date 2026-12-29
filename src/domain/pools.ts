import { translate } from "../i18n/format";
import { z } from "zod";
import {divisionModes,usesShares,isCustom,type DivisionMode} from "./poolDivision";
import { assess, key, isValidDraw, contestMode, type Draw, type Game } from "./lotteries";

const sharesSchema = z.number().int().positive().max(1000000);
export const participantSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(100),
  shares: sharesSchema,
  contributionPaid: z.boolean().default(false),
  contributionWeight: z.number().int().nonnegative().max(100000000000).optional(),
});
export const poolSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1).max(120),
    totalShares: sharesSchema,
    contributionMode: z.enum(divisionModes).optional(),
    equalContributionCents: z.number().int().nonnegative().max(100000000000).optional(),
    participants: z.array(participantSchema).max(500),
    note: z.string().max(1000),
    agreement: z.string().max(5000).optional(),
    transactions:z.array(z.object({id:z.string(),participantId:z.string(),participantName:z.string(),contestKey:z.string().max(100).optional(),kind:z.enum(["contribution","payout"]),amountCents:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),date:z.string(),note:z.string().max(500)})).max(10000).optional(),
    createdAt: z.string(),
  })
  .superRefine((pool, ctx) => {
    if (usesShares(pool.contributionMode) && pool.participants.reduce((s, p) => s + p.shares, 0) > pool.totalShares)
      ctx.addIssue({
        code: "custom",
        path: ["participants"],
        message: "As cotas dos participantes ultrapassam o total do bolão.",
      });
    if (
      new Set(pool.participants.map((p) => p.id)).size !==
      pool.participants.length
    )
      ctx.addIssue({
        code: "custom",
        path: ["participants"],
        message: "Identificadores de participantes duplicados.",
      });
  });
export type Participant = z.infer<typeof participantSchema>;
export type Pool = z.infer<typeof poolSchema>;

// Manual participants have no account or invitation relationship. Their ID is
// stable across edits, backups and synchronization.
export const newManualParticipant=(name=""):Participant=>({id:"manual:"+crypto.randomUUID(),name,shares:1,contributionPaid:false});
export const isManualParticipant=(p:Pick<Participant,"id">)=>p.id.startsWith("manual:");

// The numeric share fields remain in the persisted contract for older backups
// and invitation RPCs. In non-share modes they are internal placeholders.
export function divisionFields(mode:DivisionMode,totalShares:number,participants:Participant[]){
 const normalized=participants.map(p=>({...p,shares:usesShares(mode)?p.shares:1,contributionWeight:isCustom(mode)?p.contributionWeight:undefined}));
 return {contributionMode:mode,totalShares:usesShares(mode)?totalShares:Math.max(1,normalized.length),participants:normalized};
}
// The agreed contribution is a budget, not a new ticket cost. Legacy equal
// pools without a stored amount get a suggestion from the existing expense.
export function suggestedEqualContribution(pool:Pick<Pool,"id"|"participants"|"contributionMode"|"equalContributionCents">,games:readonly Game[]):number|undefined{
 if(pool.contributionMode!=="equal_split")return undefined;
 if(pool.equalContributionCents!==undefined)return pool.equalContributionCents;
 if(!pool.participants.length)return undefined;
 const cost=games.filter(g=>g.poolId===pool.id).reduce((sum,g)=>sum+cents(g.cost),0);
 return cost>0?Math.min(100000000000,Math.round(cost/pool.participants.length)):undefined;
}
export function preserveEqualContribution(previous:Pool|undefined,next:Pool,games:readonly Game[]):Pool{
 if(next.contributionMode!=="equal_split"){const {equalContributionCents:_,...rest}=next;return rest;}
 if(next.equalContributionCents!==undefined||previous?.contributionMode!=="equal_split")return next;
 const fixed=suggestedEqualContribution(previous,games);
 return fixed===undefined?next:{...next,equalContributionCents:fixed};
}
export function divisionPercent(pool:Pick<Pool,"totalShares"|"participants"|"contributionMode">,p:Participant){
 const mode=pool.contributionMode;
 if(mode==="equal_split")return pool.participants.length?100/pool.participants.length:0;
 if(mode==="custom_split"){
  const total=pool.participants.reduce((sum,m)=>sum+(m.contributionWeight??0),0);
  return total?100*(p.contributionWeight??0)/total:0;
 }
 return 100*p.shares/pool.totalShares;
}

// Rateio follows the live roster until the result is known. Once drawn or
// manually confirmed, keep the allocation agreed before the roster changed.
export function allocationShape(pool:Pool){
 return JSON.stringify([usesShares(pool.contributionMode)?pool.totalShares:null,pool.contributionMode??"shares",pool.participants.map(p=>[p.id,p.shares,p.contributionWeight??null])]);
}
export function allocationLocked(game:Game,draws:Record<string,Draw>){
 const draw=draws[key(game.mode,game.contest)];
 return !!(game.manual||game.claimedAt||draw&&contestMode(draw.mode,draw.contest)===contestMode(game.mode,game.contest)&&draw.contest===game.contest&&isValidDraw(draw));
}
export function reconcilePoolAllocation(game:Game,old:Pool,draws:Record<string,Draw>):Game{
 if(allocationLocked(game,draws)){
  return game.poolAllocation?game:{...game,poolAllocation:{totalShares:old.totalShares,participants:old.participants.map(p=>({...p})),contributionMode:old.contributionMode}};
 }
 const {poolAllocation:_,...live}=game;
 return live;
}

export const cents = (amount: number) => Math.round(amount * 100);
export function allocateCents(
  total: number,
  totalShares: number,
  participants: Participant[],
) {
  if (
    !Number.isSafeInteger(total) ||
    total < 0 ||
    !Number.isInteger(totalShares) ||
    totalShares < 1
  )
    throw Error(translate("Valor ou cotas inválidos."));
  const assigned = participants.reduce((s, p) => s + p.shares, 0);
  if (
    assigned > totalShares ||
    participants.some((p) => !Number.isInteger(p.shares) || p.shares < 1)
  )
    throw Error(translate("Cotas inválidas."));
  const groups = [
    ...participants.map((p) => ({ id: p.id, shares: p.shares })),
    ...(assigned < totalShares
      ? [{ id: null, shares: totalShares - assigned }]
      : []),
  ];
  const divisor = BigInt(totalShares);
  const allocations = groups.map((g, index) => {
    const product = BigInt(total) * BigInt(g.shares);
    return {
      ...g,
      index,
      amount: Number(product / divisor),
      remainder: product % divisor,
    };
  });
  const remaining = total - allocations.reduce((s, p) => s + p.amount, 0);
  const order = [...allocations].sort((a, b) =>
    a.remainder === b.remainder
      ? a.index - b.index
      : a.remainder > b.remainder
        ? -1
        : 1,
  );
  order.slice(0, remaining).forEach((p) => p.amount++);
  return {
    byParticipant: Object.fromEntries(
      allocations.filter((p) => p.id !== null).map((p) => [p.id!, p.amount]),
    ) as Record<string, number>,
    unassigned: allocations.find((p) => p.id === null)?.amount ?? 0,
  };
}

export function summarizePool(
  pool: Pool,
  games: Game[],
  draws: Record<string, Draw>,
) {
  const linked = games.filter((g) => g.poolId === pool.id);
  const assessments = linked.map((g) => ({
    game: g,
    result: assess(g, draws[key(g.mode, g.contest)]),
  }));
  const totalCost = linked.reduce((s, g) => s + cents(g.cost), 0);
  const knownPrize = assessments.reduce(
    (s, { result }) =>
      s +
      (result.status === "won" && result.prize !== null
        ? cents(result.prize)
        : 0),
    0,
  );
  const open = assessments.filter(
    ({ result }) =>
      result.status === "pending" ||
      result.status === "review" ||
      (result.status === "won" && result.prize === null),
  ).length;
  const completed = linked.length > 0 && open === 0;
  const shareBased=usesShares(pool.contributionMode);
  const assigned = shareBased?pool.participants.reduce((s,p)=>s+p.shares,0):pool.participants.length;
  const groups=new Map<string,{allocation:NonNullable<Game["poolAllocation"]>;cost:number;prize:number}>();
  for(const {game,result} of assessments){
    const allocation=game.poolAllocation??{totalShares:pool.totalShares,participants:pool.participants,contributionMode:pool.contributionMode};
    // The same roster can be shared by several games; allocate in cents once per roster.
    const id=JSON.stringify(allocation);
    const group=groups.get(id)??{allocation,cost:0,prize:0};
    group.cost+=cents(game.cost);
    if(result.status==="won"&&result.prize!==null)group.prize+=cents(result.prize);
    groups.set(id,group);
  }
  const contribution={byParticipant:{} as Record<string,number>,unassigned:0};
  const payout={byParticipant:{} as Record<string,number>,unassigned:0};
  const merge=(target:typeof contribution,next:typeof contribution)=>{
    for(const [id,value] of Object.entries(next.byParticipant))target.byParticipant[id]=(target.byParticipant[id]??0)+value;
    target.unassigned+=next.unassigned;
  };
  const historical=new Map(pool.participants.map(p=>[p.id,p]));
  for(const {allocation,cost,prize} of groups.values()){
    const p=allocation.participants,s=allocation.totalShares;
    p.forEach(m=>{if(!historical.has(m.id))historical.set(m.id,m);});
    const allAssigned=p.reduce((sum,m)=>sum+m.shares,0)===s;
    const weights=p.map(m=>({...m,shares:m.contributionWeight??0})).filter(m=>m.shares>0);
    const weightTotal=weights.reduce((sum,m)=>sum+m.shares,0);
    if(allocation.contributionMode==="equal_split"||allocation.contributionMode==="custom_split"){
      const weighted=allocation.contributionMode==="equal_split"?p.map(m=>({...m,shares:1})):weights;
      const divisor=weighted.reduce((sum,m)=>sum+m.shares,0);
      const split=(amount:number)=>divisor?allocateCents(amount,divisor,weighted):{byParticipant:{},unassigned:amount};
      merge(payout,split(prize));merge(contribution,split(cost));
      continue;
    }
    merge(payout,allocateCents(prize,s,p));
    merge(contribution,allocation.contributionMode==="custom"&&allAssigned&&weightTotal>0
      ?allocateCents(cost,weightTotal,weights)
      :allocation.contributionMode==="equal"&&allAssigned&&p.length
      ?allocateCents(cost,p.length,p.map(m=>({...m,shares:1})))
      :allocateCents(cost,s,p));
  }
  // Historical expense/prize allocations are never overwritten by a budget
  // change. For active members, agreed amounts are fixed independently.
  const fixedBudget=pool.contributionMode==="equal_split"||pool.contributionMode==="custom_split";
  const agreedByParticipant={...contribution.byParticipant};
  if(fixedBudget){
    const equal=suggestedEqualContribution(pool,linked);
    for(const p of pool.participants){
      agreedByParticipant[p.id]=pool.contributionMode==="equal_split"?equal??0:p.contributionWeight??0;
    }
  }
  const agreedTotal=Object.values(agreedByParticipant).reduce((sum,value)=>sum+value,0);
  return {linked,assessments,totalCost,knownPrize,open,completed,assigned,unassignedShares:shareBased?pool.totalShares-assigned:0,payout,contribution,agreedByParticipant,agreedTotal,fundingBalance:agreedTotal-totalCost,fixedBudget,historicalParticipants:[...historical.values()]};
}
