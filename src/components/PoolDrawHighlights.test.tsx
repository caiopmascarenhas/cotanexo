import {it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {Provider} from "react-redux";
import {store} from "../app/store";
import {savePool,saveGame,saveDraw} from "../features/vault";
import Pools from "./Pools";
import "../i18n";
it("shows one matching number and 'Sem premiação' inside a pool card",()=>{
 const pool={id:"pool-game-test",name:"Bolão de teste",totalShares:1,note:"",createdAt:"2026-12-31",participants:[]};
 store.dispatch(savePool(pool));
 store.dispatch(saveGame({id:"test-ticket",poolId:pool.id,mode:"megasena",contest:3100,numbers:[4,6,8,16,24,26],date:"2026-12-31",cost:6,note:"",extra:"",source:"manual",createdAt:"2026-12-31"}));
 store.dispatch(saveDraw({mode:"megasena",contest:3100,date:"01/01/2027",numbers:[1,3,9,26,45,54],second:[],prizes:[],nextDate:"",nextPrize:0,accumulated:false,extra:"",source:"caixa",updatedAt:"2027-01-01T12:00:00Z"}));
 const noop=()=>{};
 const html=renderToStaticMarkup(<Provider store={store}><Pools pendingFocus={{poolId:pool.id}} memberships={{items:[],friends:[],loading:false,failed:false,refresh:async()=>{}}} onMemberRemove={noop} onGameShare={noop} onShare={noop} onRegister={noop} onEditGame={noop} onReviewGame={noop}/></Provider>);
 expect(html).toContain("Não premiado");
 expect(html).toContain('class="ball hit" title="26 sorteado" aria-label="26 sorteado">26');
 expect(html).toContain("1 acerto · ");expect(html).toContain("Sem premiação");
});

it("sorts the entire pool by hits rather than by creation date",()=>{
 const pool={id:"pool-order-test",name:"Bolão ordenado",totalShares:1,note:"",createdAt:"2026-12-31",participants:[]};
 store.dispatch(savePool(pool));
 const base={poolId:pool.id,mode:"megasena" as const,contest:3100,date:"2026-12-31",cost:6,note:"",extra:"",source:"manual" as const};
 store.dispatch(saveGame({...base,id:"order-zero",numbers:[4,6,8,16,24,60],createdAt:"2026-12-31T12:00:00Z"}));
 store.dispatch(saveGame({...base,id:"order-one",numbers:[4,6,8,16,24,26],createdAt:"2026-12-31T11:00:00Z"}));
 store.dispatch(saveGame({...base,id:"order-three",numbers:[1,3,9,16,24,60],createdAt:"2026-12-31T10:00:00Z"}));
 store.dispatch(saveDraw({mode:"megasena",contest:3100,date:"01/01/2027",numbers:[1,3,9,26,45,54],second:[],prizes:[],nextDate:"",nextPrize:0,accumulated:false,extra:"",source:"caixa",updatedAt:"2027-01-01T12:00:00Z"}));
 const noop=()=>{};
 const html=renderToStaticMarkup(<Provider store={store}><Pools pendingFocus={{poolId:pool.id}} memberships={{items:[],friends:[],loading:false,failed:false,refresh:async()=>{}}} onMemberRemove={noop} onGameShare={noop} onShare={noop} onRegister={noop} onEditGame={noop} onReviewGame={noop}/></Provider>);
 expect(html.indexOf("3 acertos ·")).toBeGreaterThan(-1);
 expect(html.indexOf("3 acertos ·")).toBeLessThan(html.indexOf("1 acerto ·"));
 expect(html.indexOf("1 acerto ·")).toBeLessThan(html.indexOf("0 acertos ·"));
});
