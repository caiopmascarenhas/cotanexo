import {ActionButton,PaymentSwitch} from "./Feedback/Feedback";
import ParticipantForm,{type Person} from "./ParticipantForm";
import {useAccount} from "./AccountWorkspace";
import {inviteAfterSave} from "../services/inviteAfterSave";
import { formatMessage, type LocalizedMessage } from "../i18n/messages";
import {useTranslation} from "react-i18next";
import "../screens/Pools/Form/Form.i18n";
import { useState } from "react";
import { Trash2, Users } from "lucide-react";
import { Modal } from "./Shared";
import { Select } from "./Pickers";
import { poolSchema, type Pool, type Participant } from "../domain/pools";
import { useAppDispatch,useAppStore } from "../app/hooks";
import {EMPTY_SNAPSHOT,mergeVault} from "../services/vaultMerge";
import { savePool } from "../features/vault";

export default function PoolForm({
  pool,
  close,
  onSaved,
}: {
  pool?: Pool;
  close: () => void;
  onSaved: (id: string) => void;
}) {
  const {t}=useTranslation("screens.pools.form");
  const dispatch = useAppDispatch();
  const store=useAppStore();
  const account=useAccount();
  const [busy,setBusy]=useState(false);
  const [id]=useState(()=>pool?.id??crypto.randomUUID());
  const [people,setPeople]=useState<Person[]>([]);
  const [name, setName] = useState(pool?.name ?? "");
  const [shares, setShares] = useState(String(pool?.totalShares ?? ""));
  const [contributionMode,setContributionMode] = useState<"equal"|"shares"|"custom">(pool?.contributionMode??"shares");
  const [agreement,setAgreement]=useState(pool?.agreement??"");
  const [note, setNote] = useState(pool?.note ?? "");
  const [participants, setParticipants] = useState<Participant[]>(
    pool?.participants ?? [],
  );
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const total = participants.reduce((s, p) => s + p.shares, 0);
  const update = (id: string, patch: Partial<Participant>) =>
    setParticipants((ps) =>
      ps.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    );
  return (
    <Modal title={pool ? t("label0") : t("label1")} close={()=>{if(!busy)close();}}>
      <form
        className="form"
        onSubmit={async(e) => {
          e.preventDefault();
          if(busy)return;
          const parsed = poolSchema.safeParse({
            id,
            name,
            totalShares: Number(shares),
            contributionMode,
            participants,
            note,agreement,transactions:pool?.transactions,
            createdAt: pool?.createdAt ?? new Date().toISOString(),
          });
          if (contributionMode==="custom" && (!participants.some(p=>(p.contributionWeight??0)>0) || total!==Number(shares))) { setError({key:"customError",ns:"screens.pools.form"}); return; }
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
              const merged=mergeVault({...EMPTY_SNAPSHOT,pools:[pool]},{...EMPTY_SNAPSHOT,pools:[candidate]},{...EMPTY_SNAPSHOT,pools:[current]});
              if(!merged.snapshot.pools.length||merged.conflicts){setError({key:"Este registro foi alterado em outra sessão. Reabra a edição para continuar."});return;}
              candidate=merged.snapshot.pools[0];
            }
            dispatch(savePool(candidate));
            if(account&&!await account.flush())throw Error("sync");
            const current=store.getState().vault.pools.entities[id];
            if(!current)throw Error("removed");
            if(!await inviteAfterSave(account?.flush,[{kind:"pool",id}],people.filter(p=>current.participants.some(m=>m.id===p.id)).map(p=>({...p,paid:current.participants.find(m=>m.id===p.id)?.contributionPaid??false}))))throw Error("invite");
            onSaved(id);close();
          }catch{setError({key:"Não foi possível concluir. Confira os dados e tente novamente."});}finally{setBusy(false);}
        }}
      >
        <p>
          {t("label3")}
        </p>
        <label>
          {t("label4")}
          <input
            required
            maxLength={120}
            placeholder={t("label5")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          {t("label6")}
          <input
            required
            type="number"
            min="1"
            max="1000000"
            step="1"
            inputMode="numeric"
            placeholder={t("label7")}
            value={shares}
            onChange={(e) => setShares(e.target.value)}
          />
          <small>
            {t("label8")}
          </small>
        </label>
        <label>{t("contributionMode")}<Select value={contributionMode} onChange={e=>setContributionMode(e.target.value as typeof contributionMode)}><option value="shares">{t("byShares")}</option><option value="equal">{t("equalCosts")}</option><option value="custom">{t("customCosts")}</option></Select></label>
        {contributionMode==="custom"&&<small>{t("customHint")}</small>}
        <div className="spread">
          <h3 className="pool-heading">
            <Users size={18} /> {t("label9")}
          </h3>
          <span
            className={"status " + (total > Number(shares) ? "pending" : "")}
          >
            {t("shareCount",{total,shares:shares||"—"})}
          </span>
        </div>
        <ParticipantForm people={people} onChange={setPeople} selectedIds={participants.map(p=>p.id)} showPayment={false} onToggle={(f,checked)=>{
          setParticipants(old=>checked?[...old,{id:f.id,name:f.nickname,shares:1,contributionPaid:false}]:old.filter(p=>p.id!==f.id));
          setPeople(old=>checked?[...old.filter(p=>p.id!==f.id),f]:old.filter(p=>p.id!==f.id));
        }}/>
        {participants.map((p, i) => (
          <div className="participant-editor" key={p.id}>
            <div className="spread">
              <b>{t("label10")} {i + 1}</b>
              <button
                type="button"
                className="icon-btn"
                aria-label={t("label11") + (i + 1)}
                onClick={() =>
                  {setParticipants((ps) => ps.filter((x) => x.id !== p.id));setPeople(old=>old.filter(f=>f.id!==p.id));}
                }
              >
                <Trash2 size={17} />
              </button>
            </div>
            <div className="participant-fields">
              <label>
                {t("label12")}
                <input
                  required
                  maxLength={100}
                  value={p.name}
                  readOnly
                  placeholder={t("label13")}
                />
              </label>
              <label>
                {t("label14")}
                <input
                  required
                  min="1"
                  max="1000000"
                  step="1"
                  type="number"
                  inputMode="numeric"
                  value={p.shares || ""}
                  onChange={(e) =>
                    update(p.id, { shares: Number(e.target.value) })
                  }
                />
              </label>
            </div>
            {contributionMode==="custom"&&<label>{t("weight")}<input type="number" min="0" step="0.01" defaultValue={p.contributionWeight===undefined?"":p.contributionWeight/100} onChange={e=>update(p.id,{contributionWeight:Math.round(Number(e.target.value)*100)})}/></label>}
            <PaymentSwitch checked={p.contributionPaid} label={t("label15")} disabled={busy} onChange={contributionPaid=>update(p.id,{contributionPaid})}/>
          </div>
        ))}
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
        {pool&&<small>{t("historyHint")}</small>}
        {error && (
          <p role="alert" className="error">
            {formatMessage(error)}
          </p>
        )}
        <ActionButton type="submit" className="primary wide" busy={busy}>
          {t("label19")}
        </ActionButton>
      </form>
    </Modal>
  );
}
