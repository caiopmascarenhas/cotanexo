import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
import {listArchivedFiles,deleteArchivedFile,downloadBlob} from "../services/localVault";
import {Modal} from "./Shared";
type Entry=Awaited<ReturnType<typeof listArchivedFiles>>[number];
export default function ArchiveSettings(){
  const {t}=useTranslation();
  const [files,setFiles]=useState<Entry[]>([]),[failed,setFailed]=useState(false),[remove,setRemove]=useState<Entry>();
  function refresh(){void listArchivedFiles().then(setFiles).catch(()=>setFailed(true));}
  useEffect(refresh,[]);
  return <section className="panel settings"><h2>{t("Comprovantes originais")}</h2><p>{t("Arquivos importados ficam neste dispositivo. O backup JSON não inclui os arquivos originais.")}</p>
    {failed?<p className="error">{t("Armazenamento de arquivos indisponível.")}</p>:<p>{t("{{count}} arquivo(s) arquivado(s)",{count:files.length})}</p>}
    {files.map(f=><div className="archive-row" key={f.fingerprint}><span>{f.name}<small>{(f.blob.size/1024).toFixed(0)} KB</small></span><button className="secondary" onClick={()=>downloadBlob(f.blob,f.name)}>{t("Baixar")}</button><button className="text-btn" onClick={()=>setRemove(f)}>{t("Excluir")}</button></div>)}
    {remove&&<Modal title={t("Excluir arquivo original?")} size="compact" close={()=>setRemove(undefined)}><p>{t("Os jogos registrados serão mantidos.")}</p><button className="danger" onClick={()=>{void deleteArchivedFile(remove.fingerprint).then(()=>{setRemove(undefined);refresh();}).catch(()=>setFailed(true));}}>{t("Excluir")}</button></Modal>}
  </section>;
}
