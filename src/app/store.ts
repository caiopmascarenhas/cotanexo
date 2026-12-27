import {
  configureStore,
  createListenerMiddleware,
  isAnyOf,
} from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import {
  vault,
  saveGame,
  deleteGame,
  deleteGames,
  saveDraw,
  importSnapshot,
  hydrateSnapshot,
  snapshotSchema,
  loadSnapshot,
  type Snapshot,
  storageFailed,
  gameSelectors,
  poolSelectors,
  savePool,
  deletePool,
  linkPoolGames,
  STORAGE,
} from "../features/vault";
import { readLocalSnapshot,writeLocalSnapshot } from "../services/localVault";
import { lotteryApi } from "../services/lotteryApi";
const listener = createListenerMiddleware();
export const store = configureStore({
  reducer: {
    vault: vault.reducer,
    [lotteryApi.reducerPath]: lotteryApi.reducer,
  },
  middleware: (g) =>
    g().prepend(listener.middleware).concat(lotteryApi.middleware),
});
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
const start = listener.startListening.withTypes<RootState, AppDispatch>();
start({
  matcher: isAnyOf(
    saveGame,
    deleteGame,
    deleteGames,
    savePool,
    deletePool,
    linkPoolGames,
    saveDraw,
    importSnapshot,
    lotteryApi.endpoints.getDraw.matchFulfilled,
  ),
  effect: (_, api) => {
    const v=api.getState().vault;
    const snapshot:Snapshot={version:1,games:gameSelectors.selectAll(v),draws:Object.values(v.draws),pools:poolSelectors.selectAll(v.pools)};
    if(typeof indexedDB==="undefined"){
      try {localStorage.setItem(STORAGE,JSON.stringify(snapshot));if(v.storageError)api.dispatch(storageFailed(false));}
      catch{api.dispatch(storageFailed(true));}
      return;
    }
    // Queue writes in order; never let an older asynchronous write overwrite a newer snapshot.
    writes=writes.catch(()=>{}).then(async()=>{
      try { await writeLocalSnapshot(snapshot); try {localStorage.removeItem(STORAGE);}catch{} }
      catch { try { localStorage.setItem(STORAGE,JSON.stringify(snapshot)); } catch { api.dispatch(storageFailed(true)); return; } }
      if(api.getState().vault.storageError)api.dispatch(storageFailed(false));
    });
  },
});
let writes:Promise<void>=Promise.resolve();
export async function initializeVault(){
  try {
    const stored=await readLocalSnapshot();
    if(stored!==undefined){
      const parsed=snapshotSchema.safeParse(stored);
      if(!parsed.success){store.dispatch(storageFailed(true));return;}
      // If a prior write used the fallback, prefer its latest snapshot to avoid resurrecting deletions.
      let fallback:Snapshot|undefined;
      try { const raw=localStorage.getItem(STORAGE);if(raw){const result=snapshotSchema.safeParse(JSON.parse(raw));if(result.success)fallback=result.data;} } catch{}
      const snapshot=fallback??parsed.data;
      store.dispatch(hydrateSnapshot(snapshot));
      if(fallback){await writeLocalSnapshot(snapshot);localStorage.removeItem(STORAGE);}
    } else {
      await writeLocalSnapshot(loadSnapshot());
      try{localStorage.removeItem(STORAGE);}catch{}
    }
  } catch { /* Legacy localStorage stays available when IndexedDB is disabled. */ }
}
setupListeners(store.dispatch);
