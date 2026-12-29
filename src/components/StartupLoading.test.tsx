import {expect,it} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {Provider} from "react-redux";
import {store} from "../app/store";
import AccountGate from "./AccountGate";
import "../i18n";
it("uses the actual responsive dashboard shell rather than an authentication card while restoring a session",()=>{
 const html=renderToStaticMarkup(<Provider store={store}><AccountGate/></Provider>);
 expect(html).toContain('class="app"');
 expect(html).toContain('class="sidebar"');
 expect(html).toContain('class="topbar"');
 expect(html).toContain('class="stats"');
 expect(html).toContain('class="game-grid"');
 expect(html).not.toContain('class="account-page"');
 expect(html).not.toContain('action-spinner');
 expect(html).toContain("skeleton");
});
