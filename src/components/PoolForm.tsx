import {ActionButton,PaymentSwitch} from "./Feedback/Feedback";
import ParticipantForm,{type Person} from "./ParticipantForm";
import {useAccount} from "./AccountWorkspace";
import {inviteAfterSave} from "../services/inviteAfterSave";
import { formatMessage, type LocalizedMessage } from "../i18n/messages";
import {useTranslation} from "react-i18next";
import "../screens/Pools/Form/Form.i18n";
import { useState } from "react";
import { Trash2,UserRoundPlus } from "lucide-react";
import { Modal } from "./Shared";
import { Select } from "./Pickers";
import { divisionFields,isManualParticipant,newManualParticipant,poolSchema,suggestedEqualContribution,cents, type Pool, type Participant } from "../domain/pools";
import { useAppDispatch,useAppStore,useAppSelector } from "../app/hooks";
import {EMPTY_SNAPSHOT,mergeVault} from "../services/vaultMerge";
import { savePool } from "../features/vault";
import {money} from "../domain/lotteries";
import {usesShares,isCustom,type DivisionMode} from "../domain/poolDivision";
import "./poolDivision.css";
import "./manualParticipants.css";
import {uniqueParticipantNames} from "../domain/participantDetection";

export default function PoolForm({
  pool,
  close,
  onSaved,
  suggestedParticipants=[],
  participantsOnly=false,
}: {
  pool?: Pool;
  suggestedParticipants?: string[];
  participantsOnly?:boolean;
  close: () => void;
  onSaved: (id: string) => void;
}) {
  const {t}=useTranslation("screens.pools.form");
  const {t:common}=useTranslation();
  const [originalPool]=useState(pool);
  const dispatch = useAppDispatch();
  const store=useAppStore();
  const account=useAccount();
  const linkedGames=useAppSelector(s=>s.vault.entities);
  const initialEqual=pool?suggestedEqualContribution(pool,Object.values(store.getState().vault.entities)):undefined;
  const [equalAmount,setEqualAmount]=useState(()=>initialEqual===undefined?"":String(initialEqual/100));
  const [busy,setBusy]=useState(false);
  const [id]=useState(()=>pool?.id??crypto.randomUUID());
  const [people,setPeople]=useState<Person[]>([]);
  const [name, setName] = useState(pool?.name ?? "");
  const [shares, setShares] = useState(String(pool?.totalShares ?? ""));
  const [contributionMode,setContributionMode] = useState<DivisionMode>(pool?(pool.contributionMode??"shares"):"equal_split");
  const [agreement,setAgreement]=useState(pool?.agreement??"");
  const [note, setNote] = useState(pool?.note ?? "");
  const [participants, setParticipants] = useState<Participant[]>(
    ()=>[...(pool?.participants??[]),...uniqueParticipantNames(suggestedParticipants,pool?.participants.map(p=>p.name)).slice(0,500-(pool?.participants.length??0)).map(newManualParticipant)],
  );
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const [newManualId,setNewManualId]=useState<string>();
  const shareBased=usesShares(contributionMode);
  const custom=isCustom(contributionMode);
  const total = participants.reduce((s,p)=>s+p.shares,0);
  const linkedCost=Object.values(linkedGames).filter(g=>g.poolId===id).reduce((sum,g)=>sum+cents(g.cost),0);
  const equalCents=equalAmount.trim()===""?undefined:Math.round(Number(equalAmount)*100);
  const planned=contributionMode==="equal_split"?(equalCents??(participants.length?Math.round(linkedCost/participants.length):0))*participants.length:participants.reduce((sum,p)=>sum+(p.contributionWeight??0),0);
  const ownerId=account?"owner:"+account.user.id:undefined;
  const ownerName=String(account?.user.user_metadata?.nickname||account?.user.user_metadata?.name||account?.user.email||"").slice(0,100);
  const addManual=()=>{if(busy||participants.length>=500)return;const p=newManualParticipant();setParticipants(old=>old.length>=500?old:[...old,p]);setNewManualId(p.id);};
  const remove=(id:string)=>{setParticipants(old=>old.filter(m=>m.id!==id));setPeople(old=>old.filter(p=>p.id!==id));};
  const add=(id:string,name:string)=>setParticipants(old=>old.some(p=>p.id===id)?old:[...old,{id,name,shares:1,contributionPaid:false}]);
  const update = (id: string, patch: Partial<Participant>) =>
    setParticipants((ps) =>
      ps.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    );
  const details=(p:Participant)=><>
    {shareBased&&<label>{t("label14")}<input required type="number" min="1" max="1000000" step="1" inputMode="numeric" value={p.shares||""} onChange={e=>update(p.id,{shares:Number(e.target.value)})}/></label>}
    {custom&&<label>{t(contributionMode==="custom_split"?"individualAmount":"weight")}<input required type="number" min="0" max="1000000000" step="0.01" inputMode="decimal" value={p.contributionWeight===undefined?"":p.contributionWeight/100} onChange={e=>update(p.id,{contributionWeight:e.target.value===""?undefined:Math.round(Number(e.target.value)*100)})}/></label>}
    <PaymentSwitch checked={p.contributionPaid} label={t("label15")} disabled={busy} onChange={contributionPaid=>update(p.id,{contributionPaid})}/>
  </>;
  return (
    <Modal title={participantsOnly?common("Gerenciar participantes do bolão"):pool?t("label0"):t("label1")} closeDisabled={busy} close={close}>
      <form
        className="form"
        onSubmit={async(e) => {
          e.preventDefault();
          if(busy)return;
          const parsed = poolSchema.safeParse({
            id,
            name,
            ...divisionFields(contributionMode,Number(shares),participants),
            equalContributionCents:contributionMode==="equal_split"?equalCents:undefined,
            note,agreement,transactions:pool?.transactions,
            createdAt: pool?.createdAt ?? new Date().toISOString(),
          });
          if (custom && (participants.length>0&&(!participants.some(p=>(p.contributionWeight??0)>0)||participants.some(p=>p.contributionWeight===undefined))||(shareBased&&total!==Number(shares)))) { setError({key:"customError",ns:"screens.pools.form"}); return; }
          if (!parsed.success) {
            const issue = parsed.error.issues[0];
            setError(issue?.code === "custom" ? {key:issue.message} : {key:"label2",ns:"screens.pools.form"});
            return;
          }
          setBusy(true);setError(null);
          try{
            let candidate=parsed.data;
            if(pool){
              if(account&&!await account.refresh())throw Error("sync");
              const current=store.getState().vault.pools.entities[id];
              if(!current){setError({key:"Este registro foi alterado em outra sessão. Reabra a edição para continuar."});return;}
              const merged=mergeVault({...EMPTY_SNAPSHOT,pools:[originalPool??pool]},{...EMPTY_SNAPSHOT,pools:[candidate]},{...EMPTY_SNAPSHOT,pools:[current]});
              if(!merged.snapshot.pools.length||merged.conflicts){setError({key:"Este registro foi alterado em outra sessão. Reabra a edição para continuar."});return;}
              candidate=merged.snapshot.pools[0];
            }
            dispatch(savePool(candidate));
            if(account&&!await account.flush())throw Error("sync");
            const current=store.getState().vault.pools.entities[id];
            if(!current||(candidate.equalContributionCents!==undefined&&current.equalContributionCents!==candidate.equalContributionCents)||candidate.participants.some(p=>!current.participants.some(m=>m.id===p.id&&m.name===p.name&&m.contributionPaid===p.contributionPaid&&m.shares===p.shares&&m.contributionWeight===p.contributionWeight))||originalPool?.participants.some(p=>!candidate.participants.some(m=>m.id===p.id)&&current.participants.some(m=>m.id===p.id)))throw Error("removed");
            if(!await inviteAfterSave(account?.flush,[{kind:"pool",id}],people.filter(p=>current.participants.some(m=>m.id===p.id)).map(p=>({...p,paid:current.participants.find(m=>m.id===p.id)?.contributionPaid??false}))))throw Error("invite");
            onSaved(id);close();
          }catch{setError({key:"Não foi possível concluir. Confira os dados e tente novamente."});}finally{setBusy(false);}
        }}
      >
        {participantsOnly?<h3>{pool?.name}</h3>:<><p>{t("label3")}</p><label>
          {t("label4")}
          <input
            required
            maxLength={120}
            placeholder={t("label5")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label></>}
        <label>{t("contributionMode")}
          <Select value={contributionMode} onChange={e=>{const mode=e.target.value as DivisionMode;setContributionMode(mode);if(mode==="equal_split"&&!equalAmount&&participants.length&&linkedCost>0)setEqualAmount(String(Math.round(linkedCost/participants.length)/100));setError(null);}}>
            <option value="equal_split">{t("equalCosts")}</option>
            <option value="shares">{t("byShares")}</option>
            <option value="custom_split">{t("customCosts")}</option>
            {pool?.contributionMode==="equal"&&<option value="equal">{t("legacyEqual")}</option>}
            {pool?.contributionMode==="custom"&&<option value="custom">{t("legacyCustom")}</option>}
          </Select>
          <small>{t(contributionMode==="equal_split"?"equalHint":contributionMode==="custom_split"?"customHint":contributionMode==="shares"?"sharesHint":"legacyHint")}</small>
        </label>
        {contributionMode==="equal_split"&&<label>{t("equalAmount")}<input type="number" min="0" max="1000000000" step="0.01" inputMode="decimal" value={equalAmount} required={initialEqual!==undefined} disabled={busy} placeholder={t("equalAmountPlaceholder")} onChange={e=>setEqualAmount(e.target.value)}/><small>{t("equalAmountHint")}</small></label>}
        {shareBased&&<label>
          {t("label6")}
          <input required type="number" min="1" max="1000000" step="1" inputMode="numeric" placeholder={t("label7")} value={shares} onChange={e=>setShares(e.target.value)}/>
          <small>{t("label8")}</small>
        </label>}
        <div className="spread"><h3>{common("Participantes")}</h3><span className={"status "+(shareBased&&(!shares||total>Number(shares))?"pending":"")}>{shareBased?t("shareCount",{total,shares:shares||"—"}):t("memberCount",{count:participants.length})}</span></div>
        <section className="form participant-category">
          <div><h3>{common("Pessoas sem conta")}</h3><small>{t("manualHint")}</small></div>
          <div className="manual-participant-add"><button type="button" className="secondary wide" disabled={busy||participants.length>=500} onClick={addManual}><UserRoundPlus size={18}/>{t("addManual")}</button></div>
          {participants.filter(isManualParticipant).map(p=><div className="participant-editor form" key={p.id}>
            <div className="spread"><span className="status">{t("manualBadge")}</span><button type="button" className="icon-btn" disabled={busy} aria-label={t("label11")+(p.name||t("manualBadge"))} onClick={()=>remove(p.id)}><Trash2 size={17}/></button></div>
            <label>{t("label12")}<input required maxLength={100} autoFocus={p.id===newManualId} value={p.name} disabled={busy} placeholder={t("label13")} onChange={e=>update(p.id,{name:e.target.value})}/></label>{details(p)}
          </div>)}
        </section>
        <section className="form participant-category">
        <ParticipantForm title={common("Amigos da sua lista")} people={people} onChange={setPeople} selectedIds={participants.map(p=>p.id)} showPayment={false}
          onToggle={(f,checked)=>{if(checked){add(f.id,f.nickname);setPeople(old=>[...old.filter(p=>p.id!==f.id),f]);}else remove(f.id);}}
          beforeList={<><small>{common("Amigos selecionados recebem um convite para acessar o bolão.")}</small>{ownerId&&<div className="participant-editor friend-select"><label className="check-label"><input type="checkbox" checked={participants.some(p=>p.id===ownerId)} onChange={e=>e.target.checked?add(ownerId,ownerName):remove(ownerId)}/><span className="friends-info">{t("includeOrganizer")}</span></label>{participants.find(p=>p.id===ownerId)&&<div className="selected-member-fields">{details(participants.find(p=>p.id===ownerId)!)}</div>}</div>}</>}
          selectedContent={memberId=>{const p=participants.find(m=>m.id===memberId);return p?details(p):null;}}
          unlistedContent={friendIds=>participants.filter(p=>!isManualParticipant(p)&&p.id!==ownerId&&!friendIds.includes(p.id)).map(p=><div className="participant-editor" key={p.id}><div className="spread"><b>{p.name}</b><button type="button" className="icon-btn" disabled={busy} aria-label={t("label11")+p.name} onClick={()=>remove(p.id)}><Trash2 size={17}/></button></div>{details(p)}</div>)}
        /></section>
        {(contributionMode==="equal_split"||contributionMode==="custom_split")&&<div className="notice"><strong>{t("plannedAmount",{value:money(planned/100)})}</strong><small>{t("actualCost",{value:money(linkedCost/100)})}</small>{planned!==linkedCost&&<small>{t(planned>linkedCost?"plannedSurplus":"plannedDeficit",{value:money(Math.abs(planned-linkedCost)/100)})}</small>}</div>}
        {!participantsOnly&&<>
        <label>
          {t("label17")}
          <textarea
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("label18")}
          />
        </label>
        <label>{t("agreement")}<textarea rows={4} maxLength={5000} value={agreement} onChange={e=>setAgreement(e.target.value)}/></label>
        </>}
        {pool&&<small>{t("historyHint")}</small>}
        {error && (
          <p role="alert" className="error">
            {formatMessage(error)}
          </p>
        )}
        <ActionButton type="submit" className="primary wide" busy={busy}>
          {participantsOnly?common("Salvar participantes"):t("label19")}
        </ActionButton>
      </form>
    </Modal>
  );
}
