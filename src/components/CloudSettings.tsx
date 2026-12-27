import {useState} from "react";
import {useTranslation} from "react-i18next";
import {Cloud,LogOut} from "lucide-react";
import {useAccount,currentSnapshot} from "./AccountWorkspace";
import {store} from "../app/store";
import {importSnapshot,loadSnapshot,snapshotSchema} from "../features/vault";
import {readLegacySnapshot,readLegacyFiles,archiveFile,downloadBlob} from "../services/localVault";
import {uploadCloudFiles,downloadCloudFiles} from "../services/cloudVault";
import {Modal} from "./Shared";
const states={loading:"Aguarde…",saved:"Sincronizado com a nuvem",pending:"Salvando alterações…",error:"Sincronização indisponível. Tente novamente.",conflict:"Outra sessão alterou os registros. Seu rascunho foi preservado."};
export default function CloudSettings({visible}:{visible:boolean}){
 const {t}=useTranslation(),account=useAccount();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[legacy,setLegacy]=useState(false),[resolve,setResolve]=useState(false);
 if(!visible||!account)return null;
 const {user,status,flush,logout}=account;
 async function run(action:"sync"|"logout"|"upload"|"download"|"legacy"){
  if(!account||busy)return;setBusy(true);setMessage("");
  try{
   if(action==="sync"){if(!await flush())throw Error();}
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
  }catch{setMessage(t("Não foi possível concluir. Confira os dados e tente novamente."));}finally{setBusy(false);}
 }
 return <section className="panel settings"><h2><Cloud size={19}/> {t("Conta e nuvem")}</h2>
 <div className="notice account-status">{user.email}</div><p role="status">{t(states[status])}</p>
 {status==="conflict"&&<><button className="secondary" onClick={()=>downloadBlob(new Blob([JSON.stringify(currentSnapshot(),null,2)],{type:"application/json"}),"cotanexo-rascunho.json")}>{t("Baixar rascunho local")}</button><button className="secondary" onClick={()=>setResolve(true)}>{t("Usar versão da nuvem")}</button></>}
 <button className="secondary" disabled={busy} onClick={()=>void run("sync")}>{t("Sincronizar agora")}</button>
 <button className="secondary" disabled={busy} onClick={()=>setLegacy(true)}>{t("Importar registros antigos deste dispositivo")}</button>
 <button className="secondary" disabled={busy} onClick={()=>void run("upload")}>{t("Enviar comprovantes à nuvem")}</button>
 <button className="secondary" disabled={busy} onClick={()=>void run("download")}>{t("Baixar comprovantes da nuvem")}</button>
 <button className="text-btn" disabled={busy} onClick={()=>void run("logout")}><LogOut size={17}/>{t("Sair da conta")}</button>
 {message&&<p role="status">{message}</p>}
 {resolve&&<Modal size="compact" title={t("Usar versão da nuvem")} close={()=>setResolve(false)}><p>{t("Baixe o rascunho local antes de substituir as alterações não sincronizadas pela versão da nuvem.")}</p><button className="primary" onClick={()=>{downloadBlob(new Blob([JSON.stringify(currentSnapshot(),null,2)],{type:"application/json"}),"cotanexo-rascunho.json");void account.reload().then(ok=>{setResolve(false);if(!ok)setMessage(t("Não foi possível consultar a nuvem."));});}}>{t("Baixar e carregar versão da nuvem")}</button></Modal>}
 {legacy&&<Modal size="compact" title={t("Importar registros antigos deste dispositivo")} close={()=>setLegacy(false)}><p>{t("Importe apenas registros que pertencem a você. Eles serão associados à sua conta.")}</p><button className="primary" onClick={()=>{setLegacy(false);void run("legacy");}}>{t("Confirmar")}</button></Modal>}
 </section>;
}
