import {useTranslation} from "react-i18next";
import {money} from "../domain/lotteries";
import "./poolBudgetSummary.css";

type Props={
  plannedCents:number|null;
  costCents:number;
  showExplanation?:boolean;
};

function validCents(value:number|null):value is number{
  return value!==null&&Number.isSafeInteger(value)&&value>=0;
}
const format=(value:number|null)=>validCents(value)?money(value/100):"—";

/** Planned funding and actual ticket cost are intentionally separate. */
export default function PoolBudgetSummary({plannedCents,costCents,showExplanation=false}:Props){
  const {t}=useTranslation();
  const balance=validCents(plannedCents)&&validCents(costCents)?plannedCents-costCents:null;
  const tone=balance===null?"neutral":balance>0?"surplus":balance<0?"deficit":"balanced";
  const balanceLabel=balance===null?t("Informe os valores da contribuição"):balance>0?t("Excedente previsto"):balance<0?t("Valor que falta cobrir"):t("Orçamento equilibrado");
  return <section className="pool-budget-summary" aria-label={t("Resumo das contribuições")} aria-live="polite">
    <dl className="pool-budget-values">
      <div className="pool-budget-line pool-budget-planned">
        <dt>{t("Contribuições previstas")}</dt>
        <dd>{format(plannedCents)}</dd>
      </div>
      <div className="pool-budget-line">
        <dt>{t("Custo dos jogos")}</dt>
        <dd>{format(costCents)}</dd>
      </div>
      <div className={"pool-budget-line pool-budget-balance is-"+tone}>
        <dt>{balanceLabel}</dt>
        <dd>{format(balance===null?null:Math.abs(balance))}</dd>
      </div>
    </dl>
    {showExplanation&&<small className="pool-budget-note">{t("Contribuições combinadas não alteram o custo dos jogos nem representam dinheiro já recebido.")}</small>}
  </section>;
}
