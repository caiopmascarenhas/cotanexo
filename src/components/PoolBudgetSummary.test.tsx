import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import i18n from "../i18n";
import PoolBudgetSummary from "./PoolBudgetSummary";
import {money} from "../domain/lotteries";

describe("resumo de contribuições",()=>{
  it("alinha separadamente os três valores sem confundir orçamento e custo",async()=>{
    await i18n.changeLanguage("pt-BR");
    const html=renderToStaticMarkup(<PoolBudgetSummary plannedCents={84000} costCents={72000}/>);
    expect(html).toContain("Contribuições previstas");
    expect(html).toContain("Custo dos jogos");
    expect(html).toContain("Excedente previsto");
    expect(html).toContain("is-surplus");
    for(const amount of [840,720,120])expect(html).toContain(money(amount));
    expect(html.match(/<dd>/g)).toHaveLength(3);
  });
  it("distingue déficit e equilíbrio",()=>{
    const deficit=renderToStaticMarkup(<PoolBudgetSummary plannedCents={60000} costCents={72000}/>);
    expect(deficit).toContain("is-deficit");
    expect(deficit).toContain("Valor que falta cobrir");
    const balanced=renderToStaticMarkup(<PoolBudgetSummary plannedCents={72000} costCents={72000}/>);
    expect(balanced).toContain("is-balanced");
    expect(balanced).toContain("Orçamento equilibrado");
  });
  it("não mostra valores inválidos ou saldo incorreto enquanto falta completar os campos",()=>{
    const html=renderToStaticMarkup(<PoolBudgetSummary plannedCents={null} costCents={72000}/>);
    expect(html).toContain("is-neutral");
    expect(html).toContain("Informe os valores da contribuição");
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("is-deficit");
    expect(html.match(/>—<\/dd>/g)).toHaveLength(2);
  });
});
