import i18n from "../i18n";
import "./ReportExport/ReportExport.i18n";
const t = (key:string) => i18n.t(key,{ns:"services.reportExport"});
import { assess, key, modes, num, displayMode, type Game, type Draw } from "../domain/lotteries";
import { summarizePool, type Pool } from "../domain/pools";
import {divisionLabel,usesShares} from "../domain/poolDivision";
type Cell = string | number;
export type Report = { name: string; rows: Cell[][] };
export function gameReport(games: Game[], draws: Record<string,Draw>, pools: Pool[]): Report {
  return {name:t("games"),rows:[[t("mode"),t("contest"),t("numbers"),t("purchase"),t("draw"),t("value"),t("status"),t("hits"),t("prize"),t("pool"),t("note")], ...games.map(g => {
    const d=draws[key(g.mode,g.contest)], a=assess(g,d);
    return [modes[displayMode(g.mode,g.contest)].name,g.contest,g.numbers.map(n=>num(n,g.mode)).join(" "),g.date,d?.date||g.drawDate||"",g.cost,t(a.status),a.hits??"",a.prize??t("confirm"),pools.find(p=>p.id===g.poolId)?.name??"",g.note];
  })]};
}
export function poolReports(pools: Pool[], games: Game[], draws: Record<string,Draw>): Report[] {
  const summary: Report={name:t("pools"),rows:[[t("pool"),t("division"),t("totalShares"),t("assigned"),t("games"),t("cost"),t("planned"),t("balance"),t("shareValue"),t("knownPrize"),t("open"),t("state")]]};
  const members: Report={name:t("members"),rows:[[t("pool"),t("member"),t("shares"),t("contribution"),t("allocatedCost"),t("payment"),t("knownPrize")]]};
  for(const p of pools){
    const s=summarizePool(p,games,draws);
    const byShares=usesShares(p.contributionMode);
    summary.rows.push([p.name,i18n.t(divisionLabel(p.contributionMode)),byShares?p.totalShares:"—",byShares?s.assigned:"—",s.linked.length,s.totalCost/100,s.agreedTotal/100,s.fundingBalance/100,byShares?s.totalCost/100/p.totalShares:"—",s.knownPrize/100,s.open,s.completed?t("checked"):t("partial")]);
    for(const m of s.historicalParticipants) members.rows.push([p.name,m.name,byShares?m.shares:"—",(s.agreedByParticipant[m.id]??0)/100,(s.contribution.byParticipant[m.id]??0)/100,m.contributionPaid?t("received"):t("unpaid"),(s.payout.byParticipant[m.id]??0)/100]);
    if(s.unassignedShares||s.contribution.unassigned||s.payout.unassigned) members.rows.push([p.name,t("unassigned"),byShares?s.unassignedShares:"—",0,s.contribution.unassigned/100,t("unassigned"),s.payout.unassigned/100]);
  }
  const ledger:Report={name:t("ledger"),rows:[[t("pool"),t("member"),t("contest"),t("date"),t("kind"),t("value"),t("note")],...pools.flatMap(p=>(p.transactions??[]).map(e=>[p.name,e.participantName,e.contestKey??"",e.date,t(e.kind==="payout"?"payout":"contribution"),e.amountCents/100,e.note]))]};
  return [summary,members,ledger,gameReport(games.filter(g=>pools.some(p=>p.id===g.poolId)),draws,pools)];
}
export async function exportReports(reports: Report[], format: "xlsx"|"pdf", filename: string) {
  if(format==="xlsx"){
    const url="https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";
    const x=await import(/* @vite-ignore */ url);
    const book=x.utils.book_new();
    for(const report of reports){
      const sheet=x.utils.aoa_to_sheet(report.rows);
      sheet["!cols"]=report.rows[0].map((h,i)=>({wch:Math.min(65,Math.max(String(h).length+2,...report.rows.map(r=>String(r[i]??"").length+2)))}));
      x.utils.book_append_sheet(book,sheet,report.name);
    }
    x.writeFile(book,filename+".xlsx");
  }else{
    const pdfUrl="https://cdn.jsdelivr.net/npm/jspdf@3.0.3/+esm";
    const tableUrl="https://cdn.jsdelivr.net/npm/jspdf-autotable@5.0.2/+esm";
    const [{jsPDF},{autoTable}]=await Promise.all([import(/* @vite-ignore */ pdfUrl),import(/* @vite-ignore */ tableUrl)]);
    const doc=new jsPDF({orientation:"landscape",unit:"mm",format:"a4"});
    reports.forEach((r,i)=>{
      if(i)doc.addPage();
      doc.setFontSize(16);doc.text(r.name,12,14);
      doc.setFontSize(9);doc.text(t("disclaimer"),12,20);
      autoTable(doc,{head:[r.rows[0]],body:r.rows.slice(1),startY:25,styles:{fontSize:8,overflow:"linebreak"},headStyles:{fillColor:[24,105,76]},margin:12});
    });
    doc.save(filename+".pdf");
  }
}
