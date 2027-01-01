import {it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {Provider} from "react-redux";
import {store} from "../app/store";
import {savePool} from "../features/vault";
import {pendingPools,pendingPoolDestination} from "../domain/pendingContributions";
import Pools from "./Pools";
import "../i18n";

it("opens the correct owned pool directly, initially showing only pending participants without updating payments",()=>{
 const pool={id:"test-pool",name:"Comercial",totalShares:2,contributionMode:"equal_split" as const,equalContributionCents:12000,note:"",createdAt:"2026-12-31",participants:[
  {id:"manual:a",name:"Ana Pendente",shares:1,contributionPaid:false},
  {id:"manual:b",name:"Bia Paga",shares:1,contributionPaid:true}
 ]};
 store.dispatch(savePool(pool));
 const destination=pendingPoolDestination(pendingPools([pool],[],{}));
 const noop=()=>{};
 const html=renderToStaticMarkup(<Provider store={store}><Pools pendingFocus={destination} memberships={{items:[],friends:[],loading:false,failed:false,refresh:async()=>{}}} onMemberRemove={noop} onGameShare={noop} onShare={noop} onRegister={noop} onEditGame={noop} onReviewGame={noop}/></Provider>);
 expect(html).toContain("<h1>Comercial</h1>");
 expect(html).toContain("Mostrar todos");
 expect(html).toContain('data-contribution-pending="true"');
 const table=html.split('class="participant-table"')[1].split('class="panel pool-participants"')[0];
 expect(table).toContain("Ana Pendente");expect(table).not.toContain("Bia Paga");
 expect(store.getState().vault.pools.entities[pool.id]?.participants[0].contributionPaid).toBe(false);
});
