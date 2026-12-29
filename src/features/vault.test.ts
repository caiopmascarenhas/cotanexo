import { beforeEach, describe, it, expect, vi } from "vitest";
const data = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => data.set(k, v),
  removeItem: (k: string) => data.delete(k),
});
import { store } from "../app/store";
import {
  saveGame,
  saveDraw,
  deleteGame,
  deleteGames,
  savePool,
  deletePool,
  linkPoolGames,
  gameSelectors,
  poolSelectors,
  STORAGE,
  snapshotSchema,
} from "./vault";
import {persistDraft,readDraft} from "../services/accountDraft";
async function savedSnapshot(){const v=store.getState().vault;const snapshot=snapshotSchema.parse({version:1,games:gameSelectors.selectAll(v),pools:poolSelectors.selectAll(v.pools),draws:Object.values(v.draws)});expect(await persistDraft("owner-a",{snapshot,revision:1,dirty:true})).toBe(true);expect(await readDraft("owner-b")).toBeNull();expect(data.has(STORAGE)).toBe(false);return (await readDraft("owner-a"))!.snapshot;}
import type { Game,Draw } from "../domain/lotteries";
import {newManualParticipant,divisionFields,summarizePool} from "../domain/pools";
const game: Game = {
  id: "abc",
  mode: "megasena",
  contest: 1,
  numbers: [1, 2, 3, 4, 5, 6],
  date: "2026-12-24",
  createdAt: "2026-12-24",
  cost: 6,
  source: "manual",
  note: "",
  extra: "",
};
describe("persistência", () => {
  beforeEach(() => {
    store.dispatch(deleteGame(game.id));
    data.clear();
  });
  it("persiste o registro por conta e valida o snapshot", async () => {
    store.dispatch(saveGame(game));
    expect((await savedSnapshot()).games).toEqual([
      game,
    ]);
  });
  it("persiste e restaura participantes manuais do jogo, inclusive pagamentos", async () => {
    const manualParticipants=[{id:"manual:ana",name:"Ana",contributionPaid:true},{id:"manual:pedro",name:"Pedro",contributionPaid:false}];
    store.dispatch(saveGame({...game,manualParticipants}));
    expect((await savedSnapshot()).games[0].manualParticipants).toEqual(manualParticipants);
    store.dispatch(saveGame({...game,manualParticipants:manualParticipants.slice(1)}));
    expect((await savedSnapshot()).games[0].manualParticipants).toEqual(manualParticipants.slice(1));
    expect(snapshotSchema.safeParse({version:1,games:[{...game,manualParticipants:[manualParticipants[0],manualParticipants[0]]}],pools:[],draws:[]}).success).toBe(false);
  });
  it("persiste exclusão", async () => {
    store.dispatch(saveGame(game));
    store.dispatch(deleteGame(game.id));
    expect((await savedSnapshot()).games).toEqual(
      [],
    );
  });
});

describe("persistência de bolões", () => {
  const p = {
    id: "pool-test",
    name: "Grupo teste",
    totalShares: 2,
    participants: [
      { id: "p", name: "Teste", shares: 1, contributionPaid: false },
    ],
    createdAt: "2026-12-24",
    note: "",
  };
  beforeEach(() => {
    store.dispatch(deleteGame(game.id));
    store.dispatch(deletePool(p.id));
    data.clear();
  });
  it("recalcula automaticamente jogos sem resultado ao incluir e remover participantes",async()=>{
    const first={...p,contributionMode:"equal_split" as const,totalShares:1};
    store.dispatch(savePool(first));
    // Include an allocation left behind by the previous app behavior.
    store.dispatch(saveGame({...game,poolId:p.id,poolAllocation:{totalShares:1,contributionMode:"equal_split",participants:first.participants}}));
    const added=newManualParticipant("Novo");
    const next={...first,participants:[...first.participants,added]};
    store.dispatch(savePool(next));
    let snapshot=await savedSnapshot();
    expect(snapshot.games[0].poolAllocation).toBeUndefined();
    expect(summarizePool(snapshot.pools[0],snapshot.games,{}).contribution.byParticipant).toEqual({p:300,[added.id]:300});
    expect(summarizePool(snapshot.pools[0],snapshot.games,{}).agreedByParticipant).toEqual({p:600,[added.id]:600});
    expect(snapshot.pools[0].equalContributionCents).toBe(600);
    store.dispatch(savePool({...next,participants:[added]}));
    snapshot=await savedSnapshot();
    expect(summarizePool(snapshot.pools[0],snapshot.games,{}).contribution.byParticipant).toEqual({[added.id]:600});
    expect(snapshot.pools[0].totalShares).toBe(1);
  });
  it("preserva os jogos já sorteados, conferidos e os pagamentos, e recalcula somente os jogos em aberto",async()=>{
    const first={...p,contributionMode:"equal_split" as const,totalShares:1,participants:[{...p.participants[0],contributionPaid:true}],transactions:[{id:"payment",participantId:"p",participantName:"Teste",kind:"contribution" as const,amountCents:300,date:"2026-12-28",note:""}]};
    const drawn={...game,id:"drawn",contest:7983,poolId:p.id},manual={...game,id:"manual",poolId:p.id,manual:{status:"lost" as const,prize:0}},open={...game,poolId:p.id};
    const result:Draw={mode:"megasena",contest:7983,date:"2026-12-28",numbers:[1,2,3,4,5,6],second:[],prizes:[],nextDate:"",nextPrize:0,accumulated:false,extra:"",source:"caixa",updatedAt:"2026-12-28"};
    try{
      store.dispatch(savePool(first));
      for(const g of [drawn,manual,open])store.dispatch(saveGame(g));
      store.dispatch(saveDraw(result));
      const added=newManualParticipant("Novo");
      store.dispatch(savePool({...first,participants:[...first.participants,added]}));
      const snapshot=await savedSnapshot();
      expect(snapshot.games.find(g=>g.id==="drawn")?.poolAllocation?.participants).toEqual(first.participants);
      expect(snapshot.games.find(g=>g.id==="manual")?.poolAllocation?.participants).toEqual(first.participants);
      expect(snapshot.games.find(g=>g.id===open.id)?.poolAllocation).toBeUndefined();
      expect(snapshot.pools[0].transactions).toEqual(first.transactions);
      expect(snapshot.pools[0].participants[0].contributionPaid).toBe(true);
      store.dispatch(savePool({...snapshot.pools[0],participants:[added]}));
      expect(store.getState().vault.entities.drawn.poolAllocation?.participants).toEqual(first.participants);
    }finally{store.dispatch(deleteGames(["drawn","manual"]));}
  });
  it("aceita snapshots legados sem bolões", () =>
    expect(
      snapshotSchema.parse({ version: 1, games: [game], draws: [] }).pools,
    ).toEqual([]));
  it("salva participantes e vínculos no mesmo snapshot", async () => {
    store.dispatch(savePool(p));
    store.dispatch(saveGame(game));
    store.dispatch(linkPoolGames({ poolId: p.id, gameIds: [game.id] }));
    const snap = (await savedSnapshot());
    expect(snap.pools).toEqual([p]);
    expect(snap.games[0]?.poolId).toBe(p.id);
  });
  it("limpeza em lote preserva bolões, participantes e jogos não selecionados", async () => {
    const extra = { ...game, id: "extra", poolId: p.id };
    const keep = { ...game, id: "keep", poolId: p.id };
    try {
      store.dispatch(savePool(p));
      store.dispatch(saveGame({ ...game, poolId: p.id }));
      store.dispatch(saveGame(extra));
      store.dispatch(saveGame(keep));
      store.dispatch(deleteGames([game.id, extra.id]));
      const snap = (await savedSnapshot());
      expect(snap.games).toEqual([keep]);
      expect(snap.pools).toEqual([p]);
    } finally {
      store.dispatch(deleteGame(extra.id));
      store.dispatch(deleteGame(keep.id));
    }
  });
  it("exclui todos os jogos de um bolão sem alterar participantes, pagamentos ou jogos de fora",async()=>{
    const other={...game,id:"outside"};
    const paid={...p,participants:[{...p.participants[0],contributionPaid:true}],transactions:[{id:"transaction",participantId:"p",participantName:"Teste",kind:"contribution" as const,amountCents:600,date:"2026-12-28",note:""}]};
    try{
      store.dispatch(savePool(paid));
      store.dispatch(saveGame({...game,poolId:p.id}));
      store.dispatch(saveGame({...game,id:"another",poolId:p.id}));
      store.dispatch(saveGame(other));
      store.dispatch(deleteGames([game.id,"another"]));
      const snap=await savedSnapshot();
      expect(snap.games).toEqual([other]);
      expect(snap.pools).toEqual([paid]);
    }finally{store.dispatch(deleteGames(["another","outside"]));}
  });
  it("persiste a divisão antiga no comprovante quando o modo do bolão muda",async()=>{
    const original={...p,contributionMode:"equal_split" as const,totalShares:1};
    store.dispatch(savePool(original));
    store.dispatch(saveGame({...game,poolId:p.id,manual:{status:"lost",prize:0}}));
    store.dispatch(savePool({...original,contributionMode:"custom_split",participants:[{...p.participants[0],contributionWeight:100}]}));
    const snap=await savedSnapshot();
    expect(snap.games[0].poolAllocation?.contributionMode).toBe("equal_split");
    expect(snap.pools[0].contributionMode).toBe("custom_split");
  });
  it("salva e recupera participante manual no snapshot da conta",async()=>{
    const manual={...newManualParticipant("Participante sem cadastro"),contributionPaid:true};
    store.dispatch(savePool({...p,...divisionFields("equal_split",0,[manual])}));
    const snap=await savedSnapshot();
    expect(snap.pools[0].participants).toEqual([manual]);
  });
  it("excluir bolão desvincula, mas não apaga comprovante", async () => {
    store.dispatch(savePool(p));
    store.dispatch(saveGame({ ...game, poolId: p.id }));
    store.dispatch(deletePool(p.id));
    const snap = (await savedSnapshot());
    expect(snap.pools).toEqual([]);
    expect(snap.games[0]?.id).toBe(game.id);
    expect(snap.games[0]?.poolId).toBeUndefined();
  });
});
