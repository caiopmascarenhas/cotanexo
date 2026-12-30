import {useCallback,useEffect,useRef,useState} from "react";
import {Users,UserPlus,Trash2} from "lucide-react";
import {useTranslation} from "react-i18next";
import {listOwnedActiveInvites,INVITATIONS_CHANGED,type Invite,type Target} from "../services/invitations";
import {INBOX_CHANGED} from "../services/inbox";
import {listFriends,type Friend} from "../services/friends";
import {isManualParticipant,type Pool} from "../domain/pools";
import type {Game} from "../domain/lotteries";
import {ActionButton} from "./Feedback/Feedback";
import {MemberStatus} from "./MemberStatus";
import {Skeleton} from "./Skeleton/Skeleton";
import "./itemParticipants.css";

export type ParticipantRemoval={target:Target;name:string;inviteId?:string;memberId?:string};
export type Memberships={items:Invite[];friends:Friend[];loading:boolean;failed:boolean;refresh:()=>Promise<void>};
export function useMemberships(userId:string|undefined,enabled=true):Memberships{
 const [items,setItems]=useState<Invite[]>([]),[friends,setFriends]=useState<Friend[]>([]),[loading,setLoading]=useState(true),[failed,setFailed]=useState(false);
 const generation=useRef(0);
 const load=useCallback(async(visible=false)=>{
  if(!userId||!enabled)return;
  const request=++generation.current;
  if(visible)setLoading(true);
  try{const [rows,contacts]=await Promise.all([listOwnedActiveInvites(userId),listFriends().catch(()=>[])]);if(request===generation.current){setItems(rows);setFriends(contacts);setFailed(false);}}
  catch{if(request===generation.current)setFailed(true);}
  finally{if(request===generation.current)setLoading(false);}
 },[userId,enabled]);
 useEffect(()=>{
  if(!userId||!enabled)return;
  setItems([]);void load(true);
  const update=()=>{if(document.visibilityState==="visible")void load();};
  const timer=setInterval(update,15000);
  window.addEventListener("focus",update);window.addEventListener(INVITATIONS_CHANGED,update);window.addEventListener(INBOX_CHANGED,update);
  return()=>{++generation.current;clearInterval(timer);window.removeEventListener("focus",update);window.removeEventListener(INVITATIONS_CHANGED,update);window.removeEventListener(INBOX_CHANGED,update);};
 },[userId,enabled,load]);
 return {items,friends,loading:!enabled||loading,failed,refresh:()=>load(true)};
}
export function invitesFor(items:Invite[],target:Target){return items.filter(i=>i.kind===target.kind&&i.item_id===target.id&&i.status!=="declined"&&i.status!=="revoked");}
export function ItemParticipants({target,memberships,onAdd,onRemove,pool,game,showPoolMembers=false,excludePoolMembers=false}:{
 target:Target;memberships:Memberships;onAdd:(target:Target)=>void;onRemove:(member:ParticipantRemoval)=>void;pool?:Pool;game?:Game;showPoolMembers?:boolean;excludePoolMembers?:boolean;
}){
 const {t}=useTranslation();
 const local=target.kind==="game"?game?.manualParticipants??[]:showPoolMembers?pool?.participants??[]:[];
 const [expanded,setExpanded]=useState(false);
 const matching=new Set((pool?.participants??[]).flatMap(p=>{const email=memberships.friends.find(f=>f.id===p.id)?.email;return email?[email.toLowerCase()]:[];}));
 const items=invitesFor(memberships.items,target).filter(i=>!excludePoolMembers&&!showPoolMembers||!matching.has(i.recipient_email.toLowerCase()));
 const title=target.kind==="game"?(game?.poolId?"Participantes adicionais do jogo":"Participantes do jogo"):excludePoolMembers?"Acesso compartilhado ao bolão":"Participantes do bolão";
 if(game?.poolId&&!local.length&&!items.length&&!memberships.loading&&!memberships.failed)return <section className="item-participants"><button className="text-btn" type="button" onClick={()=>onAdd(target)}><UserPlus size={16}/>{t("Adicionar participante só a este jogo")}</button></section>;
 const limit=showPoolMembers&&!expanded?3:local.length;
 return <section className="item-participants" aria-label={t(title)}>
  <div className="spread item-participants-head"><h4><Users size={16}/>{t(title)}</h4><button type="button" className="text-btn" onClick={()=>onAdd(target)}><UserPlus size={16}/>{t(excludePoolMembers?"Compartilhar":"Gerenciar")}</button></div>
  {memberships.loading&&!items.length?<div className="item-participant-row" aria-busy="true"><Skeleton width={34} height={34} round/><div className="item-participant-info"><Skeleton width="70%" height={15}/><Skeleton width="45%" height={12}/></div><Skeleton width={36} height={36}/></div>:<>
  {memberships.failed&&<div className="spread"><small>{t("Não foi possível consultar os convites.")}</small><ActionButton type="button" className="text-btn" busy={memberships.loading} onClick={()=>void memberships.refresh()}>{t("Atualizar")}</ActionButton></div>}
  {!items.length&&!local.length&&!memberships.failed&&!memberships.loading&&<small className="muted">{t(excludePoolMembers?"Nenhum convidado adicional.":"Nenhum participante vinculado.")}</small>}
  {items.map(i=><div className={"item-participant-row"+(memberships.loading?" skeleton-mask":"")} key={i.id} inert={memberships.loading} aria-busy={memberships.loading}>
   <span className="item-participant-avatar" aria-hidden="true">{(i.recipient_nickname||i.recipient_email).slice(0,2).toUpperCase()}</span>
   <div className="item-participant-info"><b>{i.recipient_nickname||i.recipient_email}</b>{i.recipient_nickname&&<small>{i.recipient_email}</small>}<MemberStatus paid={i.paid} status={i.status}/></div>
   <button type="button" className="icon-btn member-remove" title={t("Remover participante")} aria-label={t("Remover participante")+": "+(i.recipient_nickname||i.recipient_email)} onClick={()=>onRemove({target,name:i.recipient_nickname||i.recipient_email,inviteId:i.id})}><Trash2 size={17}/></button>
  </div>)}</>}
  {local.slice(0,limit).map(p=><div key={p.id} className="item-participant-row"><span className="item-participant-avatar">{p.name.slice(0,2).toUpperCase()}</span><div className="item-participant-info"><b>{p.name}</b>{(target.kind==="game"||("shares" in p&&isManualParticipant(p)))&&<small>{t("Cadastro manual")}</small>}<MemberStatus paid={p.contributionPaid} status={invitesFor(memberships.items,target).find(i=>i.recipient_email.toLowerCase()===memberships.friends.find(f=>f.id===p.id)?.email.toLowerCase())?.status}/></div><button className="icon-btn member-remove" type="button" aria-label={t(target.kind==="pool"?"Remover do bolão":"Remover participante")+": "+p.name} title={t(target.kind==="pool"?"Remover do bolão":"Remover participante")} onClick={()=>onRemove({target,name:p.name,memberId:p.id})}><Trash2 size={17}/></button></div>)}
 {showPoolMembers&&local.length>3&&<button type="button" className="text-btn" onClick={()=>setExpanded(v=>!v)}>{expanded?t("Mostrar menos"):t("Ver todos os participantes ({{count}})",{count:local.length})}</button>}
 </section>;
}
