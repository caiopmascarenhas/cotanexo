import "./i18n";
import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { store } from "./app/store";
import AccountGate from "./components/AccountGate";
import "./styles.css";
import "./responsive.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Provider store={store}>
      <AccountGate />
    </Provider>
  </React.StrictMode>,
 );

if(import.meta.env.PROD && "serviceWorker" in navigator)window.addEventListener("load",()=>{void navigator.serviceWorker.register(import.meta.env.BASE_URL+"sw.js").catch(()=>{});});
