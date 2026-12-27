import { useEffect,useRef,useState } from "react";
import {useTranslation} from "react-i18next";
import {decodeQR,readQRFile} from "../services/qr";
import {Modal} from "./Shared";
export default function QRImport({close,onRead}:{close:()=>void;onRead:(text:string)=>void}){
  const {t}=useTranslation();
  const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null);
  const active=useRef(true);
  const [camera,setCamera]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;stream.current?.getTracks().forEach(t=>t.stop());}},[]);
  async function start(){
    setError(false);setBusy(true);
    try {
      const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
      if(!active.current){next.getTracks().forEach(t=>t.stop());return;}
      stream.current=next;setCamera(true);
      if(video.current){video.current.srcObject=next;await video.current.play();}
    }catch{setError(true);}finally{if(active.current)setBusy(false);}
  }
  async function scan(){
    setBusy(true);setError(false);
    try{const value=video.current&&await decodeQR(video.current);if(value)onRead(value);else setError(true);}catch{setError(true);}finally{setBusy(false);}
  }
  return <Modal title={t("Ler QR Code")} close={close}>
    <p>{t("Leia o código localmente. A identificação não valida o comprovante na Caixa.")}</p>
    <video ref={video} muted playsInline style={{width:"100%",borderRadius:12,display:camera?"block":"none"}}/>
    {!camera?<button className="secondary" disabled={busy} onClick={()=>void start()}>{t("Abrir câmera")}</button>:<button className="primary" disabled={busy} onClick={()=>void scan()}>{t("Capturar QR Code")}</button>}
    <label className="secondary file-btn">{t("Selecionar imagem com QR Code")}<input type="file" accept="image/*" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(!file)return;setBusy(true);setError(false);void readQRFile(file).then(value=>value?onRead(value):setError(true)).catch(()=>setError(true)).finally(()=>setBusy(false));}}/></label>
    {error&&<p className="error" role="alert">{t("Não foi possível ler o QR Code. Tente outra imagem ou use a importação de comprovante.")}</p>}
  </Modal>;
}
