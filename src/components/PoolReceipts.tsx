import {useState} from "react";
import {useTranslation} from "react-i18next";
import {FileText, Download} from "lucide-react";
import {useAccount} from "./AccountWorkspace";
import {ActionButton} from "./Feedback/Feedback";
import {groupGameReceipts} from "../services/receiptImportPlan";
import {getReceiptFile} from "../services/cloudVault";
import {downloadBlob} from "../services/localVault";
import {type Game,money} from "../domain/lotteries";
import "./receiptBatch.css";

export default function PoolReceipts({games}:{games:readonly Game[]}){
  const {t}=useTranslation();
  const account=useAccount();
  const [busy,setBusy]=useState<string>(),[error,setError]=useState<string>();
  const receipts=groupGameReceipts(games);
  if(!receipts.length)return null;
  return <section className="panel pool-receipts">
    <div className="spread"><h3>{t("Comprovantes originais")}</h3><small>{t("{{count}} comprovante(s) vinculado(s)",{count:receipts.length})}</small></div>
    <div className="pool-receipt-list">
      {receipts.map(receipt=><div className="pool-receipt-row" key={receipt.fingerprint}>
        <span className="pool-receipt-icon"><FileText size={22}/></span>
        <div className="pool-receipt-info"><strong>{receipt.name||t("Comprovante")}</strong><small>{t("{{count}} jogo(s) vinculado(s)",{count:receipt.games.length})} · {money(receipt.games.reduce((sum,g)=>sum+Math.round(g.cost*100),0)/100)}</small>
          {error===receipt.fingerprint&&<small className="error" role="alert">{t("Reimporte o comprovante para restaurar o arquivo original.")}</small>}
        </div>
        <ActionButton className="secondary" busy={busy===receipt.fingerprint} disabled={!!busy} onClick={async()=>{
          if(busy)return;setBusy(receipt.fingerprint);setError(undefined);
          try{const file=await getReceiptFile(receipt.fingerprint,receipt.name,account?.user.id);downloadBlob(file.blob,file.name);}
          catch{setError(receipt.fingerprint);}finally{setBusy(undefined);}
        }}><Download size={17}/>{t("Baixar")}</ActionButton>
      </div>)}
    </div>
  </section>;
}
