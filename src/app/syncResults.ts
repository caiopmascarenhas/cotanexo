import {store} from "./store";
import {gameSelectors} from "../features/vault";
import {pendingTargets} from "../domain/synchronization";
import {lotteryApi} from "../services/lotteryApi";
import {assess,key,contestMode,type Game} from "../domain/lotteries";
const lastAttempt=new Map<string,number>();
let active:Promise<{updated:number;errors:number;newWinners:number}>|undefined;
export function syncResults({manual=false,poolId,additionalGames=[]}:{manual?:boolean;poolId?:string;additionalGames?:Game[]}={}):Promise<{updated:number;errors:number;newWinners:number}>{
  if(active)return manual?active.then(()=>syncResults({manual,poolId,additionalGames})):active;
  active=(async()=>{
    let updated=0,errors=0;
    const state=store.getState().vault;
    const games=[...gameSelectors.selectAll(state).filter(g=>!poolId||g.poolId===poolId),...additionalGames];
    const previous=new Set(games.filter(g=>assess(g,state.draws[key(g.mode,g.contest)]).status==="won").map(g=>g.id));
    // For records without a draw date, first retrieve the latest published result of that modality.
    if(!manual){
      const unknown=new Set(games.filter(g=>!g.drawDate&&!g.manual&&!state.draws[key(g.mode,g.contest)]).map(g=>contestMode(g.mode,g.contest)));
      for(const mode of unknown){
        const id="latest:"+mode;if(Date.now()-(lastAttempt.get(id)??0)<15*60_000)continue;
        lastAttempt.set(id,Date.now());
        const request=store.dispatch(lotteryApi.endpoints.getDraw.initiate({mode},{subscribe:false}));
        try{await request.unwrap();}catch{}finally{request.unsubscribe();}
      }
    }
    const targets=pendingTargets(games,store.getState().vault.draws,undefined,manual).filter(g=>manual||Date.now()-(lastAttempt.get(key(g.mode,g.contest))??0)>=15*60_000);
    let cursor=0;
    async function worker(){
      while(cursor<targets.length){
        const target=targets[cursor++];lastAttempt.set(key(target.mode,target.contest),Date.now());
        const req=store.dispatch(lotteryApi.endpoints.getDraw.initiate(target,{subscribe:false,forceRefetch:true}));
        try{await req.unwrap();updated++;}catch{errors++;}finally{req.unsubscribe();}
      }
    }
    await Promise.all(Array.from({length:Math.min(3,targets.length)},worker));
    const v=store.getState().vault;
    return {updated,errors,newWinners:games.filter(g=>!previous.has(g.id)&&assess(g,v.draws[key(g.mode,g.contest)]).status==="won").length};
  })().finally(()=>{active=undefined;});
  return active;
}
