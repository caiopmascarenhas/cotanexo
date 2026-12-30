import {afterEach,expect,it,vi} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import CloudAuthForm from "./CloudAuthForm";
import "../i18n";
afterEach(()=>vi.unstubAllGlobals());
it("restores the confirmation field and e-mail after a reload instead of displaying login",()=>{
 vi.stubGlobal("sessionStorage",{getItem:()=> "test@example.test"});
 const html=renderToStaticMarkup(<CloudAuthForm/>);
 expect(html).toContain("Confirmar e-mail");
 expect(html).toContain("test@example.test");
 expect(html).toContain("Código de verificação");
 expect(html).toMatch(/autocomplete="one-time-code"/i);
 expect(html).toContain("Reenviar e-mail");
 expect(html).not.toContain('type="password"');
});
