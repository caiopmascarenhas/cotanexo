import {expect,it} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import "../i18n";
import ImportReviewSummary from "./ImportReviewSummary";
import PoolReceipts from "./PoolReceipts";
import {planReceiptImport} from "../services/receiptImportPlan";
import {reconcileReceipt,type ReadyReceipt} from "../services/receiptBatch";
import type {Game} from "../domain/lotteries";

it("mostra destino, quantidade, valor e PDF em vez de uma revisão vazia",()=>{
  const fp="a".repeat(64);
  const games:Game[]=Array.from({length:34},(_,i)=>({id:String(i),source:"pdf",sourceName:"teste.pdf",sourceFingerprint:fp,mode:"megasena",contest:1234,numbers:[1,2,3,4,5,i+6],cost:6,date:"2026-12-21",createdAt:"2026-12-21",note:"",extra:""}));
  const receipt:ReadyReceipt={id:"receipt",status:"ready",name:"teste.pdf",source:"pdf",fingerprint:fp,raw:"",parsed:{mode:"megasena",contest:"1234",rows:games.map(g=>g.numbers.join(" ")),expectedRows:34}};
  const matching=reconcileReceipt(receipt,games,false,"pool");
  const plan=planReceiptImport([matching],{},[],games,"pool");
  const markup=renderToStaticMarkup(<ImportReviewSummary plan={plan} staged={[]} poolName="Comercial"/>);
  expect(markup).toContain("Comercial");
  expect(markup).toContain("Jogos para vincular");
  expect(markup).toContain(">34<");
  expect(markup).toContain("204,00");
  expect(markup).toContain("teste.pdf");
  const linked=renderToStaticMarkup(<PoolReceipts games={plan.toLink}/>);
  expect(linked.match(/teste\.pdf/g)).toHaveLength(1);
  expect(linked).toContain("34 jogo(s) vinculado(s)");
  expect(linked).toContain("Baixar");
});
