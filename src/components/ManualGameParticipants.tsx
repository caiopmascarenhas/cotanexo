import {useState} from "react";
import {useTranslation} from "react-i18next";
import {Trash2,UserRoundPlus,Users} from "lucide-react";
import {gameSchema,newManualGameParticipant,type Game,type ManualGameParticipant} from "../domain/lotteries";
import {useAppDispatch,useAppStore} from "../app/hooks";
import {saveGame} from "../features/vault";
import {useAccount} from "./AccountWorkspace";
import {canonical} from "../services/vaultMerge";
import {ActionButton,PaymentSwitch} from "./Feedback/Feedback";
import {Modal} from "./Shared";
import "./manualParticipants.css";

export function ManualGameParticipantFields({people,onChange,disabled=false}:{people:ManualGameParticipant[];onChange:(people:ManualGameParticipant[])=>void;disabled?:boolean}){
 const {t}=useTranslation();
 const update=(id:string,patch:Partial<ManualGameParticipant>)=>onChange(people.map(p=>p.id===id?{...p,...patch}:p));
 return <section className="form participant-category">
  <div><h3>{t("Pessoas sem conta")}</h3><small>{t("Cadastre pelo nome, sem precisar de amizade ou e-mail. Não será enviado convite.")}</small></div>
  <button type="button" className="secondary wide" disabled={disabled||people.length>=500} onClick={()=>onChange([...people,newManualGameParticipant()])}><UserRoundPlus size={18}/>{t("Adicionar participante manualmente")}</button>
  {people.map(p=><div className="participant-editor form" key={p.id}>
   <div className="spread"><span className="status">{t("Cadastro manual")}</span><button type="button" className="icon-btn" disabled={disabled} aria-label={t("Remover participante")+": "+p.name} onClick={()=>onChange(people.filter(old=>old.id!==p.id))}><Trash2 size={17}/></button></div>
   <label>{t("Nome ou apelido")}<input required disabled={disabled} maxLength={100} placeholder={t("Nome ou apelido")} value={p.name} onChange={e=>update(p.id,{name:e.target.value})}/></label>
   <PaymentSwitch checked={p.contributionPaid} label={t("Pagamento confirmado")} disabled={disabled} onChange={contributionPaid=>update(p.id,{contributionPaid})}/>
  </div>)}
 </section>;
}

export default function ManualGameParticipants({game,close,onInvite}:{game:Game;close:()=>void;onInvite:()=>void}){
 const {t}=useTranslation(),account=useAccount(),dispatch=useAppDispatch(),store=useAppStore();
 const [original]=useState(()=>game.manualParticipants??[]);
 const [people,setPeople]=useState(()=>original.map(p=>({...p})));
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 const changed=canonical(original)!==canonical(people);
 async function save(){
  if(busy)return;setBusy(true);setError(false);
  try{
   if(account&&!await account.refresh())throw Error("sync");
   const current=store.getState().vault.entities[game.id];
   if(!current)throw Error("removed");
   const parsed=gameSchema.safeParse({...current,manualParticipants:people});
   if(!parsed.success)throw Error("validation");
   if(canonical(current.manualParticipants??[])!==canonical(original)&&canonical(current.manualParticipants??[])!==canonical(parsed.data.manualParticipants??[]))throw Error("conflict");
   dispatch(saveGame(parsed.data));
   if(account&&!await account.flush())throw Error("sync");
   if(canonical(store.getState().vault.entities[game.id]?.manualParticipants??[])!==canonical(parsed.data.manualParticipants??[]))throw Error("sync");
   close();
  }catch{setError(true);}finally{setBusy(false);}
 }
 return <Modal title={t(game.poolId?"Participantes adicionais do jogo":"Gerenciar participantes do jogo")} closeDisabled={busy} close={close}>
  <form className="form" onSubmit={e=>{e.preventDefault();void save();}}>
   {game.poolId&&<p className="notice">{t("Estas pessoas participam somente deste jogo, não do rateio do bolão.")}</p>}
   <ManualGameParticipantFields people={people} onChange={setPeople} disabled={busy}/>
   {error&&<p role="alert" className="error">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}
   <ActionButton className="primary wide" type="submit" busy={busy} disabled={!changed||people.some(p=>!p.name.trim())}>{t("Salvar participantes")}</ActionButton>
   <section className="form participant-category"><div><h3>{t("Amigos da sua lista")}</h3><small>{t("Amigos aceitos podem receber acesso ao jogo pelo aplicativo.")}</small></div><button type="button" className="secondary wide" disabled={busy||changed} onClick={onInvite}><Users size={18}/>{t("Convidar amigos")}</button>{changed&&<small>{t("Salve as alterações antes de enviar convites.")}</small>}</section>
  </form>
 </Modal>;
}
