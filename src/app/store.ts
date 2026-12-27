import {
  configureStore,
} from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { vault } from "../features/vault";
import { lotteryApi } from "../services/lotteryApi";
export const store = configureStore({
  reducer: {
    vault: vault.reducer,
    [lotteryApi.reducerPath]: lotteryApi.reducer,
  },
  middleware: (g) =>
    g().concat(lotteryApi.middleware),
});
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
setupListeners(store.dispatch);
