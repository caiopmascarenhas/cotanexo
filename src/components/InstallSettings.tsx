import {useEffect,useState} from "react";
import {useTranslation} from "react-i18next";
type InstallPrompt=Event&{prompt:()=>Promise<void>};
let savedPrompt:InstallPrompt|null=null;
if(typeof window!=="undefined")window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();savedPrompt=e as InstallPrompt;});
export default function InstallSettings(){
  const {t}=useTranslation();
  const [prompt,setPrompt]=useState<InstallPrompt|null>(savedPrompt);
  useEffect(()=>{const event=(e:Event)=>{e.preventDefault();setPrompt(e as InstallPrompt);};window.addEventListener("beforeinstallprompt",event);return()=>window.removeEventListener("beforeinstallprompt",event);},[]);
  return <section className="panel settings"><h2>{t("Instalar aplicativo")}</h2><p>{t("Adicione o CotaNexo à tela inicial. Seus registros podem ser consultados sem internet; novos resultados exigem conexão.")}</p>{prompt?<button className="primary" onClick={()=>void prompt.prompt().finally(()=>{savedPrompt=null;setPrompt(null);})}>{t("Instalar")}</button>:<p>{t("No Safari, use Compartilhar e Adicionar à Tela de Início. Em outros navegadores, procure Instalar aplicativo no menu.")}</p>}</section>;
}
