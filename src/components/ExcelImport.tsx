import {gameWritesConfirmed} from "../services/gameWrites";
import {useAccount} from "./AccountWorkspace";
import {ActionButton,PaymentSwitch} from "./Feedback/Feedback";
import {Skeleton} from "./Skeleton/Skeleton";
import { useMemo, useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { formatMessage, messageFromError, type LocalizedMessage } from "../i18n/messages";
import "../screens/Games/ImportExcel/ImportExcel.i18n";
import { formatDate, toDateInput, contestMatchesMode } from "../domain/contests";
import { viradaEdition, viradaEditions } from "../domain/megaVirada";
import { Select, DateField } from "./Pickers";
import { useAppDispatch, useAppSelector,useAppStore } from "../app/hooks";
import { poolSelectors, importSnapshot, gameSelectors } from "../features/vault";
import { modes, modeKeys, money, key, displayMode, type Mode } from "../domain/lotteries";
import { divisionFields,newManualParticipant,poolSchema, type Participant } from "../domain/pools";
import { downloadTemplate, readExcel, completeExcelRow, parseAmount, type ExcelRow, type ExcelDraft } from "../services/excelImport";
import { gameSignature } from "../domain/importIdentity";
import { archiveFile,fileFingerprint } from "../services/localVault";
import { Balls, Modal, Pagination } from "./Shared";
import { BallPlaceholders } from "./Skeleton/Skeleton";
import ContestBrowser, { useLatestContest } from "./ContestBrowser";
import { useGetDrawQuery } from "../services/lotteryApi";
import "./reportResponsive.css";
import DetectedParticipants from "./DetectedParticipants";
import PoolForm from "./PoolForm";
import PoolBudgetSummary from "./PoolBudgetSummary";
import {uniqueParticipantNames} from "../domain/participantDetection";

const newPerson = newManualParticipant;
const NEW_POOL = "__new__";
function ImportContest({mode,contest,setContest}: {mode:Mode;contest:number;setContest:(n:number,date:string)=>void}) {
  const {t} = useTranslation("screens.games.importExcel");
  const [open,setOpen] = useState(false);
  const {latest,upcoming,query} = useLatestContest(mode);
  const conflict = contest > 0 && !contestMatchesMode(mode,contest);
  return <>
    {mode === "megadavirada" ? <label>{t("drawNumber")}<Select value={contest||""} onChange={e=>{const ed=viradaEdition(Number(e.target.value));setContest(Number(e.target.value),ed?.date||"");}}>
      <option value="">{t("choose")}</option>{viradaEditions.map(ed=><option key={ed.contest} value={ed.contest}>{ed.year} · {ed.contest} · {formatDate(ed.date)}</option>)}
    </Select></label> : <>
      <label>{t("drawNumber")}<input type="number" min="1" step="1" value={contest||""} aria-invalid={conflict} onChange={e=>setContest(Number(e.target.value),"")}/></label>
      <button type="button" className="secondary" onClick={()=>setOpen(v=>!v)}>{t("browseDraws")}</button>
      {open && <ContestBrowser mode={mode} latest={latest} upcoming={upcoming} loading={query.isFetching} error={query.isError} selected={contest} compact onSelect={s=>{setContest(s.contest,s.date);setOpen(false);}}/>}
    </>}
    {conflict && <p role="alert" className="error">{t("contestMismatch")}</p>}

  </>;
}
export default function ExcelImport({ close, initialPoolId, createPool = false }: { close: () => void; initialPoolId?: string; createPool?: boolean }) {
  const {t}=useTranslation("screens.games.importExcel");
  const dispatch=useAppDispatch();
  const store=useAppStore();
  const {t:common}=useTranslation();
  const account=useAccount();
  const [saveBusy,setSaveBusy]=useState(false);
  const newPoolId=useRef(crypto.randomUUID());
  const pools=useAppSelector(s=>poolSelectors.selectAll(s.vault.pools));
  const games=useAppSelector(s=>gameSelectors.selectAll(s.vault));
  const fileMap=useRef(new Map<string,File>());
  const [fileDuplicates,setFileDuplicates]=useState(0);
  const [allowReimport,setAllowReimport]=useState(false);
  const [pool,setPool]=useState(initialPoolId??(createPool?NEW_POOL:""));
  const [rows,setRows]=useState<ExcelRow[]>([]);
  const [excluded,setExcluded]=useState<string[]>([]);
  const [busy,setBusy]=useState(false),[templateBusy,setTemplateBusy]=useState(false);
  const [importVersion,setImportVersion]=useState(0);
  const [error,setError]=useState<LocalizedMessage|null>(null);
  const [mode,setMode]=useState<Mode| "">("");
  const [contest,setContest]=useState(0);
  const [manualDate,setManualDate]=useState("");
  const [purchaseDate,setPurchaseDate]=useState("");
  const [cost,setCost]=useState("");
  const [costType,setCostType]=useState("unit");
  const [name,setName]=useState("");
  const [people,setPeople]=useState<Participant[]>([]);
  const [detectedNames,setDetectedNames]=useState<string[]>([]);
  const detectedReviewRef=useRef<HTMLDivElement>(null);
  const [reviewPool,setReviewPool]=useState<{id:string;names:string[]}|null>(null);
  
  const [contributionMode,setContributionMode]=useState<"equal_split"|"shares"|"custom_split">("equal_split");
  const [contributions,setContributions]=useState<Record<string,string>>({});
  const [equalAmount,setEqualAmount]=useState("");
  const [page,setPage]=useState(1);
  const [editing,setEditing]=useState<string|null>(null);
  const contestConflict=!!mode&&contest>0&&!contestMatchesMode(mode,contest);
  const cached=useAppSelector(s=>mode&&contest?s.vault.draws[key(mode,contest)]:undefined);
  const latest=useGetDrawQuery({mode:mode||"megasena"},{skip:contestConflict||!mode||!contest||mode==="megadavirada"});
  const edition=mode==="megadavirada"?viradaEdition(contest):undefined;
  const next=latest.currentData?.nextContest===contest?toDateInput(latest.currentData?.nextDate):"";
  const specific=useGetDrawQuery({mode:mode||"megasena",contest},{skip:contestConflict||!mode||!contest||!!edition||!!cached||!!next});
  const drawDate=contestConflict?"":manualDate||edition?.date||next||toDateInput(cached?.date||specific.currentData?.date);
  const included=useMemo(()=>rows.filter(r=>!excluded.includes(r.id)&&r.draft),[rows,excluded]);
  const missing=included.filter(r=>r.draft?.cost===undefined);
  const knownCents=included.reduce((sum,r)=>sum+Math.round((r.draft?.cost??0)*100),0);
  const value=parseAmount(cost);
  const remaining=value===undefined?undefined:Math.round(value*100)-knownCents;
  const totalError=costType==="total" && value!==undefined && (remaining!<0 || (!missing.length && remaining!==0));
  const defaults: Partial<ExcelDraft>={mode:mode||undefined,contest:contest||undefined,drawDate,date:purchaseDate||undefined};
  const missingIndices=new Map(missing.map((r,i)=>[r.id,i]));
  const calculated=rows.map(r=>{
    const index=missingIndices.get(r.id)??-1;
    const c=costType==="unit"?value: remaining!==undefined && remaining>=0 && index>=0 ? (Math.floor(remaining/missing.length)+(index<remaining%missing.length?1:0))/100:undefined;
    return {...r,game:completeExcelRow(r,{...defaults,cost:c})};
  });
  const selected=calculated.filter(r=>r.game&&!excluded.includes(r.id));
  const invalid=calculated.filter(r=>!r.game&&!excluded.includes(r.id));
  const participants=people.map(p=>({...p,shares:contributionMode==="shares"?p.shares:1,contributionWeight:contributionMode==="custom_split"?Math.round((parseAmount(contributions[p.id])??0)*100):undefined}));
  const signatures=selected.map(r=>gameSignature(r.game!));
  const currentSignatures=new Set(games.map(gameSignature));
  const duplicateCount=signatures.length-new Set(signatures).size+new Set(signatures.filter(s=>currentSignatures.has(s))).size;
  const total=selected.reduce((s,r)=>s+Math.round(r.game!.cost*100),0)/100;
  const equalCents=equalAmount.trim()!==""?parseAmount(equalAmount):participants.length?Math.round(total*100/participants.length)/100:undefined;
  const parsedPool=poolSchema.safeParse({id:"preview",name,...divisionFields(contributionMode,participants.reduce((s,p)=>s+p.shares,0),participants),equalContributionCents:contributionMode==="equal_split"&&equalCents!==undefined?Math.round(equalCents*100):undefined,note:"",createdAt:new Date().toISOString()});
  const invalidEqual=contributionMode==="equal_split"&&equalAmount.trim()!==""&&equalCents===undefined;
  const customTotal=participants.reduce((s,p)=>s+(p.contributionWeight??0),0);
  const customInvalid=contributionMode==="custom_split"&&(participants.length>0&&customTotal<=0||participants.some(p=>parseAmount(contributions[p.id])===undefined));
  const maxPage=Math.max(1,Math.ceil(rows.length/12)), current=Math.min(page,maxPage);
  const updateDraft=(id:string,patch:Partial<ExcelDraft>)=>setRows(old=>old.map(r=>r.id===id&&r.draft?{...r,draft:{...r.draft,...patch}}:r));
  const updatePerson=(id:string,patch:Partial<Participant>)=>setPeople(old=>old.map(p=>p.id===id?{...p,...patch}:p));
  async function run(action:()=>Promise<void>){setBusy(true);setError(null);try{await action();}catch(e){setError(messageFromError(e,{key:"error",ns:"screens.games.importExcel"}));}finally{setBusy(false);}}
  return <Modal title={t("title")} expanded={importVersion>0} scrollResetKey={importVersion} close={()=>{if(!busy&&!saveBusy)close();}}>
    <div className="form report-form">
      <p>{t("hint")}</p>
      <ActionButton type="button" className="secondary wide" busy={templateBusy} disabled={busy} onClick={()=>{setTemplateBusy(true);void run(downloadTemplate).finally(()=>setTemplateBusy(false));}}>{t("template")}</ActionButton>
      <label className="check-label reimport-option"><input type="checkbox" checked={allowReimport} disabled={busy} onChange={e=>setAllowReimport(e.target.checked)}/>{t("allowReimport")}</label>
      <label className="secondary file-btn">{t("select")}<input type="file" accept=".xlsx,.xls" multiple disabled={busy} onChange={e=>{
        const files=Array.from(e.target.files??[]);e.target.value="";if(!files.length)return;
        if(files.length>20){setError({key:"limit",ns:"screens.games.importExcel"});return;}
        setImportVersion(v=>v+1);
        void run(async()=>{if(account&&!await account.refresh())throw Error(common("Não foi possível consultar a nuvem."));const syncedGames=gameSelectors.selectAll(store.getState().vault);const seen=new Set(allowReimport?[]:syncedGames.flatMap(g=>g.sourceFingerprint?[g.sourceFingerprint]:[]));const unique:File[]=[];fileMap.current.clear();let duplicates=0;
          for(const file of files){if(file.size>10*1024*1024){unique.push(file);continue;}const fp=await fileFingerprint(file);if(seen.has(fp)){duplicates++;continue;}seen.add(fp);fileMap.current.set(fp,file);unique.push(file);}
          setFileDuplicates(duplicates);
          const batch=unique.length?await readExcel(unique):{rows:[],participants:[],name:""};setRows(batch.rows);setExcluded([]);setPage(1);setEditing(null);setName(batch.name);setPeople([]);setDetectedNames(uniqueParticipantNames(batch.participants));setContributionMode("equal_split");setContributions({});setEqualAmount("");setCost("");setCostType("unit");setPurchaseDate("");setManualDate("");
          const modesFound=[...new Set(batch.rows.flatMap(r=>(r.draft?.mode??r.suggestedMode)?[r.draft?.mode??r.suggestedMode!]:[]))], contests=[...new Set(batch.rows.flatMap(r=>(r.draft?.contest??r.suggestedContest)?[r.draft?.contest??r.suggestedContest!]:[]))];
          setMode(modesFound.length===1?(contests.length===1&&modesFound[0]==="megasena"?displayMode(modesFound[0],contests[0]):modesFound[0]):"");setContest(contests.length===1?contests[0]:0);
          setPool(initialPoolId??(createPool?NEW_POOL:""));
          if(!batch.rows.length)setError({key:"noGames",ns:"screens.games.importExcel"});
        }).finally(()=>setImportVersion(v=>v+1));
      }}/></label>
      {busy&&!templateBusy&&!rows.length&&<><section className="game-card form" aria-busy="true"><Skeleton width="55%" height={19}/><Skeleton width="90%" height={13}/>{[1,2,3,4,5].map(i=><label key={i}><Skeleton width="45%" height={13}/><Skeleton height={44}/></label>)}</section><article className="game-card form" aria-busy="true"><Skeleton width="60%" height={14}/><Skeleton width="35%" height={16}/><Skeleton width="65%" height={17}/><BallPlaceholders count={6}/><Skeleton width="65%" height={14}/><Skeleton height={44}/></article></>}
      {error&&<p className="error" role="alert">{formatMessage(error)}</p>}
      {fileDuplicates>0&&<p className="notice warning">{t("fileDuplicates",{count:fileDuplicates})}</p>}
      {!!rows.length&&<>
        <section className="game-card form">
          <h3>{t("completeData")}</h3><small>{t("defaultsHint")}</small>
          <label>{t("lottery")}<Select value={mode} onChange={e=>{const next=e.target.value as Mode|"";setMode(next);if(!next||!mode||!["megasena","megadavirada"].includes(mode)||!["megasena","megadavirada"].includes(next)||!contestMatchesMode(next,contest)) {setContest(0);setManualDate("");}}}>
            <option value="">{t("choose")}</option>{[...modeKeys,"megadavirada" as const].map(m=><option key={m} value={m}>{modes[m].name}</option>)}
          </Select></label>
          {mode&&<ImportContest key={mode} mode={mode} contest={contest} setContest={(n,d)=>{setContest(n);setManualDate(d);}}/>}
          <label>{t("drawDate")}{specific.isFetching?<Skeleton height={44}/>:<DateField type="date" value={drawDate} onChange={e=>setManualDate(e.target.value)}/>}</label>
          <label>{t("purchaseDate")}<DateField type="date" value={purchaseDate} onChange={e=>setPurchaseDate(e.target.value)}/><small>{t("purchaseHint")}</small></label>
          <label>{t("costType")}<Select value={costType} onChange={e=>setCostType(e.target.value)}><option value="unit">{t("unitCost")}</option><option value="total">{t("totalCost")}</option></Select></label>
          <label>{costType==="unit"?t("unitCost"):t("totalCost")}<input inputMode="decimal" value={cost} onChange={e=>setCost(e.target.value)} placeholder="0,00"/></label>
          {totalError&&<p className="error">{t("totalError")}</p>}
        </section>
        <label>{t("pool")}<Select value={pool} disabled={busy} onChange={e=>setPool(e.target.value)}>
          <option value="">{t("individual")}</option><option value={NEW_POOL}>{t("newPool")}</option>{pools.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </Select></label>
        {!!detectedNames.length&&<div ref={detectedReviewRef} tabIndex={-1}><DetectedParticipants key={importVersion} names={detectedNames} disabled={busy||saveBusy} onIgnore={()=>setDetectedNames([])} onUse={names=>{
          if(pool&&pool!==NEW_POOL){setReviewPool({id:pool,names});return;}
          setPool(NEW_POOL);setPeople(old=>[...old,...uniqueParticipantNames(names,old.map(p=>p.name)).slice(0,500-old.length).map(newPerson)]);setDetectedNames([]);
        }}/></div>}
        {pool===NEW_POOL&&<section className="game-card form">
          <h3>{t("newPool")}</h3>
          <label>{t("poolName")}<input maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
          <small>{t("participantsHint")}</small>
          <label>{t("contributionMode")}<Select value={contributionMode} onChange={e=>setContributionMode(e.target.value as typeof contributionMode)}><option value="equal_split">{t("equalCosts")}</option><option value="shares">{t("byShares")}</option><option value="custom_split">{t("customCosts")}</option></Select></label>
          <small>{t(contributionMode==="shares"?"proportionalCosts":contributionMode==="equal_split"?"equalSplitHint":"customSplitHint")}</small>
          {contributionMode==="equal_split"&&<label>{t("equalAmount")}<input inputMode="decimal" value={equalAmount} placeholder={equalCents===undefined?"":money(equalCents)} onChange={e=>setEqualAmount(e.target.value)}/><small>{t("equalAmountHint")}</small></label>}
          {people.map((p,i)=><div className="participant-editor" key={p.id}>
            <div className="participant-fields"><label>{t("participant")} {i+1}<input maxLength={100} value={p.name} onChange={e=>updatePerson(p.id,{name:e.target.value})}/></label>
              {contributionMode==="shares"&&<label>{t("shares")}<input type="number" min="1" step="1" value={p.shares||""} onChange={e=>updatePerson(p.id,{shares:Number(e.target.value)})}/></label>}
            </div>{contributionMode==="custom_split"&&<label>{t("participantCost")}<input inputMode="decimal" value={contributions[p.id]??""} onChange={e=>setContributions(old=>({...old,[p.id]:e.target.value}))}/></label>}<PaymentSwitch checked={p.contributionPaid} label={common("Pagamento confirmado")} disabled={saveBusy} onChange={contributionPaid=>updatePerson(p.id,{contributionPaid})}/><button className="text-btn" type="button" onClick={()=>setPeople(old=>old.filter(x=>x.id!==p.id))}>{t("remove")}</button>
          </div>)}
          <button type="button" className="secondary" disabled={people.length>=500} onClick={()=>setPeople(old=>[...old,newPerson()])}>{t("addParticipant")}</button>
          <small>{contributionMode==="shares"?t("shareSummary",{count:participants.reduce((s,p)=>s+p.shares,0)}):t("memberCount",{count:participants.length})}</small>
          {(contributionMode==="custom_split"||contributionMode==="equal_split")&&<PoolBudgetSummary plannedCents={customInvalid||invalidEqual?null:contributionMode==="custom_split"?customTotal:Math.round((equalCents??0)*100)*participants.length} costCents={Math.round(total*100)}/>}
        </section>}
        <p>{t("summary",{selected:selected.length,invalid:invalid.length})} · {money(total)}</p>
        {invalid.length>0&&<p className="notice">{t("reviewHint")}</p>}
        {duplicateCount>0&&<p className="notice warning">{t("duplicates",{count:duplicateCount})}</p>}
        {calculated.slice((current-1)*12,current*12).map(r=><article key={r.id} className={"game-card form"+(busy&&!templateBusy?" skeleton-mask":"")} inert={busy&&!templateBusy} aria-busy={busy&&!templateBusy}>
          <small>{r.label}{r.rowNumber?" / "+formatMessage({key:"row",ns:"services.excelImport",values:{number:r.rowNumber}}):""}</small>
          <label className="check-label"><input type="checkbox" checked={!excluded.includes(r.id)} onChange={e=>setExcluded(old=>e.target.checked?old.filter(id=>id!==r.id):[...old,r.id])}/>{t("include")}</label>
          {r.game?<><b>{modes[displayMode(r.game.mode,r.game.contest)].name} · {t("contest",{number:r.game.contest})}</b><Balls mode={r.game.mode} numbers={r.game.numbers}/><small>{money(r.game.cost)} · {formatDate(r.game.drawDate||r.game.date)}</small></>:<p className="error">{r.error?formatMessage(r.error):t("missingRow")}</p>}
          {r.draft&&<><button type="button" className="secondary" onClick={()=>setEditing(editing===r.id?null:r.id)}>{t(editing===r.id?"done":"editRow")}</button>
            {editing===r.id&&<>
              <label>{t("lottery")}<Select value={r.draft.mode??""} onChange={e=>{const next=e.target.value as Mode||undefined;updateDraft(r.id,{mode:next,drawDate:""});}}><option value="">{t("useDefault")}</option>{[...modeKeys,"megadavirada" as const].map(m=><option key={m} value={m}>{modes[m].name}</option>)}</Select></label>
              <label>{t("drawNumber")}<input type="number" value={r.draft.contest??""} onChange={e=>updateDraft(r.id,{contest:Number(e.target.value)||undefined,drawDate:""})}/></label>
              {(r.draft.mode||mode) && (r.draft.contest||contest)>0 && !contestMatchesMode((r.draft.mode||mode) as Mode,r.draft.contest||contest) && <p role="alert" className="error">{t("contestMismatch")}</p>}
              <label>{t("numbers")}<input value={r.draft.numbers} onChange={e=>updateDraft(r.id,{numbers:e.target.value})}/></label>
              <label>{t("unitCost")}<input inputMode="decimal" defaultValue={r.draft.cost??""} onBlur={e=>updateDraft(r.id,{cost:parseAmount(e.target.value)})}/></label>
              <label>{t("drawDate")}<DateField type="date" value={r.draft.drawDate} onChange={e=>updateDraft(r.id,{drawDate:e.target.value})}/></label>
              <label>{t("purchaseDate")}<DateField type="date" value={r.draft.date} onChange={e=>updateDraft(r.id,{date:e.target.value})}/></label>
            </>}
          </>}
        </article>)}
        <Pagination page={current} total={rows.length} size={12} onChange={setPage}/>
        {!!detectedNames.length&&<p className="notice warning" role="status">{common("Antes de salvar, confirme os participantes identificados ou escolha Ignorar nomes.")}</p>}
        <ActionButton className="primary wide" busy={saveBusy} disabled={busy||(!detectedNames.length&&(contestConflict||!selected.length||!!invalid.length||totalError||(pool===NEW_POOL&&(!parsedPool.success||customInvalid||invalidEqual))))} onClick={async()=>{
          if(detectedNames.length){detectedReviewRef.current?.scrollIntoView({block:"start",behavior:"smooth"});detectedReviewRef.current?.focus({preventScroll:true});return;}
          if(saveBusy)return;setSaveBusy(true);setError(null);try{
          const fresh=pool===NEW_POOL&&parsedPool.success?{...parsedPool.data,id:newPoolId.current}:undefined;
          const poolId=fresh?.id||(pool&&pool!==NEW_POOL?pool:undefined);
          if(account&&!await account.refresh())throw Error("sync");
          if(poolId&&!fresh&&!store.getState().vault.pools.entities[poolId])throw Error("pool removed");
          const savingGames=selected.map(r=>({...r.game!,poolId}));
          dispatch(importSnapshot({version:1,pools:fresh?[fresh]:[],draws:[],games:savingGames}));
          for(const fp of new Set(selected.flatMap(r=>r.fingerprint?[r.fingerprint]:[]))){const file=fileMap.current.get(fp);if(file)await archiveFile(file,fp).catch(()=>{});}if(account&&!await account.flush())throw Error("sync");if(!gameWritesConfirmed(savingGames,store.getState().vault.entities))throw Error("concurrent change");close();
          }catch{setError({key:"Não foi possível concluir. Confira os dados e tente novamente."});}finally{setSaveBusy(false);}
        }}>{t("save",{count:selected.length})}</ActionButton>
      </>}
    </div>
    {reviewPool&&pools.some(p=>p.id===reviewPool.id)&&<PoolForm pool={pools.find(p=>p.id===reviewPool.id)} suggestedParticipants={reviewPool.names} close={()=>setReviewPool(null)} onSaved={id=>{setPool(id);setDetectedNames([]);}}/>}
  </Modal>;
}
