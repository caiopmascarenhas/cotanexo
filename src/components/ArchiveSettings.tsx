import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {Download,FileText,FileImage,Trash2,RefreshCw} from "lucide-react";
import {listArchivedFiles,deleteArchivedFile,downloadBlob} from "../services/localVault";
import {Modal} from "./Shared";
import {Skeleton} from "./Skeleton/Skeleton";
import {ActionButton} from "./Feedback/Feedback";
import "./archive.css";
type Entry=Awaited<ReturnType<typeof listArchivedFiles>>[number];
export default function ArchiveSettings(){
 const {t}=useTranslation();
 const [files,setFiles]=useState<Entry[]>([]),[failed,setFailed]=useState(false),[remove,setRemove]=useState<Entry>(),[loading,setLoading]=useState(true),[deleting,setDeleting]=useState(false);
 async function refresh(){setLoading(true);setFailed(false);try{setFiles(await listArchivedFiles());}catch{setFailed(true);}finally{setLoading(false);}}
 useEffect(()=>{void refresh();},[]);
 async function erase(){if(!remove||deleting)return;setDeleting(true);setFailed(false);try{await deleteArchivedFile(remove.fingerprint);setRemove(undefined);await refresh();}catch{setFailed(true);}finally{setDeleting(false);}}
 return <section className="panel settings archive-settings">
  <div className="spread archive-heading"><h2>{t("Comprovantes originais")}</h2><ActionButton type="button" className="secondary" busy={loading} disabled={deleting} aria-label={t("Atualizar")} onClick={()=>void refresh()}><RefreshCw size={18}/></ActionButton></div>
  <p>{t("Arquivos importados ficam neste dispositivo. O backup JSON não inclui os arquivos originais.")}</p>
  {failed&&<p className="error" role="alert">{t("Armazenamento de arquivos indisponível.")}</p>}
  <p className="muted">{loading?<Skeleton width={145} height={16}/>:t("{{count}} arquivo(s) arquivado(s)",{count:files.length})}</p>
  {loading&&!files.length?<div className="archive-list">{Array.from({length:3},(_,i)=><article className="archive-file" key={i} aria-busy="true"><Skeleton width={44} height={44}/><div className="archive-file-info"><Skeleton width="90%" height={17}/><Skeleton width="45%" height={12}/></div><div className="archive-file-actions"><Skeleton width="100%" height={42}/><Skeleton width={42} height={42}/></div></article>)}</div>:<>
  <div className="archive-list">{files.map(f=><article className={"archive-file"+(loading?" skeleton-mask":"")} inert={loading} aria-busy={loading} key={f.fingerprint}>
   <div className="archive-file-icon">{f.blob.type.startsWith("image/")?<FileImage size={25}/>:<FileText size={25}/>}</div>
   <div className="archive-file-info"><strong title={f.name}>{f.name}</strong><small>{(f.blob.size/1024).toFixed(0)} KB · {f.blob.type==="application/pdf"?"PDF":f.name.split(".").pop()?.toUpperCase()||"—"}</small></div>
   <div className="archive-file-actions"><button className="secondary" onClick={()=>downloadBlob(f.blob,f.name)}><Download size={17}/>{t("Baixar")}</button><button className="icon-btn archive-delete" aria-label={t("Excluir")} title={t("Excluir")} onClick={()=>setRemove(f)}><Trash2 size={19}/></button></div>
  </article>)}</div></>}
  {remove&&<Modal title={t("Excluir arquivo original?")} size="compact" close={()=>{if(!deleting)setRemove(undefined);}}><p>{t("Os jogos registrados serão mantidos.")}</p>{failed&&<p className="error">{t("Armazenamento de arquivos indisponível.")}</p>}<div className="modal-actions"><button className="secondary" disabled={deleting} onClick={()=>setRemove(undefined)}>{t("Cancelar")}</button><ActionButton className="danger" busy={deleting} onClick={()=>void erase()}>{t("Excluir")}</ActionButton></div></Modal>}
 </section>;
}
