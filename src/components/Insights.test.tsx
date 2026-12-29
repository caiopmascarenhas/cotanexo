import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import i18n from "../i18n";
import {PendingOverview} from "./Insights";
const noop=()=>{};
const actions={onGames:noop,onPrizes:noop,onPools:noop};
const result={updated:0,errors:0,newWinners:0};
describe("pending review feedback",()=>{
 it("explicitly confirms when a completed check finds nothing",async()=>{
  await i18n.changeLanguage("pt-BR");
  const html=renderToStaticMarkup(<PendingOverview counts={{games:0,prizes:0,contributions:0}} checking={false} result={result} {...actions}/>);
  expect(html).toContain("Nenhuma pendência encontrada.");
  expect((html.match(/disabled=""/g)||[]).length).toBe(3);
 });
 it("makes actionable pending rows available and avoids a false success when refresh fails",async()=>{
  await i18n.changeLanguage("pt-BR");
  const html=renderToStaticMarkup(<PendingOverview counts={{games:2,prizes:0,contributions:1}} checking={false} result={null} {...actions}/>);
  expect(html).toContain("Não foi possível atualizar os resultados.");
  expect(html).not.toContain("Nenhuma pendência encontrada.");
  expect((html.match(/disabled=""/g)||[]).length).toBe(1);
 });
 it("provides fixed-shape placeholders during the request",()=>{
  const html=renderToStaticMarkup(<PendingOverview counts={{games:2,prizes:1,contributions:1}} checking result={undefined} {...actions}/>);
  expect((html.match(/class="panel pending-row"/g)||[]).length).toBe(3);
  expect(html).toContain('aria-busy="true"');expect(html).not.toContain("Nenhuma pendência encontrada.");
 });
});
