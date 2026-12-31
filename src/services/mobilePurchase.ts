import {contestMode,type Mode} from "../domain/lotteries";
import type {ParsedPurchaseDetails,PurchaseIssue} from "./purchaseDetails";

export function parseMobilePurchase(text:string,preferred:Mode):ParsedPurchaseDetails|undefined{
 if(!/^Formato: Cartoes da compra Caixa$/mi.test(text))return;
 const rows:string[]=[],contests=new Set<string>(),modalities=new Set<Mode>();
 const found=[...text.matchAll(/^Cartao efetivado: (Mega da Virada|Mega-Sena) \| Concurso (\d{1,6}) \| (\d{2}(?: \d{2})+)$/gmi)];
 let incomplete=/^Captura incompleta$/mi.test(text);
 for(const [,label,contest,raw] of found){
  const values=raw.split(" ").map(Number);
  if(Number(contest)<=0||values.length<6||values.length>20||values.some(n=>n<1||n>60)||new Set(values).size!==values.length){incomplete=true;continue;}
  rows.push(values.join(" "));contests.add(String(Number(contest)));
  modalities.add(contestMode(label.toLowerCase().includes("virada")?"megadavirada":"megasena",Number(contest)));
 }
 const contest=[...contests][0]??"",mode=[...modalities][0]??preferred;
 const date=text.match(/^Data da compra: (\d{2})\/(\d{2})\/(\d{4})$/mi);
 const total=text.match(/^Total da compra: R\$\s*([\d.]+),(\d{2})$/mi);
 const cents=total?Number(total[1].replace(/\./g,""))*100+Number(total[2]):undefined;
 // Contest 3100 (2026 Mega da Virada): the published CAIXA price of a
 // standard 6-number bet is R$6.00. Do not extend this historical tariff
 // to other editions, larger bets, or an unknown total.
 // https://loterias.caixa.gov.br/Paginas/mega-sena.aspx
 const simpleEdition=contests.size===1&&contest==="3100"&&mode==="megasena"&&rows.length>0&&rows.every(r=>r.split(" ").length===6);
 const visibleCost=rows.length*600;
 const knownPrice=simpleEdition&&cents!==undefined&&cents>=visibleCost;
 // The header's amount is for the purchase, not the current viewport.
 // Different scroll captures can legitimately have the same purchase total.
 const purchaseSegment=!!(simpleEdition&&cents!==undefined&&cents>visibleCost);
 const croppedCard=/^Cartao visivel sem rodape$/mi.test(text);
 if(simpleEdition&&cents!==undefined&&cents<visibleCost)incomplete=true;
 const issue:PurchaseIssue|undefined=!rows.length?"noConfirmed":incomplete?"partialCapture":undefined;
 return {mode,contest,rows,
  ...(contests.size>1||modalities.size>1?{ambiguous:true}:{}),
  ...(date?{purchaseDate:date[3]+"-"+date[2]+"-"+date[1]}:{}),
  ...(knownPrice?{unitCost:"6"}:{}),
  ...(purchaseSegment?{purchaseSegment:true}:{}),
  ...(croppedCard?{croppedCard:true}:{}),
  ...(issue?{purchaseIssue:issue}:{})
 };
}
