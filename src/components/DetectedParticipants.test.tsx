import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import DetectedParticipants from "./DetectedParticipants";
import "../i18n";
describe("explicit participant review",()=>{
 it("shows detected names but selects none by default",()=>{
  const html=renderToStaticMarkup(<DetectedParticipants names={["Maria","João","Joao"]} onUse={()=>{}} onIgnore={()=>{}}/>);
  expect(html).toContain("Maria");
  expect(html).toContain("João");
  expect(html).not.toContain(">Joao<");
  expect(html).not.toContain("checked");
  expect(html).toContain("Usar selecionados");
  expect(html).toContain("Ignorar nomes");
  expect(html).toContain("Antes de salvar, confirme os participantes identificados ou escolha Ignorar nomes.");
  expect(html).toMatch(/<button[^>]+disabled=""[^>]*>Usar selecionados/);
 });
});
