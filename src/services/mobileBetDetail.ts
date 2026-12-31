import {contestMode,type Mode} from "../domain/lotteries";
import type {ParsedPurchaseDetails} from "./purchaseDetails";

// This screen shows an individual bet, not proof of payment. Keep it
// distinct from the "Apostas da compra" parser and its confirmed totals.
export function parseMobileBetDetail(text:string,preferred:Mode):ParsedPurchaseDetails|undefined{
 if(!/^Formato: Detalhe de aposta Caixa$/mi.test(text))return;
 const entries=[...text.matchAll(/^Detalhe da aposta: (Mega da Virada|Mega-Sena) \| Concurso (\d{1,6}) \| Data aposta (\d{2})\/(\d{2})\/(\d{4})(?: \| (\d{2}(?: \d{2})+))?$/gmi)];
 const rows:string[]=[],contests=new Set<string>(),modalities=new Set<Mode>(),dates=new Set<string>();
 for(const [,label,contest,day,month,year,raw] of entries){
  if(Number(contest)<=0)continue;
  contests.add(String(Number(contest)));
  modalities.add(contestMode(label.toLowerCase().includes("virada")?"megadavirada":"megasena",Number(contest)));
  const date=year+"-"+month+"-"+day;
  const parsedDate=new Date(date+"T00:00:00Z");
  if(!Number.isNaN(parsedDate.getTime())&&parsedDate.toISOString().slice(0,10)===date)dates.add(date);
  const values=raw?.split(" ").map(Number)??[];
  if(values.length>=6&&values.length<=20&&values.every((n,i)=>n>=1&&n<=60&&(i===0||n>values[i-1])))rows.push(values.join(" "));
 }
 const contest=[...contests][0]??"",mode=[...modalities][0]??preferred;
 // R$6 is the existing project tariff for a simple 6-number bet in 3100.
 // This is a suggested amount only; the screen does not display payment.
 const simpleEdition=contests.size===1&&contest==="3100"&&mode==="megasena"&&rows.length>0&&rows.length===entries.length&&rows.every(r=>r.split(" ").length===6);
 return {mode,contest,rows,detailScreen:true,
  ...(entries.length?{expectedRows:entries.length}:{}),
  ...(contests.size>1||modalities.size>1?{ambiguous:true}:{}),
  ...(dates.size===1?{purchaseDate:[...dates][0]}:{}),
  ...(simpleEdition?{unitCost:"6"}:{})
 };
}
