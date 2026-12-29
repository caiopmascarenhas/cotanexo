import {useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {useAccount} from "./AccountWorkspace";
import {useAppDispatch,useAppSelector,useAppStore} from "../app/hooks";
import {deletePool,deletePoolAndGames,gameSelectors} from "../features/vault";
import {money,type Game} from "../domain/lotteries";
import type {Pool} from "../domain/pools";
import {canonical} from "../services/vaultMerge";
import {Modal} from "./Shared";
import {ActionButton} from "./Feedback/Feedback";
import "./Cleanup/cleanup.css";

export default function DeletePool({pool,close,onDeleted}:{pool:Pool;close:()=>void;onDeleted:()=>void}){
 const {t}=useTranslation(),account=useAccount(),dispatch=useAppDispatch(),store=useAppStore();
 const allGames=useAppSelector(s=>gameSelectors.selectAll(s.vault));
 const linked=allGames.filter(g=>g.poolId===pool.id);
 const [review,setReview]=useState(()=>({pool,games:linked}));
 const [choice,setChoice]=useState<"keep"|"delete"|null>(()=>linked.length?null:"keep");
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const attempted=useRef(false);
 const savedChoice=useRef<"keep"|"delete"|null>(null);
 const total=review.games.reduce((sum,g)=>sum+Math.round(g.cost*100),0)/100;
 async function remove(){
  if(!choice||busy)return;
  setBusy(true);setError("");
  try{
   if(account&&!await account.refresh())throw Error("sync");
   const vault=store.getState().vault,current=vault.pools.entities[pool.id];
   const actual=gameSelectors.selectAll(vault).filter(g=>g.poolId===pool.id);
   const expected=(g:Game)=>vault.entities[g.id];
   const matches=()=>savedChoice.current==="delete"?review.games.every(g=>!expected(g)):review.games.every(g=>!!expected(g)&&!expected(g)?.poolId);
   if(!current){
    if(attempted.current&&matches()){onDeleted();return;}
    setError("Este registro foi alterado em outra sessão. Reabra a edição para continuar.");return;
   }
   const equal=actual.length===review.games.length&&review.games.every(g=>actual.some(a=>a.id===g.id&&canonical(a)===canonical(g)));
   if(canonical(current)!==canonical(review.pool)||!equal){
    setReview({pool:current,games:actual});setChoice(actual.length?null:"keep");attempted.current=false;savedChoice.current=null;
    setError("A seleção mudou após uma atualização. Confira a nova quantidade e confirme novamente.");return;
   }
   attempted.current=true;savedChoice.current=choice;
   dispatch(choice==="delete"?deletePoolAndGames(pool.id):deletePool(pool.id));
   if(account&&!await account.flush())throw Error("sync");
   const latest=store.getState().vault;
   if(latest.pools.entities[pool.id]||(choice==="delete"&&review.games.some(g=>latest.entities[g.id]))||(choice==="keep"&&review.games.some(g=>latest.entities[g.id]?.poolId===pool.id)))throw Error("sync");
   onDeleted();
  }catch{setError("Não foi possível confirmar a exclusão. Tente novamente para sincronizar.");}finally{setBusy(false);}
 }
 return <Modal title={t("Excluir bolão?")} closeDisabled={busy} close={close}>
  <div className="form">
   <h3>{review.pool.name}</h3>
   <p>{t("{{count}} jogo(s) no bolão",{count:review.games.length})} · {money(total)}</p>
   {!!review.games.length&&<fieldset className="cleanup-fieldset">
    <legend>{t("O que fazer com os jogos deste bolão?")}</legend>
    <label className={"cleanup-option "+(choice==="delete"?"active":"")}><input type="radio" name="pool-delete" checked={choice==="delete"} disabled={busy||attempted.current} onChange={()=>setChoice("delete")}/><span><b>{t("Excluir bolão e jogos")}</b><small>{t("Remove também os jogos de Meus jogos e reduz o valor registrado.")}</small></span></label>
    <label className={"cleanup-option "+(choice==="keep"?"active":"")}><input type="radio" name="pool-delete" checked={choice==="keep"} disabled={busy||attempted.current} onChange={()=>setChoice("keep")}/><span><b>{t("Manter jogos individuais")}</b><small>{t("Desvincula os jogos e mantém o valor registrado na conta.")}</small></span></label>
   </fieldset>}
   <p>{t("Os participantes e o rateio do bolão serão removidos. Os arquivos originais serão preservados.")}</p>
   {error&&<p className="notice warning" role="alert">{t(error)}</p>}
   <div className="modal-actions"><button className="secondary" disabled={busy} onClick={close}>{t("Cancelar")}</button><ActionButton className="danger" busy={busy} disabled={!choice} onClick={()=>void remove()}>{choice==="delete"?t("Excluir bolão e jogos"):t("Excluir bolão")}</ActionButton></div>
  </div>
 </Modal>;
}
