import {describe,it,expect,vi} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {Provider} from "react-redux";
import {store} from "../app/store";
import "../i18n";
import type {Game} from "../domain/lotteries";
import PoolGameRemoval from "./PoolGameRemoval";
vi.mock("./Modal/Modal",()=>({default:({children,title}:{children:React.ReactNode;title:string})=><div><h2>{title}</h2>{children}</div>}));
const game=(id:string,poolId:string):Game=>({id,poolId,mode:"quina",contest:1,numbers:[1,2,3,4,5],date:"2026-12-28",createdAt:"2026-12-28",cost:3,note:"",extra:"",source:"manual"});
describe("seleção de jogos do bolão",()=>{
 it("starts with no selected games, supports selection across all pages, and hides unrelated games",()=>{
  const games=[...Array.from({length:8},(_,i)=>game(String(i),"group")),{...game("outside","other"),contest:9999}];
  const html=renderToStaticMarkup(<Provider store={store}><PoolGameRemoval poolId="group" poolName="Comercial" games={games} close={()=>{}} onDeleted={()=>{}} refreshMemberships={async()=>{}}/></Provider>);
  expect(html).toContain("Comercial");
  expect(html).toContain("Selecionar todos");
  expect(html).toContain("(8)");
  expect(html.match(/type="checkbox"/g)).toHaveLength(7);
  expect(html).not.toContain('checked=""');
  expect(html).not.toContain("9999");
  expect(html).toMatch(/<button[^>]+disabled=""[^>]*>.*?Excluir 0 jogo\(s\)/);
 });
});
