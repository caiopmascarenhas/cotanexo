import { FileText, Link2, Ticket, CheckCircle2, AlertCircle } from "lucide-react";
import {useTranslation} from "react-i18next";
import type {Game} from "../domain/lotteries";
import {money} from "../domain/lotteries";
import {planReceiptImport} from "../services/receiptImportPlan";
import "../screens/Games/ImportReceipt/ImportReceipt.i18n";
import "./receiptBatch.css";

export default function ImportReviewSummary({plan,staged,poolName,failed=0}:{
  plan:ReturnType<typeof planReceiptImport>;staged:readonly Game[];poolName?:string;failed?:number;
}){
  const {t}=useTranslation("screens.games.importReceipt");
  return <section className="import-review-summary">
    {poolName&&<div className="import-review-destination"><Link2 size={20}/><div><small>{t("destinationPool")}</small><strong>{poolName}</strong></div></div>}
    <div className="import-review-totals">
      {staged.length>0&&<div><Ticket size={19}/><strong>{staged.length}</strong><small>{t("newGames")}</small></div>}
      {plan.toLink.length>0&&<div><Link2 size={19}/><strong>{plan.toLink.length}</strong><small>{t("gamesToLink")}</small></div>}
      {plan.already.length>0&&<div><CheckCircle2 size={19}/><strong>{plan.already.length}</strong><small>{t(poolName?"existingGames":"existingInAccount")}</small></div>}
      {(staged.length>0||plan.toLink.length>0)&&<div className="review-cost"><small>{t(poolName?"costAdded":"registeredValue")}</small><strong>{money(plan.addedValue)}</strong></div>}
    </div>
    {plan.files.length>0&&<div className="import-review-files">
      <h3>{t("receipts")}</h3>
      {plan.files.map(item=>item.status!=="error"&&<div className="import-review-file" key={item.id}>
        <FileText size={22}/><div><strong>{item.name}</strong><small>{t("gameCount",{count:item.parsed.rows.length+(item.status==="ready"?item.alreadyRegistered??0:0)})}</small></div>
      </div>)}
    </div>}
    {plan.toLink.length>0&&<p className="notice">{t("linkWithoutDuplicates")}</p>}
    {!!plan.otherPool.length&&<p className="notice warning" role="status"><AlertCircle size={18}/>{t("otherPoolGames",{count:plan.otherPool.length})}</p>}
    {!!plan.unavailable.length&&<p className="notice warning" role="alert">{t("changedGames")}</p>}
    {!!failed&&<p className="notice warning">{t("failedCount",{count:failed})}</p>}
  </section>;
}
