import "./i18n";
import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { store, initializeVault } from "./app/store";
import App from "./App";
import "./styles.css";
import "./responsive.css";
void initializeVault().finally(()=>createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </React.StrictMode>,
));

if(import.meta.env.PROD && "serviceWorker" in navigator)window.addEventListener("load",()=>{void navigator.serviceWorker.register(import.meta.env.BASE_URL+"sw.js").catch(()=>{});});
