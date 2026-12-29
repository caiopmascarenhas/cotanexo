import {snapshotSchema,type Snapshot} from "../features/vault";
import {key,type Draw} from "../domain/lotteries";
import {poolSchema,type Pool} from "../domain/pools";
export const EMPTY_SNAPSHOT:Snapshot={version:1,games:[],pools:[],draws:[]};
export function canonical(value:unknown):string|undefined{
 return JSON.stringify(value,(_key,item:unknown)=>item&&typeof item==="object"&&!Array.isArray(item)
  ?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item);
}
const equal=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
type MergeResult={snapshot:Snapshot;conflicts:number};
type Resolver<T>=(base:T,local:T,remote:T)=>T;
export function mergeVault(base:Snapshot,local:Snapshot,remote:Snapshot):MergeResult{
 let conflicts=0;
 // A remote deletion is never undone by a stale edit. A local deletion is
 // propagated only when the remote record was unchanged.
 function choose<T>(b:T|undefined,l:T|undefined,r:T|undefined,resolve?:Resolver<T>):T|undefined{
  if(equal(l,b))return r;
  if(equal(r,b)||equal(l,r))return l;
  if(b!==undefined&&l!==undefined&&r!==undefined&&resolve)return resolve(b,l,r);
  conflicts++;return r;
 }
 function keyed<T>(b:T[],l:T[],r:T[],id:(item:T)=>string,resolve?:Resolver<T>):T[]{
  const bm=new Map(b.map(x=>[id(x),x])),lm=new Map(l.map(x=>[id(x),x])),rm=new Map(r.map(x=>[id(x),x]));
  const ids=new Set([...rm.keys(),...lm.keys(),...bm.keys()]);
  return [...ids].flatMap(k=>{const x=choose(bm.get(k),lm.get(k),rm.get(k),resolve);return x===undefined?[]:[x];});
 }
 function pool(b:Pool,l:Pool,r:Pool):Pool{
  const combined={
   ...r,
   name:choose(b.name,l.name,r.name),
   note:choose(b.note,l.note,r.note),
   agreement:choose(b.agreement,l.agreement,r.agreement),
   totalShares:choose(b.totalShares,l.totalShares,r.totalShares),
   contributionMode:choose(b.contributionMode,l.contributionMode,r.contributionMode),
   equalContributionCents:choose(b.equalContributionCents,l.equalContributionCents,r.equalContributionCents),
   participants:keyed(b.participants,l.participants,r.participants,p=>p.id),
   transactions:keyed(b.transactions??[],l.transactions??[],r.transactions??[],p=>p.id),
  };
  const valid=poolSchema.safeParse(combined);
  if(!valid.success){conflicts++;return r;}
  return valid.data;
 }
 function draw(l:Draw,r:Draw):Draw{
  // Results are a cache, not a user-owned draft. Prefer official data to manual,
  // otherwise the cloud wins a simultaneous correction.
  const rank=(x:Draw)=>x.source==="caixa"?2:x.source==="guidi"?1:0;
  return rank(l)>rank(r)||rank(l)===rank(r)&&l.updatedAt.localeCompare(r.updatedAt)>0?l:r;
 }
 const pools=keyed(base.pools,local.pools,remote.pools,p=>p.id,pool);
 const games=keyed(base.games,local.games,remote.games,g=>g.id).map(g=>{
  // If a pool was deleted, concurrent game edits cannot recreate its link.
  if(g.poolId&&!pools.some(p=>p.id===g.poolId)){const {poolId,poolAllocation,...rest}=g;return rest;}
  return g;
 });
 const cached=new Map(remote.draws.map(d=>[key(d.mode,d.contest),d]));
 for(const d of local.draws){const id=key(d.mode,d.contest);const existing=cached.get(id);cached.set(id,existing?draw(d,existing):d);}
 const draws=[...cached.values()];
 const valid=snapshotSchema.safeParse({version:1,pools,games,draws});
 if(!valid.success)return {snapshot:remote,conflicts:conflicts+1};
 return {snapshot:valid.data,conflicts};
}
