import {describe,it,expect,vi} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {Provider} from "react-redux";
import i18n from "../i18n";
import {store} from "../app/store";
import {newManualParticipant,type Pool} from "../domain/pools";
import PoolForm from "./PoolForm";
vi.mock("./Modal/Modal",()=>({default:({children}:{children:React.ReactNode})=><div>{children}</div>}));
const base:Pool={id:"pool",name:"Grupo",totalShares:10,participants:[{id:"member",name:"Amigo",shares:1,contributionPaid:false,contributionWeight:1000}],note:"",createdAt:"2026-12-28"};
describe("campos específicos da divisão do bolão",()=>{
 const html=(pool?:Pool)=>renderToStaticMarkup(<Provider store={store}><PoolForm pool={pool} close={()=>{}} onSaved={()=>{}}/></Provider>);
 it("não pede cotas no novo bolão e usa um único título de participantes",async()=>{
  await i18n.changeLanguage("pt-BR");
  const markup=html();
  expect(markup).toContain("Igual por participante");
  expect(markup).toContain("Valor combinado por participante (R$)");
  expect(markup).toContain("Adicionar participante manualmente");
  expect(markup).not.toContain("Total de cotas do comprovante");
  expect(markup.match(/>Participantes<\/h3>/g)).toHaveLength(1);
 });
 it("abre a gestão de um bolão existente com o cadastro manual antes dos amigos",()=>{
  const markup=renderToStaticMarkup(<Provider store={store}><PoolForm pool={{...base,contributionMode:"equal_split"}} participantsOnly close={()=>{}} onSaved={()=>{}}/></Provider>);
  expect(markup).toContain("Salvar participantes");expect(markup).toContain("recalculados automaticamente");expect(markup).not.toContain("Recalcular o rateio dos jogos já vinculados");expect(markup).toContain("Pessoas sem conta");expect(markup.indexOf("Adicionar participante manualmente")).toBeLessThan(markup.indexOf("Amigos da sua lista"));
 });
 it("apresenta somente cotas no modo proporcional",()=>{
  const markup=html({...base,contributionMode:"shares"});
  expect(markup).toContain("Total de cotas do comprovante");
  expect(markup).not.toContain("Valor combinado por participante (R$)");
  expect(markup).not.toContain("Contribuição individual (R$)");
 });
 it("apresenta somente valores no modo personalizado",()=>{
  const markup=html({...base,contributionMode:"custom_split"});
  expect(markup).toContain("Contribuição individual (R$)");
  expect(markup).not.toContain("Valor combinado por participante (R$)");
  expect(markup).not.toContain("Total de cotas do comprovante");
  expect(markup).toContain("Pagamento confirmado");
 });
 it("preenche somente nomes explicitamente selecionados, sem duplicar existentes",()=>{
  const markup=renderToStaticMarkup(<Provider store={store}><PoolForm pool={{...base,contributionMode:"equal_split"}} suggestedParticipants={["AMIGO","Ana","ANA","João"]} close={()=>{}} onSaved={()=>{}}/></Provider>);
  expect(markup.match(/value="Ana"/g)).toHaveLength(1);
  expect(markup).toContain('value="João"');
  expect(markup).not.toContain('value="AMIGO"');
 });
 it.each(["equal_split","shares","custom_split"] as const)("permite editar um participante manual no modo %s",mode=>{
  const manual={...newManualParticipant("Pessoa sem conta"),contributionWeight:1000};
  const markup=html({...base,contributionMode:mode,participants:[manual]});
  expect(markup).toContain("Cadastro manual");
  expect(markup).toContain('value="Pessoa sem conta"');
  expect(markup).toContain('placeholder="Nome ou apelido"');
  expect(markup).toContain("Pagamento confirmado");
  expect(markup).toContain("Remover participante Pessoa sem conta");
  expect(markup).not.toContain('type="email"');
 });
});
