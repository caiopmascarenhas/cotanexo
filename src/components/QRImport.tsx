import { useEffect,useRef,useState } from "react";
import {useTranslation} from "react-i18next";
import {decodeQR,readQRFile} from "../services/qr";
import {LoaderCircle} from "lucide-react";
import {Modal} from "./Shared";
export default function QRImport({close,onRead}:{close:()=>void;onRead:(text:string)=>void}){
  const {t}=useTranslation();
  const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null);
  const active=useRef(true);
  const [camera,setCamera]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;stream.current?.getTracks().forEach(t=>t.stop());}},[]);
  const readRef=useRef(onRead);
  useEffect(()=>{readRef.current=onRead;},[onRead]);
  useEffect(()=>{
    if(!camera)return;
    let cancelled=false, timer:ReturnType<typeof setTimeout>;
    async function tick(){
      if(cancelled)return;
      try{const el=video.current;const value=el&&el.readyState>=2?await decodeQR(el):undefined;if(cancelled)return;if(value){readRef.current(value);return;}}catch{}
      if(!cancelled)timer=setTimeout(tick,350);
    }
    timer=setTimeout(tick,350);
    return()=>{cancelled=true;clearTimeout(timer);};
  },[camera]);
  async function start(){
    setError(false);setBusy(true);
    try {
      const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
      if(!active.current){next.getTracks().forEach(t=>t.stop());return;}
      stream.current=next;
      if(video.current){video.current.srcObject=next;await video.current.play();}
      if(active.current)setCamera(true);
    }catch{stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;if(active.current){setCamera(false);setError(true);}}finally{if(active.current)setBusy(false);}
  }
  async function scan(){
    setBusy(true);setError(false);
    try{const value=video.current&&await decodeQR(video.current);if(value)onRead(value);else setError(true);}catch{setError(true);}finally{setBusy(false);}
  }
  return <Modal title={t("Ler QR Code")} close={close} expanded>
    <p>{t("Leia o código localmente. A identificação não valida o comprovante na Caixa.")}</p>
    <video ref={video} muted autoPlay playsInline style={{width:"100%",maxHeight:"55dvh",objectFit:"contain",borderRadius:12,display:camera?"block":"none"}}/>
    {!camera?<button className="secondary" disabled={busy} onClick={()=>void start()}>{busy?<LoaderCircle className="spin" size={20}/>:t("Abrir câmera")}</button>:<button className="primary" disabled={busy} onClick={()=>void scan()}>{busy?<LoaderCircle className="spin" size={20}/>:t("Capturar QR Code")}</button>}
    <label className="secondary file-btn">{t("Selecionar imagem com QR Code")}<input type="file" accept="image/*" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;setBusy(true);setError(false);void readQRFile(file).then(value=>value?onRead(value):setError(true)).catch(()=>setError(true)).finally(()=>setBusy(false));}}/></label>
    {error&&<p className="error" role="alert">{t("Não foi possível ler o QR Code. Tente outra imagem ou use a importação de comprovante.")}</p>}
  </Modal>;
}
