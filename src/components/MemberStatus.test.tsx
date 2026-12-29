import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import i18n from "../i18n";
import {MemberStatus} from "./MemberStatus";

describe("independent participant payment and invitation status",()=>{
 it.each([
  [true,"pending","Pagamento confirmado","Convite aguardando aceite","confirmed"],
  [false,"accepted","Pagamento pendente","Convite aceito","pending"],
  [true,"accepted","Pagamento confirmado","Convite aceito","confirmed"],
 ] as const)("renders paid=%s and invitation=%s separately",async(paid,status,paymentText,inviteText,paymentState)=>{
  await i18n.changeLanguage("pt-BR");
  const html=renderToStaticMarkup(<MemberStatus paid={paid} status={status}/>);
  expect(html).toContain(paymentText);expect(html).toContain(inviteText);
  expect(html).toContain('data-payment-status="'+paymentState+'"');
  expect(html).toContain('data-invite-status="'+status+'"');
  expect(html).toContain("payment-status "+(paid?"won":"pending"));
 });
 it("shows only payment for a local pool member without an invitation",async()=>{
  await i18n.changeLanguage("pt-BR");
  const html=renderToStaticMarkup(<MemberStatus paid/>);
  expect(html).toContain("Pagamento confirmado");expect(html).not.toContain("data-invite-status");
 });
 it("translates independent status labels",async()=>{
  await i18n.changeLanguage("en");
  const rendered=renderToStaticMarkup(<MemberStatus paid status="pending"/>);
  expect(rendered).toContain("Payment confirmed");
  expect(rendered).toContain("Invitation awaiting acceptance");
 });
});
