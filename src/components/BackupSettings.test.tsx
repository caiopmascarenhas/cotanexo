import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import i18n from "../i18n";
import BackupSettings from "./BackupSettings";

describe("backup settings actions",()=>{
 it("renders matching native buttons and a hidden JSON-only file picker",async()=>{
  await i18n.changeLanguage("pt-BR");
  const html=renderToStaticMarkup(<BackupSettings backup={()=>{}} restore={async()=>{}}/>);
  expect(html.match(/<button\b[^>]*type="button"[^>]*class="secondary action-feedback"/g)).toHaveLength(2);
  expect(html).toContain("Exportar backup");
  expect(html).toContain("Importar backup");
  expect(html).toMatch(/<input\b[^>]*type="file"[^>]*hidden=""[^>]*accept="application\/json,\.json"/);
  expect(html.match(/aria-busy="false"/g)).toHaveLength(2);
 });
});
