import {useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {ArrowDownToLine,Upload} from "lucide-react";
import {ActionButton} from "./Feedback/Feedback";
import "./backupSettings.css";

export default function BackupSettings({backup,restore}:{backup:()=>void;restore:(file:File)=>Promise<void>}){
 const {t}=useTranslation();
 const picker=useRef<HTMLInputElement>(null),inFlight=useRef(false);
 const [importing,setImporting]=useState(false);
 async function importFile(file:File){
  if(inFlight.current)return;
  inFlight.current=true;setImporting(true);
  try{await restore(file);}finally{inFlight.current=false;setImporting(false);}
 }
 return <section className="panel settings backup-settings">
  <h2>{t("Backup dos dados")}</h2>
  <p>{t("Os registros são sincronizados com sua conta. Você também pode exportar uma cópia de segurança. O backup não contém os arquivos originais.")}</p>
  <div className="backup-actions">
   <ActionButton type="button" className="secondary" disabled={importing} onClick={backup}><ArrowDownToLine size={19} aria-hidden="true"/><span>{t("Exportar backup")}</span></ActionButton>
   <ActionButton type="button" className="secondary" busy={importing} onClick={()=>picker.current?.click()}><Upload size={19} aria-hidden="true"/><span>{t("Importar backup")}</span></ActionButton>
   <input ref={picker} type="file" hidden accept="application/json,.json" disabled={importing} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void importFile(file);}}/>
  </div>
 </section>;
}
