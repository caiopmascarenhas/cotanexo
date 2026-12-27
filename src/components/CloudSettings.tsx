import {useEffect,useState,useRef} from "react";
import {useTranslation} from "react-i18next";
import {Cloud, CloudUpload, CloudDownload, LogOut} from "lucide-react";
import type {Session} from "@supabase/supabase-js";
import {supabase,recoveryLink} from "../services/supabase";
import {useAppDispatch,useAppStore} from "../app/hooks";
import {gameSelectors,poolSelectors,importSnapshot,type Snapshot} from "../features/vault";
import {readCloudBackup,saveCloudBackup,uploadCloudFiles,downloadCloudFiles,type CloudBackup} from "../services/cloudVault";
import {downloadBlob} from "../services/localVault";
import {Modal} from "./Shared";
import CloudAuthForm from "./CloudAuthForm";
import {formatDate} from "../domain/contests";
export default function CloudSettings({visible}:{visible:boolean}){
 const {t}=useTranslation(),store=useAppStore(),dispatch=useAppDispatch();
 const [session,setSession]=useState<Session|null>(null),[ready,setReady]=useState(false),[recovery,setRecovery]=useState(false),[authOpen,setAuthOpen]=useState(false);
 const [remote,setRemote]=useState<CloudBackup|null>(null),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[failed,setFailed]=useState(false);
 const [confirm,setConfirm]=useState<"upload"|"restore"|"files"|"download"|null>(null);
 const userId=session?.user.id;
 const userRef=useRef<string|undefined>(undefined);
 useEffect(()=>{
  if(!supabase){setReady(true);return;}
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,next)=>{
   if(userRef.current!==next?.user.id){userRef.current=next?.user.id;setRemote(null);setLoaded(false);setConfirm(null);setMessage("");}
   setSession(next);setReady(true);if(event==="PASSWORD_RECOVERY"||(event==="INITIAL_SESSION"&&next&&recoveryLink)){setAuthOpen(false);setRecovery(true);}
   if(next)setAuthOpen(false);
  });
  return()=>subscription.unsubscribe();
 },[]);
 const current=():Snapshot=>{const v=store.getState().vault;return {version:1,games:gameSelectors.selectAll(v),pools:poolSelectors.selectAll(v.pools),draws:Object.values(v.draws)};};
 async function refresh(){
  if(!userId)return;const id=userId;setBusy(true);setMessage("");setFailed(false);
  try{const data=await readCloudBackup(id);if(userRef.current===id){setRemote(data);setLoaded(true);}}
  catch{if(userRef.current===id){setLoaded(false);setFailed(true);setMessage(t("Não foi possível consultar a nuvem."));}}
  finally{setBusy(false);}
 }
 useEffect(()=>{if(visible&&userId&&!loaded&&!busy)void refresh();},[visible,userId]); // Only load on account/settings entry; explicit refresh on error.
 async function run(){
  if(!userId||!confirm||!loaded)return;
  const id=userId,operation=confirm;setConfirm(null);setBusy(true);setMessage("");setFailed(false);
  try{
   if(operation==="upload"){const data=await saveCloudBackup(id,current(),remote?.revision??null);if(userRef.current===id)setRemote(data);if(userRef.current===id)setMessage(t("Backup na nuvem salvo."));}
   else if(operation==="restore"&&remote){
    const latest=await readCloudBackup(id);if(!latest||latest.revision!==remote.revision||userRef.current!==id)throw Error("Backup changed");
    const local=current();downloadBlob(new Blob([JSON.stringify(local,null,2)],{type:"application/json"}),"cotanexo-backup-local.json");
    dispatch(importSnapshot(latest.snapshot));setMessage(t("Registros da nuvem importados. Seus outros registros locais foram mantidos."));
   } else if(operation==="files"||operation==="download"){
    const result=operation==="files"?await uploadCloudFiles(id,current()):remote?await downloadCloudFiles(id,remote.snapshot):{successful:0,failed:0,missing:0};
    setMessage(t("Arquivos: {{successful}} concluídos, {{failed}} falharam, {{missing}} indisponíveis.",result));setFailed(result.failed>0||result.missing>0);
   }
  }catch{if(userRef.current===id){setFailed(true);setMessage(t("Não foi possível concluir a sincronização. Atualize o backup da nuvem antes de tentar novamente."));setLoaded(false);}}
  finally{setBusy(false);}
 }
 async function signOut(){
  if(!supabase)return;setBusy(true);
  try{const {error}=await supabase.auth.signOut({scope:"local"});if(error)throw error;}
  catch{setFailed(true);setMessage(t("Não foi possível concluir. Confira os dados e tente novamente."));}
  finally{setBusy(false);}
 }
 return <>
 {visible&&<section className="panel settings"><h2><Cloud size={19}/> {t("Conta e nuvem")}</h2><p>{t("Continue usando o aplicativo sem conta ou salve uma cópia privada na nuvem. Os registros locais permanecem neste navegador, mesmo ao sair.")}</p>
 {!ready?<p>{t("Aguarde…")}</p>:!session?<button className="secondary" onClick={()=>setAuthOpen(true)}>{t("Entrar ou criar conta")}</button>:<>
 <div className="notice" style={{overflowWrap:"anywhere"}}>{session.user.email}</div>
 <button className="secondary" disabled={busy} onClick={()=>void refresh()}>{t("Consultar backup na nuvem")}</button>
 {loaded&&<><p>{remote?t("Backup de {{date}} · {{count}} jogo(s)",{date:formatDate(remote.updatedAt.slice(0,10)),count:remote.snapshot.games.length}):t("Nenhum backup na nuvem.")}</p>
 <button className="primary" disabled={busy} onClick={()=>setConfirm("upload")}><CloudUpload size={18}/>{t("Salvar registros na nuvem")}</button>
 <button className="secondary" disabled={busy||!remote} onClick={()=>setConfirm("restore")}><CloudDownload size={18}/>{t("Importar registros da nuvem")}</button>
 <button className="secondary" disabled={busy} onClick={()=>setConfirm("files")}>{t("Enviar comprovantes à nuvem")}</button>
 <button className="secondary" disabled={busy||!remote} onClick={()=>setConfirm("download")}>{t("Baixar comprovantes da nuvem")}</button></>}
 <button className="text-btn" disabled={busy} onClick={()=>void signOut()}><LogOut size={17}/>{t("Sair da conta")}</button>
 </>}
 {message&&<p role="status" className={failed?"error":"notice"}>{message}</p>}
 </section>}
 {authOpen&&<Modal title={t("Entrar ou criar conta")} close={()=>setAuthOpen(false)}><CloudAuthForm/></Modal>}
 {recovery&&<Modal title={t("Nova senha")} close={()=>setRecovery(false)}><CloudAuthForm recover onCompleted={()=>setRecovery(false)}/></Modal>}
 {confirm&&<Modal title={t("Confirmar sincronização")} close={()=>setConfirm(null)} size="compact"><p>{confirm==="upload"?t("Enviar os jogos, bolões e resultados deste navegador substituirá sua cópia na nuvem."):confirm==="restore"?t("Uma cópia dos registros locais será baixada antes de importar. Registros com o mesmo identificador serão atualizados."):confirm==="files"?t("Os comprovantes vinculados aos jogos deste dispositivo serão enviados à sua área privada."):t("Os comprovantes do backup selecionado serão baixados para este dispositivo.")}</p><button className="primary" disabled={busy} onClick={()=>void run()}>{t("Confirmar")}</button></Modal>}
 </>;
}
