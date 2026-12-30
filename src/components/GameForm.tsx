import {gameWritesConfirmed} from "../services/gameWrites";
import {Skeleton} from "./Skeleton/Skeleton";
import {ActionButton} from "./Feedback/Feedback";
import ParticipantForm,{type Person} from "./ParticipantForm";
import {ManualGameParticipantFields} from "./ManualGameParticipants";
import {useAccount} from "./AccountWorkspace";
import {inviteAfterSave} from "../services/inviteAfterSave";
import {useAppDispatch} from "../app/hooks";
import {importSnapshot} from "../features/vault";
import { formatMessage, messageFromError, type LocalizedMessage } from "../i18n/messages";
import {useTranslation} from "react-i18next";
import "../screens/Games/ImportReceipt/ImportReceipt.i18n";
import { useEffect, useRef, useState } from "react";
import { Camera, FileText, ScanLine, CheckCircle, AlertCircle, Clock, Check } from "lucide-react";
import { modes, displayMode, type Game, type Mode, type ManualGameParticipant } from "../domain/lotteries";
import {
  MAX_RECEIPTS_PER_SELECTION,
  nextReceipt,
  readReceiptBatch,
  reconcileReceipt,
  queuedReceiptFingerprints,
  mergeReceiptReviews,
  type ReceiptReview,
  type ReviewStatus,
} from "../services/receiptBatch";
import { Modal } from "./Shared";
import GameEditor from "./GameEditor";
import ExcelImport from "./ExcelImport";
import { parseReceipt } from "../services/receipt";
import { archiveFile,fileFingerprint } from "../services/localVault";
import {uploadReceiptFile} from "../services/cloudVault";
import {planReceiptImport} from "../services/receiptImportPlan";
import ImportReviewSummary from "./ImportReviewSummary";
import { useAppSelector,useAppStore } from "../app/hooks";
import { gameSelectors,poolSelectors } from "../features/vault";
import {detectParticipantNames,uniqueParticipantNames} from "../domain/participantDetection";
import DetectedParticipants from "./DetectedParticipants";
import PoolForm from "./PoolForm";
import {Select} from "./Pickers";
import "./receiptBatch.css";

export default function GameForm({ existing, initialPoolId, close }: {
  existing?: Game;
  initialPoolId?: string;
  close: () => void;
}) {
  const {t}=useTranslation("screens.games.importReceipt");
  const account=useAccount();
  const dispatch=useAppDispatch();
  const store=useAppStore();
  const pools=useAppSelector(s=>poolSelectors.selectAll(s.vault.pools));
  const games=useAppSelector(s=>gameSelectors.selectAll(s.vault));
  const [staged,setStaged]=useState<Game[]>([]);
  const [sharing,setSharing]=useState(false);
  const [detectedNames,setDetectedNames]=useState<string[]>([]);
  const [targetPool,setTargetPool]=useState<string|undefined>(undefined);
  const [reviewPool,setReviewPool]=useState<{id:string;names:string[]}|null>(null);
  const [saveError,setSaveError]=useState(false);
  const [fileSaveError,setFileSaveError]=useState(false);
  const [saveToCloud,setSaveToCloud]=useState(!!account);
  const [people,setPeople]=useState<Person[]>([]);
  const [manualPeople,setManualPeople]=useState<ManualGameParticipant[]>([]);
  const {t:common}=useTranslation();
  const [textOpen,setTextOpen]=useState(false),[rawText,setRawText]=useState("");
  const [duplicateFiles,setDuplicateFiles]=useState(0);
  const [allowReimport,setAllowReimport]=useState(false);
  const fileMap=useRef(new Map<string,File>());
  const [excel, setExcel] = useState(false);
  const [items, setItems] = useState<ReceiptReview[]>([]);
  const [completed, setCompleted] = useState<Record<string, ReviewStatus>>({});
  const [progress, setProgress] = useState("");
  const [pendingFiles,setPendingFiles]=useState<string[]>([]);
  const [error, setError] = useState<LocalizedMessage | null>(null);
  const processing = useRef<AbortController | null>(null);
  const preferredMode = useRef<Mode>("megasena");
  useEffect(() => () => processing.current?.abort(), []);
  const [confirmClose, setConfirmClose] = useState(false);
  const active = nextReceipt(items, completed);
  const pending = items.filter(item => item.status === "ready" && !completed[item.id]).length;
  const saved = items.filter(item => completed[item.id] === "saved").length;
  const failed = items.filter(item => item.status === "error").length;
  const registered = items.filter(item => item.status === "registered").length;
  const skipped = items.filter(item => completed[item.id] === "skipped").length;
  const [saving,setSaving]=useState(false);
  const [refreshingReview,setRefreshingReview]=useState(false);
  const detectedReviewRef=useRef<HTMLDivElement>(null);
  const busy = !!progress;

  async function importFiles(files: File[]) {
    if (!files.length || processing.current) return;
    if (files.length > MAX_RECEIPTS_PER_SELECTION) {
      setError({key:"limit",ns:"screens.games.importReceipt",values:{count:MAX_RECEIPTS_PER_SELECTION}});
      return;
    }
    const controller = new AbortController();
    processing.current = controller;
    setError(null);
    setPendingFiles(files.map(f=>f.name));setProgress(t("preparing",{count:files.length}));
    try {
      const unique:File[]=[];const seen=queuedReceiptFingerprints(items,completed);let duplicates=0;
      for(const file of files){if(file.size>15*1024*1024){unique.push(file);continue;}const fp=await fileFingerprint(file);if(seen.has(fp)){duplicates++;continue;}seen.add(fp);fileMap.current.set(fp,file);unique.push(file);}
      setDuplicateFiles(duplicates);
      const reviewed = await readReceiptBatch(unique, active?.parsed.mode ?? preferredMode.current, setProgress, undefined, controller.signal);
      if (!controller.signal.aborted) {
        if(account){setProgress(common("Sincronizando comprovantes e jogos…"));if(!await account.refresh()){setError({key:"Não foi possível consultar a nuvem."});return;}}
        if(controller.signal.aborted)return;
        const knownGames=gameSelectors.selectAll(store.getState().vault);
        const reconciled=reviewed.map(item=>reconcileReceipt(item,knownGames,allowReimport,initialPoolId));
        const merged=mergeReceiptReviews(items,reconciled);
        setItems(merged);
        if(!nextReceipt(merged,completed)&&merged.some(item=>item.status==="registered"))setSharing(true);
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(messageFromError(err,{key:"error",ns:"screens.games.importReceipt"}));
    } finally {
      processing.current = null;
      if (!controller.signal.aborted) {setProgress("");setPendingFiles([]);}
    }
  }

  function importText(text:string){
    const parsed=parseReceipt(text,preferredMode.current);
    if(parsed.ambiguous){setError({key:"O arquivo reúne concursos diferentes. Separe os comprovantes por concurso."});return;}
    if(!parsed.rows.length){setError({key:"textNotRecognized",ns:"screens.games.importReceipt"});setRawText(text);setTextOpen(true);return;}
    setError(null);setTextOpen(false);setItems(old=>[...old,{id:crypto.randomUUID(),name:t("textImport"),source:"manual",status:"ready",raw:text,parsed}]);
  }
  const finish = (status: ReviewStatus, savedGames?: Game[]) => {
    if (!active) return;
    if(status==="saved"&&savedGames?.length)setDetectedNames(old=>uniqueParticipantNames([...old,...detectParticipantNames(active.raw)]));
    const next = { ...completed, [active.id]: status };
    setCompleted(next);
    const all=[...staged,...(savedGames??[])];
    setStaged(all);
    if(pending===1&&(all.length||registered))setSharing(true);
  };

  const requestClose = () => {
    if (busy || pending || staged.length) setConfirmClose(true);
    else close();
  };

  async function refreshReview(){
    if(refreshingReview||saving)return;
    setRefreshingReview(true);setSaveError(false);
    try{
      if(account&&!await account.refresh())throw Error("sync");
      const current=gameSelectors.selectAll(store.getState().vault);
      const freshPlan=planReceiptImport(items,completed,staged,current,initialPoolId);
      const invalid=new Set(freshPlan.unavailable);
      const affected=items.filter(item=>item.status!=="error"&&item.matches?.some(match=>invalid.has(match.id)));
      if(!affected.length)return;
      const affectedIds=new Set(affected.map(item=>item.id));
      const affectedFingerprints=new Set(affected.map(item=>item.fingerprint));
      const next=items.map(item=>item.status!=="error"&&affectedIds.has(item.id)
        ?reconcileReceipt({...item,status:"ready",alreadyRegistered:undefined,matches:undefined,parsed:parseReceipt(item.raw,item.parsed.mode)},current,allowReimport,initialPoolId):item);
      const done=Object.fromEntries(Object.entries(completed).filter(([id])=>!affectedIds.has(id)));
      setCompleted(done);setItems(next);
      setStaged(old=>old.filter(game=>!game.sourceFingerprint||!affectedFingerprints.has(game.sourceFingerprint)));
      if(nextReceipt(next,done))setSharing(false);
    }catch{setSaveError(true);}finally{setRefreshingReview(false);}
  }

  if(sharing){
    const samePool=staged.length&&staged.every(g=>g.poolId===staged[0].poolId)?staged[0].poolId:undefined;
    const target=initialPoolId??targetPool??samePool??"";
    const targetExists=!target||pools.some(p=>p.id===target);
    const plan=planReceiptImport(items,completed,staged,games,initialPoolId);
    const destination=initialPoolId??samePool;
    const poolName=pools.find(p=>p.id===destination)?.name;
    const hasFiles=plan.files.some(item=>item.status!=="error"&&!!item.fingerprint);
    const hasWork=!!(staged.length||plan.toLink.length||hasFiles);
    const missingManualName=staged.some(g=>!g.poolId)&&manualPeople.some(p=>!p.name.trim());
    return <Modal key="import-confirmation" title={items.length?t("confirmImport"):common("Participantes do jogo")} expanded={items.length>0} closeDisabled={saving||refreshingReview} close={()=>setConfirmClose(true)}>
      <form className="form" onSubmit={async e=>{
        e.preventDefault();if(saving||refreshingReview)return;
        if(detectedNames.length){detectedReviewRef.current?.scrollIntoView({block:"start",behavior:"smooth"});detectedReviewRef.current?.focus({preventScroll:true});return;}
        if(!hasWork||plan.unavailable.length||missingManualName)return;
        setSaving(true);setSaveError(false);setFileSaveError(false);
        try{
          if(account&&!await account.refresh())throw Error("sync");
          let vault=store.getState().vault;
          let fresh=planReceiptImport(items,completed,staged,gameSelectors.selectAll(vault),initialPoolId);
          if(fresh.unavailable.length||fresh.otherPool.some(g=>!plan.otherPool.some(before=>before.id===g.id)))throw Error("concurrent change");
          if(initialPoolId&&!vault.pools.entities[initialPoolId]||[...staged,...fresh.toLink].some(g=>g.poolId&&!vault.pools.entities[g.poolId]))throw Error("pool removed");
          // Archive the actual selected binary even when every game already
          // exists. Do not silently discard a failed attachment write.
          try{
            for(const item of fresh.files){
              if(item.status==="error"||!item.fingerprint)continue;
              const file=fileMap.current.get(item.fingerprint);
              if(!file)throw Error("missing file");
              await archiveFile(file,item.fingerprint);
              if(account&&saveToCloud)await uploadReceiptFile(account.user.id,file,item.fingerprint);
            }
          }catch{setFileSaveError(true);return;}
          if(account&&!await account.refresh())throw Error("sync");
          vault=store.getState().vault;
          fresh=planReceiptImport(items,completed,staged,gameSelectors.selectAll(vault),initialPoolId);
          if(fresh.unavailable.length||fresh.otherPool.some(g=>!plan.otherPool.some(before=>before.id===g.id)))throw Error("concurrent change");
          const savingGames=[...staged.map(g=>!g.poolId&&manualPeople.length?{...g,manualParticipants:manualPeople.map(p=>({...p,name:p.name.trim()}))}:g),...fresh.toLink];
          if(initialPoolId&&!vault.pools.entities[initialPoolId]||savingGames.some(g=>g.poolId&&!vault.pools.entities[g.poolId]))throw Error("pool removed");
          if(savingGames.length)dispatch(importSnapshot({version:1,games:savingGames,pools:[],draws:[]}));
          const targets=staged.filter(g=>!g.poolId).map(g=>({kind:"game" as const,id:g.id}));
          if(account&&!await account.flush())throw Error("sync");
          if(!gameWritesConfirmed(savingGames,store.getState().vault.entities))throw Error("concurrent change");
          if(initialPoolId&&fresh.toLink.some(g=>store.getState().vault.entities[g.id]?.poolId!==initialPoolId))throw Error("concurrent change");
          if(targets.length)await inviteAfterSave(account?.flush,targets,people);
          close();
        }catch{setSaveError(true);}finally{setSaving(false);}
      }}>
        {items.length>0&&<ImportReviewSummary plan={plan} staged={staged} poolName={poolName} failed={failed}/>}
        {!!plan.unavailable.length&&<ActionButton type="button" busy={refreshingReview} disabled={saving} className="secondary wide" onClick={()=>void refreshReview()}>{common("Atualizar revisão")}</ActionButton>}
        {hasFiles&&account&&<label className="check-label reimport-option import-cloud-option"><input type="checkbox" checked={saveToCloud} disabled={saving} onChange={e=>setSaveToCloud(e.target.checked)}/><span>{t("savePrivateCloud")}<small>{t("savePrivateCloudHint")}</small></span></label>}
        {detectedNames.length>0&&<>
          <label>{common("Bolão dos participantes identificados")}<Select value={target} disabled={saving||!!initialPoolId} onChange={e=>setTargetPool(e.target.value)}>
            <option value="">{common("Criar novo bolão")}</option>{pools.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </Select></label>
          <small>{common("Ao usar os nomes, todos os jogos desta importação serão vinculados ao bolão escolhido.")}</small>
          <div ref={detectedReviewRef} tabIndex={-1}><DetectedParticipants names={detectedNames} disabled={saving||!targetExists} onIgnore={()=>setDetectedNames([])} onUse={names=>setReviewPool({id:target,names})}/></div>
        </>}
        {!detectedNames.length&&staged.some(g=>!g.poolId)&&<><ManualGameParticipantFields people={manualPeople} onChange={setManualPeople} disabled={saving}/>{staged.filter(g=>!g.poolId).length>1&&<small>{common("Os participantes selecionados serão aplicados aos jogos individuais desta importação.")}</small>}<section className="form participant-category"><ParticipantForm people={people} onChange={setPeople} beforeList={<small>{common("Amigos aceitos podem receber acesso ao jogo pelo aplicativo.")}</small>}/></section></>}
        {fileSaveError&&<p role="alert" className="error">{t("fileSaveError")}</p>}
        {saveError&&<p role="alert" className="error">{common("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}
        {detectedNames.length>0&&<p className="notice warning" role="status">{common("Antes de salvar, confirme os participantes identificados ou escolha Ignorar nomes.")}</p>}
        {missingManualName&&<p className="error" role="status">{common("Preencha o nome de todos os participantes adicionados.")}</p>}
        {!hasWork&&<p className="notice warning" role="status">{common("Nenhum jogo ou comprovante disponível para salvar.")}</p>}
        <ActionButton className="primary wide" type="submit" busy={saving} disabled={refreshingReview||(!detectedNames.length&&(!hasWork||!!plan.unavailable.length||missingManualName))}>{items.length?t(initialPoolId&&staged.length+plan.toLink.length>0?"confirmPoolGames":staged.length?"confirmGames":"saveReceipt", {count:staged.length+plan.toLink.length}):common("Salvar")}</ActionButton>
      </form>
      {reviewPool&&(!reviewPool.id||pools.some(p=>p.id===reviewPool.id))&&<PoolForm pool={pools.find(p=>p.id===reviewPool.id)} suggestedParticipants={reviewPool.names} close={()=>setReviewPool(null)} onSaved={id=>{setStaged(old=>old.map(g=>({...g,poolId:id,poolAllocation:undefined})));setDetectedNames([]);setTargetPool(id);}}/>}
      {confirmClose&&<Modal title={t("closeTitle")} size="compact" close={()=>setConfirmClose(false)}><p>{t("closeHint")}</p><div className="modal-actions"><button className="secondary" onClick={()=>setConfirmClose(false)}>{t("continue")}</button><button className="danger" onClick={close}>{t("close")}</button></div></Modal>}
    </Modal>;
  }
  if (excel) return <ExcelImport initialPoolId={initialPoolId} close={close} />;
  return (
    <Modal title={existing ? t("edit") : t("register")} close={requestClose} expanded>
      {!existing && (
        <>
          <div className="import-options batch-import-options">
            <label className="upload">
              <Camera />
              <b>{t("prints")}</b>
              <small>{t("photos")}</small>
              <input disabled={busy} type="file" multiple accept="image/*"
                onChange={e => { const files = Array.from(e.target.files ?? []); e.target.value = ""; void importFiles(files); }} />
            </label>
            <label className="upload">
              <FileText />
              <b>{t("files")}</b>
              <small>{t("pdf")}</small>
              <input disabled={busy} type="file" multiple accept="image/*,application/pdf,.pdf"
                onChange={e => { const files = Array.from(e.target.files ?? []); e.target.value = ""; void importFiles(files); }} />
            </label>
          </div>
          <button type="button" className="secondary wide" disabled={busy || pending > 0} onClick={() => setExcel(true)}>{t("excel")}</button>
          <button className="secondary wide" disabled={busy||pending>0} onClick={()=>setTextOpen(v=>!v)}>{t("textImport")}</button>
          {textOpen&&<div className="form"><label>{t("pasteText")}<textarea rows={5} maxLength={100000} value={rawText} onChange={e=>setRawText(e.target.value)}/></label><button className="primary" disabled={!rawText.trim()} onClick={()=>importText(rawText)}>{t("recognizeText")}</button></div>}
          <label className="check-label reimport-option"><input type="checkbox" checked={allowReimport} disabled={busy} onChange={e=>setAllowReimport(e.target.checked)}/>{t("allowReimport")}</label>
          {duplicateFiles>0&&<p className="notice warning">{t("duplicateFiles",{count:duplicateFiles})}</p>}
          {progress&&<section className="receipt-queue" role="status" aria-busy="true"><p>{progress}</p><div className="receipt-queue-list">{pendingFiles.map((name,i)=><article className="receipt-queue-item" key={i}><Skeleton width={26} height={26} round/><div><b>{name}</b><Skeleton width="65%" height={13}/></div><Skeleton width={66} height={20}/></article>)}</div></section>}
          {error && <p role="alert" className="error">{formatMessage(error)}</p>}
          {items.length > 0 && (
            <section className="receipt-queue" aria-label={t("imported")}>
              <div className="spread">
                <h3>{t("receipts")}</h3>
                <span className="status">{t("fileCount",{count:items.length})}</span>
              </div>
              <p className="muted">{t("summary",{saved,pending,failed})}{registered > 0 ? " · " + t("registeredCount",{count:registered}) : ""}{skipped > 0 ? " · " + t("skippedCount",{count:skipped}) : ""}</p>
              <div className="receipt-queue-list">
                {items.map(item => (
                  <article className={"receipt-queue-item " + (active?.id === item.id ? "receipt-current" : "")} key={item.id}>
                    <span className="receipt-icon">{item.status === "error" ? <AlertCircle size={18} /> : item.status === "registered" || completed[item.id] === "saved" ? <CheckCircle size={18} /> : <Clock size={18} />}</span>
                    <div>
                      <b>{item.name}</b>
                      {item.status === "error" ? <small className="error">{formatMessage(item.message)}</small> :
                        <small>{modes[displayMode(item.parsed.mode,Number(item.parsed.contest))].name} · {item.parsed.contest ? t("contest",{number:item.parsed.contest}) : t("confirmContest")} · {t("gameCount",{count:item.parsed.rows.length + (item.status === "ready" ? item.alreadyRegistered ?? 0 : 0)})}{!!item.alreadyRegistered && " · " + t("alreadyRegisteredGames",{count:item.alreadyRegistered})}</small>}
                    </div>
                    <span className={"status " + (item.status === "registered" || completed[item.id] === "saved" ? "won" : item.status === "error" || active?.id === item.id ? "pending" : "")}>
                      {item.status === "error" ? t("failed") : item.status === "registered" ? t("registered") : completed[item.id] === "saved" ? t("saved") : completed[item.id] === "skipped" ? t("skipped") : active?.id === item.id ? t("review") : t("queue")}
                    </span>
                  </article>
                ))}
              </div>
              {active && <small>{t("hint")}</small>}
            </section>
          )}
        </>
      )}
      {existing || !items.length || active ? (
        <GameEditor key={active?.id ?? existing?.id ?? "manual"} existing={existing}
          receipt={active} initialPoolId={initialPoolId} disabled={busy}
          onModeChange={mode => { preferredMode.current = mode; }}
          deferSave={!existing&&(!!active||!initialPoolId)} batch={items.length > 1} onSaved={active ? games => finish("saved",games) : games => {if(existing||initialPoolId){close();return;}setStaged(games);setSharing(true);}}
          onSkip={active && items.length > 1 ? () => finish("skipped") : undefined} />
      ) : (
        <div className="receipt-completion">
          <Check size={24} />
          <h3>{saved ? t("done") : registered && !failed ? t("allRegistered") : t("none")}</h3>
          <p className="muted">{registered && !saved ? t("noDuplicatesAdded") : t("savedCount",{count:saved})}{failed ? t("failedNote") : ""}</p>
          <button type="button" className="primary wide" disabled={busy} onClick={close}>{t("finish")}</button>
          <button type="button" className="secondary wide" disabled={busy} onClick={() => { setItems([]); setCompleted({}); }}>{t("manual")}</button>
        </div>
      )}
      {confirmClose && (
        <Modal title={t("closeTitle")} size="compact" close={() => setConfirmClose(false)}>
          <p>{t("closeHint")}</p>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setConfirmClose(false)}>{t("continue")}</button>
            <button className="danger" onClick={close}>{t("close")}</button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
