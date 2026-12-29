import {useState} from "react";
import {useTranslation} from "react-i18next";
import {Cloud,LogOut,RefreshCw,Upload,Download,History} from "lucide-react";
import {useAccount,currentSnapshot} from "./AccountWorkspace";
import {store} from "../app/store";
import {importSnapshot,loadSnapshot,snapshotSchema} from "../features/vault";
import {readLegacySnapshot,readLegacyFiles,archiveFile,downloadBlob} from "../services/localVault";
import {uploadCloudFiles,downloadCloudFiles} from "../services/cloudVault";
import {Skeleton} from "./Skeleton/Skeleton";
import {ActionButton} from "./Feedback/Feedback";
import {Modal} from "./Shared";
import ProfileSettings from "./ProfileSettings";
const states={loading:"Aguarde…",saved:"Sincronizado com a nuvem",pending:"Salvando alterações…",error:"Sincronização indisponível. Tente novamente.",conflict:"Outra sessão alterou os registros. Seu rascunho foi preservado."};
export default function CloudSettings({visible}:{visible:boolean}){
 const {t}=useTranslation(),account=useAccount();
 const [busy,setBusy]=useState<string|null>(null),[message,setMessage]=useState(""),[legacy,setLegacy]=useState(false),[resolve,setResolve]=useState(false);
 if(!visible||!account)return null;
 const {user,status,flush,logout}=account;
 async function run(action:"sync"|"logout"|"upload"|"download"|"legacy"){
  if(!account||busy)return;setBusy(action);setMessage("");
  try{
   if(action==="sync"){if(!await account.refresh())throw Error();setMessage(t("Sincronizado com a nuvem"));}
   if(action==="logout"){if(!await logout())throw Error();}
   if(action==="upload"||action==="download"){const result=await (action==="upload"?uploadCloudFiles:downloadCloudFiles)(user.id,currentSnapshot());setMessage(t("Arquivos: {{successful}} concluídos, {{failed}} falharam, {{missing}} indisponíveis.",result));}
   if(action==="legacy"){
    const owner=localStorage.getItem("cotanexo:legacy-owner");if(owner&&owner!==user.id)throw Error();
    const stored=await readLegacySnapshot().catch(()=>undefined);
    const fallback=loadSnapshot(),parsed=snapshotSchema.safeParse(stored);
    const snapshot=fallback.games.length||fallback.pools.length?fallback:parsed.success?parsed.data:fallback;
    localStorage.setItem("cotanexo:legacy-owner",user.id);store.dispatch(importSnapshot(snapshot));
    const fingerprints=new Set(snapshot.games.map(g=>g.sourceFingerprint));
    for(const f of await readLegacyFiles().catch(()=>[]))if(fingerprints.has(f.fingerprint))await archiveFile(new File([f.blob],f.name,{type:f.blob.type}),f.fingerprint);
    setMessage(t("Registros antigos importados."));
   }
  }catch{setMessage(t("Não foi possível concluir. Confira os dados e tente novamente."));}finally{setBusy(null);}
 }
 return <section className="panel settings cloud-settings"><h2><Cloud size={19}/> {t("Conta e nuvem")}</h2>
 <ProfileSettings/><p role="status" aria-busy={busy==="sync"}>{busy==="sync"?<Skeleton width="60%" height={16}/>:t(states[status])}</p>
 {account.recovery&&<ActionButton className="secondary" onClick={()=>void account.downloadRecovery()}><Download size={17}/>{t("Baixar alterações preservadas")}</ActionButton>}
 {status==="conflict"&&<><button className="secondary" onClick={()=>downloadBlob(new Blob([JSON.stringify(currentSnapshot(),null,2)],{type:"application/json"}),"cotanexo-rascunho.json")}>{t("Baixar rascunho local")}</button><button className="secondary" onClick={()=>setResolve(true)}>{t("Usar versão da nuvem")}</button></>}
 <ActionButton className="primary wide" busy={busy==="sync"} disabled={!!busy} onClick={()=>void run("sync")}><RefreshCw size={18}/>{t("Sincronizar agora")}</ActionButton>
 <button className="secondary" disabled={Boolean(busy)} onClick={()=>setLegacy(true)}><History size={18}/> {t("Importar registros antigos deste dispositivo")}</button>
 <ActionButton className="secondary" busy={busy==="upload"} disabled={!!busy} onClick={()=>void run("upload")}><Upload size={18}/>{t("Enviar comprovantes à nuvem")}</ActionButton>
 <ActionButton className="secondary" busy={busy==="download"} disabled={!!busy} onClick={()=>void run("download")}><Download size={18}/>{t("Baixar comprovantes da nuvem")}</ActionButton>
 <ActionButton className="text-btn" busy={busy==="logout"} disabled={!!busy} onClick={()=>void run("logout")}><LogOut size={18}/>{t("Sair da conta")}</ActionButton>
 {message&&<p role="status">{message}</p>}
 {resolve&&<Modal size="compact" title={t("Usar versão da nuvem")} close={()=>{if(!busy)setResolve(false);}}><p>{t("Baixe o rascunho local antes de substituir as alterações não sincronizadas pela versão da nuvem.")}</p><ActionButton className="primary" busy={busy==="resolve"} onClick={()=>{setBusy("resolve");downloadBlob(new Blob([JSON.stringify(currentSnapshot(),null,2)],{type:"application/json"}),"cotanexo-rascunho.json");void account.reload().then(ok=>{setResolve(false);if(!ok)setMessage(t("Não foi possível consultar a nuvem."));}).finally(()=>setBusy(null));}}>{t("Baixar e carregar versão da nuvem")}</ActionButton></Modal>}
 {legacy&&<Modal size="compact" title={t("Importar registros antigos deste dispositivo")} close={()=>{if(!busy)setLegacy(false);}}><p>{t("Importe apenas registros que pertencem a você. Eles serão associados à sua conta.")}</p><ActionButton className="primary" busy={busy==="legacy"} onClick={()=>{void run("legacy").then(()=>setLegacy(false));}}>{t("Confirmar")}</ActionButton></Modal>}
 </section>;
}
