import { describe, it, expect } from "vitest";
import { allocateCents, divisionFields, divisionPercent, isManualParticipant,newManualParticipant,poolSchema, preserveEqualContribution,summarizePool, type Pool } from "./pools";
import type { Game, Draw } from "./lotteries";
const a = { id: "a", name: "A", shares: 2, contributionPaid: false };
const b = { id: "b", name: "B", shares: 1, contributionPaid: false };
const pool: Pool = {
  id: "pool",
  name: "Grupo",
  totalShares: 4,
  participants: [a, b],
  note: "",
  createdAt: "2026-12-24",
};
const game: Game = {
  id: "g",
  poolId: pool.id,
  mode: "megasena",
  contest: 1,
  numbers: [1, 2, 3, 4, 5, 6],
  date: "2026-12-24",
  createdAt: "2026-12-24",
  cost: 12,
  source: "manual",
  note: "",
  extra: "",
};
const draw: Draw = {
  mode: "megasena",
  contest: 1,
  date: "24/12/2026",
  numbers: [1, 2, 3, 4, 19, 20],
  second: [],
  prizes: [{ description: "4 acertos", amount: 100, winners: 3 }],
  nextDate: "",
  nextPrize: 0,
  accumulated: false,
  extra: "",
  source: "caixa",
  updatedAt: "2026-12-24",
};
describe("rateio de bolão", () => {
  it("divide proporcionalmente e reserva cotas não atribuídas", () =>
    expect(allocateCents(10000, 4, [a, b])).toEqual({
      byParticipant: { a: 5000, b: 2500 },
      unassigned: 2500,
    }));
  it("distribui diferença de centavos sem perder valor", () => {
    const x = allocateCents(100, 3, [{ ...a, shares: 1 }, b]);
    expect(x.byParticipant.a + x.byParticipant.b + x.unassigned).toBe(100);
    expect(x.byParticipant.a).toBe(34);
  });
  it("não redistribui cotas ausentes", () =>
    expect(allocateCents(10000, 4, []).unassigned).toBe(10000));
  it("rejeita cotas acima do total", () =>
    expect(poolSchema.safeParse({ ...pool, totalShares: 2 }).success).toBe(
      false,
    ));
  it("usa rateio da API no prêmio do grupo e calcula contribuição", () => {
    const s = summarizePool(pool, [game], { "megasena:1": draw });
    expect(s).toMatchObject({
      totalCost: 1200,
      knownPrize: 10000,
      completed: true,
      unassignedShares: 1,
      payout: { byParticipant: { a: 5000, b: 2500 }, unassigned: 2500 },
      contribution: { byParticipant: { a: 600, b: 300 }, unassigned: 300 },
    });
  });
  it("divide contribuições igualmente sem alterar o rateio por cota", () => {
    const s = summarizePool({...pool,totalShares:3,contributionMode:"equal"},[game],{"megasena:1":draw});
    expect(s.contribution.byParticipant).toEqual({a:600,b:600});
    expect(s.payout.byParticipant).toEqual({a:6667,b:3333});
  });
  it("uses custom contributions independently of prize shares", () => {
    const s = summarizePool({...pool,totalShares:3,contributionMode:"custom",participants:[{...a,contributionWeight:400},{...b,contributionWeight:800}]},[game],{"megasena:1":draw});
    expect(s.contribution.byParticipant).toEqual({a:400,b:800});
    expect(s.payout.byParticipant).toEqual({a:6667,b:3333});
  });
  it("mantém rateio parcial se algum resultado ainda não estiver disponível", () => {
    const s = summarizePool(pool, [game, { ...game, id: "g2", contest: 2 }], {
      "megasena:1": draw,
    });
    expect(s).toMatchObject({ completed: false, knownPrize: 10000, open: 1 });
  });
  it("não estima valores quando o rateio oficial está ausente", () =>
    expect(
      summarizePool(pool, [game], { "megasena:1": { ...draw, prizes: [] } }),
    ).toMatchObject({ completed: false, knownPrize: 0, open: 1 }));
  it("não inclui jogo de outro bolão", () =>
    expect(
      summarizePool(pool, [{ ...game, poolId: "other" }], {
        "megasena:1": draw,
      }),
    ).toMatchObject({ linked: [], knownPrize: 0, completed: false }));
});

describe("divisão unificada do custo e do prêmio",()=>{
 const draws={"megasena:1":draw};
 it("divide igualmente sem usar cotas digitadas ou reservadas",()=>{
  const equal={...pool,...divisionFields("equal_split",999,[a,b])};
  expect(equal.totalShares).toBe(2);
  expect(equal.participants.map(p=>p.shares)).toEqual([1,1]);
  const s=summarizePool(equal,[game],draws);
  expect(s.contribution.byParticipant).toEqual({a:600,b:600});
  expect(s.payout.byParticipant).toEqual({a:5000,b:5000});
  expect(s.unassignedShares).toBe(0);
  expect(divisionPercent(equal,a)).toBe(50);
 });
 it("divide custo e prêmio pelos mesmos valores de referência",()=>{
  const custom={...pool,...divisionFields("custom_split",0,[{...a,contributionWeight:400},{...b,contributionWeight:800}])};
  expect(poolSchema.safeParse(custom).success).toBe(true);
  const s=summarizePool(custom,[game],draws);
  expect(s.contribution.byParticipant).toEqual({a:400,b:800});
  expect(s.payout.byParticipant).toEqual({a:3333,b:6667});
  expect(divisionPercent(custom,custom.participants[1])).toBeCloseTo(66.67,2);
 });
 it("não divide entre pessoas não registradas nem inventa participantes",()=>{
  const empty={...pool,...divisionFields("equal_split",0,[])};
  const s=summarizePool(empty,[game],draws);
  expect(s.contribution).toEqual({byParticipant:{},unassigned:1200});
  expect(s.payout).toEqual({byParticipant:{},unassigned:10000});
 });
 it("não perde históricos de outros formatos após alteração da divisão",()=>{
  const historical={...game,poolAllocation:{totalShares:4,participants:[a,b]}};
  const equal={...pool,...divisionFields("equal_split",0,[a,b])};
  const s=summarizePool(equal,[historical,{...game,id:"new"}],draws);
  expect(s.contribution).toEqual({byParticipant:{a:1200,b:900},unassigned:300});
  expect(s.payout).toEqual({byParticipant:{a:10000,b:7500},unassigned:2500});
 });
 it("preserva o custo e o prêmio sem pesos positivos depois de uma remoção",()=>{
  const custom={...pool,...divisionFields("custom_split",0,[{...a,contributionWeight:0}])};
  const s=summarizePool(custom,[game],draws);
  expect(s.contribution.unassigned).toBe(1200);
  expect(s.payout.unassigned).toBe(10000);
 });
});

describe("participantes sem conta",()=>{
 it("gera IDs distintos e persistentes sem e-mail ou convite",()=>{
  const first=newManualParticipant("  Ana  "),second=newManualParticipant("João");
  expect(isManualParticipant(first)).toBe(true);
  expect(first.id).not.toBe(second.id);
  expect(first).not.toHaveProperty("email");
  expect(poolSchema.parse({...pool,...divisionFields("equal_split",0,[first,second])}).participants[0]).toEqual({...first,name:"Ana"});
  expect(poolSchema.safeParse({...pool,...divisionFields("equal_split",0,[newManualParticipant(" ")])}).success).toBe(false);
 });
 it("inclui pessoas sem conta no mesmo cálculo e registra seus pagamentos",()=>{
  const manual={...newManualParticipant("Ana"),contributionPaid:true};
  const saved=poolSchema.parse({...pool,...divisionFields("equal_split",0,[a,manual])});
  const s=summarizePool(saved,[game],{"megasena:1":draw});
  expect(s.contribution.byParticipant[manual.id]).toBe(600);
  expect(s.payout.byParticipant[manual.id]).toBe(5000);
  expect(s.historicalParticipants.find(p=>p.id===manual.id)?.contributionPaid).toBe(true);
 });
});

describe("orçamento combinado separado do custo dos jogos",()=>{
 const roster=Array.from({length:6},(_,i)=>({id:"person-"+i,name:"Pessoa "+i,shares:1,contributionPaid:i<6}));
 const original={...pool,...divisionFields("equal_split",0,roster)};
 const ticket={...game,cost:720};
 it("mantém R$120 para sete pessoas sem inventar R$120 em jogos",()=>{
  const seventh={id:"new",name:"Novo",shares:1,contributionPaid:false};
  const next=preserveEqualContribution(original,{...original,...divisionFields("equal_split",0,[...roster,seventh])},[ticket]);
  const s=summarizePool(next,[ticket],{});
  expect(next.equalContributionCents).toBe(12000);
  expect(Object.values(s.agreedByParticipant)).toEqual(Array(7).fill(12000));
  expect(s.agreedTotal).toBe(84000);
  expect(s.totalCost).toBe(72000);
  expect(s.fundingBalance).toBe(12000);
  expect(next.participants[0].contributionPaid).toBe(true);
  const removed=preserveEqualContribution(next,{...next,...divisionFields("equal_split",0,roster)},[ticket]);
  expect(summarizePool(removed,[ticket],{}).agreedTotal).toBe(72000);
 });
 it("permite definir valores igualitários antes dos jogos e não muda quando custos são editados",()=>{
  const fixed={...original,equalContributionCents:12000};
  expect(summarizePool(fixed,[],{}).agreedTotal).toBe(72000);
  expect(summarizePool(fixed,[{...ticket,cost:600}],{}).agreedTotal).toBe(72000);
 });
 it("preserva valores personalizados fixos mesmo quando a soma não corresponde ao custo",()=>{
  const fixed={...pool,...divisionFields("custom_split",0,[{...a,contributionWeight:12000},{...b,contributionWeight:5000}])};
  const s=summarizePool(fixed,[{...game,cost:100}],{"megasena:1":draw});
  expect(s.agreedByParticipant).toEqual({a:12000,b:5000});
  expect(s.agreedTotal).toBe(17000);
  expect(s.fundingBalance).toBe(7000);
  expect(s.payout.byParticipant).toEqual({a:7059,b:2941});
 });
 it("mantém preço e prêmio por cota, sem reaproveitar valor igualitário",()=>{
  const shares=preserveEqualContribution({...original,equalContributionCents:12000},{...pool,contributionMode:"shares",equalContributionCents:12000},[ticket]);
  expect(shares.equalContributionCents).toBeUndefined();
  const s=summarizePool(shares,[ticket],{});
  expect(s.agreedByParticipant).toEqual({a:36000,b:18000});
  expect(s.contribution.unassigned).toBe(18000);
 });
});
