import {it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import "../i18n";
import {ShareTabs} from "./ReceivedShares";
it("uses compact consistent labels and exposes the selected scope and counts",()=>{
 const html=renderToStaticMarkup(<ShareTabs scope="shared" own={4} shared={2} onChange={()=>{}}/>);
 expect(html).toContain(">Todos</span>");
 expect(html).not.toContain("Todos os registros");
 expect(html).toContain(">6</span>");expect(html).toContain(">4</span>");expect(html).toContain(">2</span>");
 expect(html).toContain('aria-pressed="true" class="active"');
});
