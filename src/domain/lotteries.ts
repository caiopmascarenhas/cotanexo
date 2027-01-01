import {divisionModes,usesShares} from "./poolDivision";
import { isViradaContest } from "./megaVirada";
import { displayLocale, translate } from "../i18n/format";
import { z } from "zod";

export const modes = {
  megasena: {
    name: "Mega-Sena",
    min: 6,
    max: 20,
    range: 60,
    first: 1,
    base: 6,
    tiers: [6, 5, 4],
    color: "#18865f",
  },
  megadavirada: {
    name: "Mega da Virada", min: 6, max: 20, range: 60, first: 1,
    base: 6, tiers: [6, 5, 4], color: "#a67c19",
  },
  lotofacil: {
    name: "Lotofácil",
    min: 15,
    max: 20,
    range: 25,
    first: 1,
    base: 15,
    tiers: [15, 14, 13, 12, 11],
    color: "#8c479c",
  },
  quina: {
    name: "Quina",
    min: 5,
    max: 15,
    range: 80,
    first: 1,
    base: 5,
    tiers: [5, 4, 3, 2],
    color: "#465bb4",
  },
  lotomania: {
    name: "Lotomania",
    min: 50,
    max: 50,
    range: 99,
    first: 0,
    base: 50,
    tiers: [20, 19, 18, 17, 16, 15, 0],
    color: "#c77925",
  },
  timemania: {
    name: "Timemania",
    min: 10,
    max: 10,
    range: 80,
    first: 1,
    base: 10,
    tiers: [7, 6, 5, 4, 3],
    color: "#597c39",
  },
  duplasena: {
    name: "Dupla Sena",
    min: 6,
    max: 15,
    range: 50,
    first: 1,
    base: 6,
    tiers: [6, 5, 4, 3],
    color: "#ad4152",
  },
  federal: {
    name: "Federal",
    min: 1,
    max: 1,
    range: 99999,
    first: 0,
    base: 1,
    tiers: [],
    color: "#42649b",
  },
  loteca: {
    name: "Loteca",
    min: 14,
    max: 14,
    range: 3,
    first: 1,
    base: 14,
    tiers: [],
    color: "#b14e42",
  },
  diadesorte: {
    name: "Dia de Sorte",
    min: 7,
    max: 15,
    range: 31,
    first: 1,
    base: 7,
    tiers: [7, 6, 5, 4],
    color: "#a47126",
  },
  supersete: {
    name: "Super Sete",
    min: 7,
    max: 21,
    range: 9,
    first: 0,
    base: 7,
    tiers: [7, 6, 5, 4, 3],
    color: "#56885d",
  },
  maismilionaria: {
    name: "+Milionária",
    min: 6,
    max: 12,
    range: 50,
    first: 1,
    base: 6,
    tiers: [],
    color: "#34548d",
  },
} as const;
export type Mode = keyof typeof modes;
const schemaModes = Object.keys(modes) as [Mode, ...Mode[]];
export const displayModeKeys: readonly Mode[] = ["megasena","megadavirada","lotofacil","quina","lotomania","timemania","duplasena","federal","loteca","diadesorte","supersete","maismilionaria"];
export const modeKeys = schemaModes.filter(m => m !== "megadavirada") as [Mode, ...Mode[]];
export const displayMode = (mode: Mode, contest: number): Mode =>
  (mode === "megasena" || mode === "megadavirada") && isViradaContest(contest) ? "megadavirada" : contestMode(mode, contest);
export const contestMode = (mode: Mode, _contest: number): Mode =>
  mode === "megadavirada" ? "megasena" : mode;
export const manualGameParticipantSchema=z.object({id:z.string().min(1),name:z.string().trim().min(1).max(100),contributionPaid:z.boolean().default(false)});
export type ManualGameParticipant=z.infer<typeof manualGameParticipantSchema>;
export const newManualGameParticipant=():ManualGameParticipant=>({id:"manual:"+crypto.randomUUID(),name:"",contributionPaid:false});
export const gameSchema = z
  .object({
    id: z.string().min(1),
    mode: z.enum(schemaModes),
    contest: z.number().int().positive(),
    numbers: z.array(z.number().int()),
    cost: z.number().finite().nonnegative(),
    date: z.string(),
    drawDate: z.string().optional(),
    poolAllocation: z.object({
      totalShares:z.number().int().positive().max(1000000),
      participants:z.array(z.object({id:z.string(),name:z.string(),shares:z.number().int().positive(),contributionPaid:z.boolean(),contributionWeight:z.number().int().nonnegative().optional()})).max(500),
      contributionMode:z.enum(divisionModes).optional()
    }).optional(),
    manualParticipants:z.array(manualGameParticipantSchema).max(500).optional(),
    sourceFingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    sourceName: z.string().max(300).optional(),
    claimedAt: z.string().optional(),
    poolId: z.string().min(1).optional(),
    note: z.string().max(1000),
    extra: z.string().max(100),
    source: z.enum(["manual", "image", "pdf"]),
    createdAt: z.string(),
    manual: z
      .object({
        status: z.enum(["won", "lost"]),
        prize: z.number().nonnegative().nullable(),
      })
      .optional(),
  })
  .superRefine((g, ctx) => {
    if(g.manualParticipants&&new Set(g.manualParticipants.map(p=>p.id)).size!==g.manualParticipants.length)ctx.addIssue({code:"custom",path:["manualParticipants"],message:"Identificadores de participantes duplicados."});
    if(g.poolAllocation){
      const {participants,totalShares}=g.poolAllocation;
      if((usesShares(g.poolAllocation.contributionMode)&&participants.reduce((sum,p)=>sum+p.shares,0)>totalShares)||new Set(participants.map(p=>p.id)).size!==participants.length)
        ctx.addIssue({code:"custom",path:["poolAllocation"],message:"Cotas inválidas."});
    }
    const m = modes[g.mode];
    const positional = g.mode === "supersete" || g.mode === "loteca";
    const max = g.mode === "supersete" ? 7 : m.max;
    if (
      g.numbers.length < m.min ||
      g.numbers.length > max ||
      g.numbers.some((n) => n < m.first || n > m.range) ||
      (!positional && new Set(g.numbers).size !== g.numbers.length)
    )
      ctx.addIssue({
        code: "custom",
        path: ["numbers"],
        message: "Confira a quantidade de dezenas, os limites e as repetições.",
      });
  }).transform((g) => ({ ...g, mode: contestMode(g.mode, g.contest) }));
export type Game = z.infer<typeof gameSchema>;
export const drawSchema = z.object({
  mode: z.enum(schemaModes),
  contest: z.number().int().positive(),
  date: z.string(),
  numbers: z.array(z.number().int()).min(1),
  second: z.array(z.number().int()),
  prizes: z.array(
    z.object({
      description: z.string(),
      amount: z.number().nonnegative(),
      winners: z.number().nonnegative(),
    }),
  ),
  nextDate: z.string(),
  nextContest: z.number().int().positive().optional(),
  previousContest: z.number().int().positive().optional(),
  nextPrize: z.number().nonnegative(),
  accumulated: z.boolean(),
  extra: z.string(),
  source: z.enum(["caixa", "guidi", "manual"]),
  updatedAt: z.string(),
}).transform((d) => ({ ...d, mode: contestMode(d.mode, d.contest) }));
export type Draw = z.infer<typeof drawSchema>;
export const drawCounts: Partial<Record<Mode, number>> = {
  megasena: 6,
  megadavirada: 6,
  lotofacil: 15,
  quina: 5,
  lotomania: 20,
  duplasena: 6,
  timemania: 7,
  diadesorte: 7,
  supersete: 7,
  maismilionaria: 6,
};
export function isValidDraw(d: Draw): boolean {
  const m = modes[d.mode],
    count = drawCounts[d.mode];
  if (!count) return d.numbers.length > 0;
  return (
    d.numbers.length === count &&
    d.numbers.every((n) => n >= m.first && n <= m.range) &&
    (d.mode === "supersete" || new Set(d.numbers).size === d.numbers.length)
  );
}
/** Compare recorded numbers with the actual matching draw, regardless of
 * prize status or a manual assessment. Super Sete compares by column. */
export function gameMatchIndices(game:Pick<Game,"mode"|"contest"|"numbers">,draw?:Draw):number[]|null {
  if(!draw||key(game.mode,game.contest)!==key(draw.mode,draw.contest)||!isValidDraw(draw)||game.mode==="loteca")return null;
  return game.numbers.flatMap((n,i)=>(game.mode==="supersete"?n===draw.numbers[i]:draw.numbers.includes(n))?[i]:[]);
}
export const key = (mode: Mode, contest: number) => contestMode(mode, contest) + ":" + contest;
export const registeredCost=(games:readonly Game[])=>games.reduce((sum,g)=>sum+Math.round(g.cost*100),0)/100;
export const money = (n: number) =>
  n.toLocaleString(displayLocale(), { style: "currency", currency: "BRL" });
export const num = (n: number, mode?: Mode) =>
  String(n).padStart(mode === "federal" ? 5 : 2, "0");
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let out = 1;
  for (let i = 1; i <= k; i++) out = (out * (n - i + 1)) / i;
  return Math.round(out);
}
export function assess(game: Game, draw?: Draw) {
  if (game.manual)
    return {
      ...game.manual,
      hits: null,
      detail: "Conferência manual",
    } as const;
  if (!draw || contestMode(draw.mode, draw.contest) !== contestMode(game.mode, game.contest) || draw.contest !== game.contest)
    return {
      status: "pending",
      prize: null,
      hits: null,
      detail: "Aguardando resultado",
    } as const;
  if (!isValidDraw(draw))
    return {
      status: "review",
      prize: null,
      hits: null,
      detail: "Resultado incompleto ou inválido",
    } as const;
  const m = modes[game.mode];
  if (
    [
      "federal",
      "loteca",
      "maismilionaria",

    ].includes(game.mode)
  )
    return {
      status: "review",
      prize: null,
      hits: game.numbers.filter((n) => draw.numbers.includes(n)).length,
      detail: "Confira as regras adicionais e os rateios oficiais",
    } as const;
  if(game.mode==="duplasena"||game.mode==="timemania"||game.mode==="diadesorte")
    return assessAdditional(game,draw);
  const hits =
    game.mode === "supersete"
      ? game.numbers.filter((n, i) => n === draw.numbers[i]).length
      : game.numbers.filter((n) => draw.numbers.includes(n)).length;
  const tiers = m.tiers as readonly number[];
  const payouts = tiers
    .map((t) => ({
      t,
      count:
        game.mode === "lotomania" || game.mode === "supersete"
          ? hits === t
            ? 1
            : 0
          : choose(hits, t) * choose(game.numbers.length - hits, m.base - t),
    }))
    .filter((a) => a.count > 0);
  if (!payouts.length)
    return { status: "lost", prize: 0, hits, detail: "Sem premiação" } as const;
  let total = 0,
    unknown = false;
  for (const { t, count } of payouts) {
    const p = draw.prizes.find((p) =>
      new RegExp("^" + t + "\\s+(acerto|ponto)", "i").test(
        p.description.trim().replace(/^Faixa\s*\d+\s*[-:]\s*/i, ""),
      ),
    );
    if (!p || p.winners === 0 || p.amount <= 0) unknown = true;
    else total += p.amount * count;
  }
  return {
    status: "won",
    prize: unknown ? null : total,
    hits,
    detail: payouts.map((p) => p.count + "× " + p.t + " acertos").join(" · "),
  } as const;
}

function assessAdditional(game:Game,draw:Draw){
  const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  const hits=game.numbers.filter(n=>draw.numbers.includes(n)).length;
  const review=()=>({status:"review",prize:null,hits,detail:"Confira as regras adicionais e os rateios oficiais"} as const);
  const payouts:{count:number;prize:Draw["prizes"][number]|undefined;t:number}[]=[];
  const mode=modes[game.mode];
  const tiers=mode.tiers as readonly number[];
  const tierMatch=(p:Draw["prizes"][number],t:number)=>new RegExp("^"+t+"\\s+(acerto|ponto)","i").test(p.description.trim().replace(/^Faixa\s*\d+\s*[-:]\s*/i,""));
  function addTiers(match:number,drawIndex?:number){
    for(const t of tiers){
      const count=game.mode==="timemania"?Number(match===t):choose(match,t)*choose(game.numbers.length-match,mode.base-t);
      if(!count)continue;
      const prize=draw.prizes.find(p=>tierMatch(p,t)&&(drawIndex===undefined||new RegExp("\\b"+drawIndex+"\\s*[º°ªo]?\\s*sorteio","i").test(p.description)));
      payouts.push({count,prize,t});
    }
  }
  if(game.mode==="duplasena"){
    if(draw.second.length!==6||new Set(draw.second).size!==6||draw.second.some(n=>n<1||n>50))return review();
    addTiers(hits,1);addTiers(game.numbers.filter(n=>draw.second.includes(n)).length,2);
  }else{
    addTiers(hits);
    const extra=normalize(game.extra),result=normalize(draw.extra);
    const months=["janeiro","fevereiro","marco","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
    if(!extra||!result||(game.mode==="diadesorte"&&(!months.includes(extra)||!months.includes(result))))return review();
    if(extra===result){
      const prize=draw.prizes.find(p=>normalize(p.description).includes(game.mode==="diadesorte"?"mes da sorte":"time do coracao"));
      payouts.push({count:game.mode==="diadesorte"?choose(game.numbers.length,7):1,prize,t:0});
    }else if(game.mode==="timemania")return review(); // Free-text team names may differ from the official name.
  }
  if(!payouts.length)return {status:"lost",prize:0,hits,detail:"Sem premiação"} as const;
  const unknown=payouts.some(p=>!p.prize||p.prize.winners===0||p.prize.amount<=0);
  return {status:"won",prize:unknown?null:payouts.reduce((n,p)=>n+(p.prize?.amount??0)*p.count,0),hits,detail:"Conferência de faixas adicionais"} as const;
}

/** Render assessment details in the active language without changing cached domain data. */
export function translateAssessmentDetail(detail: string): string {
  return detail.split(" · ").map(part => {
    const match = part.match(/^(\d+)× (\d+) acertos$/);
    return match ? translate("{{count}}× {{hits}} acertos", { count: Number(match[1]), hits: Number(match[2]) }) : translate(part);
  }).join(" · ");
}
