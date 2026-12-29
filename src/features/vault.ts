import {
  createSlice,
  createEntityAdapter,
  type PayloadAction,
} from "@reduxjs/toolkit";
import { z } from "zod";
import {
  gameSchema,
  drawSchema,
  key,
  type Game,
  type Draw,
} from "../domain/lotteries";
import { lotteryApi } from "../services/lotteryApi";
import { poolSchema, type Pool } from "../domain/pools";
const poolAdapter = createEntityAdapter<Pool>({
  sortComparer: (a, b) => b.createdAt.localeCompare(a.createdAt),
});
const adapter = createEntityAdapter<Game>({
  sortComparer: (a, b) => b.createdAt.localeCompare(a.createdAt),
});
export const snapshotSchema = z.object({
  version: z.literal(1),
  games: z.array(gameSchema),
  draws: z.array(drawSchema),
  pools: z.array(poolSchema).default([]),
});
export type Snapshot = z.infer<typeof snapshotSchema>;
export const STORAGE = "loteria:v1";
export function loadSnapshot(): Snapshot {
  try {
    return snapshotSchema.parse(
      JSON.parse(localStorage.getItem(STORAGE) ?? "null"),
    );
  } catch {
    return { version: 1, games: [], draws: [], pools: [] };
  }
}
const saved:Snapshot = {version:1,games:[],pools:[],draws:[]};
const initial = adapter.setAll(
  adapter.getInitialState({
    draws: Object.fromEntries(
      saved.draws.map((d) => [key(d.mode, d.contest), d]),
    ) as Record<string, Draw>,
    storageError: false,
    pools: poolAdapter.setAll(poolAdapter.getInitialState(), saved.pools),
  }),
  saved.games,
);
export const vault = createSlice({
  name: "vault",
  initialState: initial,
  reducers: {
    saveGame: adapter.upsertOne,
    deleteGame: adapter.removeOne,
    deleteGames: adapter.removeMany,
    savePool: (s, a: PayloadAction<Pool>) => {
      const old=s.pools.entities[a.payload.id];
      if(old&&old.participants.length){
        const shape=(p:Pool)=>JSON.stringify([p.totalShares,p.contributionMode,p.participants.map(m=>[m.id,m.shares,m.contributionWeight])]);
        if(shape(old)!==shape(a.payload)){
          for(const g of Object.values(s.entities))if(g.poolId===old.id&&!g.poolAllocation)
            g.poolAllocation={totalShares:old.totalShares,participants:old.participants.map(p=>({...p})),contributionMode:old.contributionMode};
        }
      }
      poolAdapter.upsertOne(s.pools, a.payload);
    },
    savePoolAndApplyCurrentAllocation:(s,a:PayloadAction<Pool>)=>{
      poolAdapter.upsertOne(s.pools,a.payload);
      for(const g of Object.values(s.entities))if(g.poolId===a.payload.id)delete g.poolAllocation;
    },
    deletePool: (s, a: PayloadAction<string>) => {
      poolAdapter.removeOne(s.pools, a.payload);
      for (const g of Object.values(s.entities))
        if (g.poolId === a.payload) {delete g.poolId;delete g.poolAllocation;}
    },
    deletePoolAndGames: (s, a: PayloadAction<string>) => {
      if(!s.pools.entities[a.payload]) return;
      adapter.removeMany(s,Object.values(s.entities).filter(g=>g.poolId===a.payload).map(g=>g.id));
      poolAdapter.removeOne(s.pools,a.payload);
    },
    linkPoolGames: (
      s,
      a: PayloadAction<{ poolId: string; gameIds: string[] }>,
    ) => {
      if (!s.pools.entities[a.payload.poolId]) return;
      const selected = new Set(a.payload.gameIds);
      for (const g of Object.values(s.entities)) {
        if (g.poolId === a.payload.poolId && !selected.has(g.id)){delete g.poolId;delete g.poolAllocation;}
        else if (
          selected.has(g.id) &&
          (!g.poolId || g.poolId === a.payload.poolId)
        )
          g.poolId = a.payload.poolId;
      }
    },
    saveDraw: (s, a: PayloadAction<Draw>) => {
      s.draws[key(a.payload.mode, a.payload.contest)] = a.payload;
    },
    hydrateSnapshot: (s, a: PayloadAction<Snapshot>) => {
      poolAdapter.setAll(s.pools,a.payload.pools);
      adapter.setAll(s,a.payload.games);
      s.draws=Object.fromEntries(a.payload.draws.map(d=>[key(d.mode,d.contest),d]));
    },
    importSnapshot: (s, a: PayloadAction<Snapshot>) => {
      poolAdapter.upsertMany(s.pools, a.payload.pools);
      adapter.upsertMany(s, a.payload.games);
      for (const g of Object.values(s.entities))
        if (g.poolId && !s.pools.entities[g.poolId]) delete g.poolId;
      for (const d of a.payload.draws) s.draws[key(d.mode, d.contest)] = d;
    },
    storageFailed: (s, a: PayloadAction<boolean>) => {
      s.storageError = a.payload;
    },
  },
  extraReducers: (b) =>
    b.addMatcher(lotteryApi.endpoints.getDraw.matchFulfilled, (s, a) => {
      s.draws[key(a.payload.mode, a.payload.contest)] = a.payload;
    }),
});
export const {
  saveGame,
  deleteGame,
  deleteGames,
  saveDraw,
  importSnapshot,
  hydrateSnapshot,
  storageFailed,
  savePool,
  savePoolAndApplyCurrentAllocation,
  deletePool,
  deletePoolAndGames,
  linkPoolGames,
} = vault.actions;
export const gameSelectors = adapter.getSelectors();

export const poolSelectors = poolAdapter.getSelectors();
