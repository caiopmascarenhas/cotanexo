import type {ButtonHTMLAttributes,ReactNode} from "react";
import {LoaderCircle} from "lucide-react";
import {useTranslation} from "react-i18next";
import {Skeleton} from "../Skeleton/Skeleton";
import "./feedback.css";

export function ActionButton({busy=false,children,disabled,className="",...props}:
 ButtonHTMLAttributes<HTMLButtonElement>&{busy?:boolean;children:ReactNode}){
 return <button {...props} className={className+" action-feedback"} disabled={disabled||busy} aria-busy={busy}>
  <span className={busy?"action-hidden":"action-content"}>{children}</span>
  {busy&&<LoaderCircle className="spin action-spinner" size={20} aria-hidden="true"/>}
 </button>;
}
export function PaymentSwitch({checked,onChange,label,disabled=false}:{checked:boolean;onChange:(value:boolean)=>void;label:string;disabled?:boolean}){
 return <label className="payment-switch"><span>{label}</span><input type="checkbox" role="switch" checked={checked}
  disabled={disabled} onChange={e=>onChange(e.target.checked)}/><span className="payment-track" aria-hidden="true"/></label>;
}
export function ListSkeleton({count=3,avatar=false}:{count?:number;avatar?:boolean}){
 const {t}=useTranslation("components.skeleton");
 return <div className="list-skeleton" role="status" aria-busy="true" aria-label={t("loading")}>
  {Array.from({length:count},(_,i)=><div className="list-skeleton-row" key={i}>
   {avatar&&<Skeleton width={44} height={44} round/>}
   <div className="list-skeleton-text"><Skeleton width="65%" height={16}/><Skeleton width="43%" height={11}/></div>
   <Skeleton width={65} height={27}/>
  </div>)}
 </div>;
}
export function AccountSkeleton({workspace=false}:{workspace?:boolean}){
 const {t}=useTranslation("components.skeleton");
 return workspace?<main className="workspace-skeleton" role="status" aria-busy="true" aria-label={t("loading")}>
  <Skeleton width="36%" height={34}/><Skeleton width="60%"/>
  <div className="workspace-skeleton-stats">{Array.from({length:4},(_,i)=><div className="panel" key={i}><Skeleton width="50%"/><Skeleton width="65%" height={32}/></div>)}</div>
  <ListSkeleton count={4} avatar/>
 </main>:<main className="account-page" role="status" aria-busy="true" aria-label={t("loading")}><section className="panel account-card">
  <div className="spread"><Skeleton width={48} height={48} round/><Skeleton width="45%" height={25}/></div>
  <Skeleton width="75%" height={28}/><Skeleton width="100%" height={16}/>
  <Skeleton height={50}/><Skeleton height={50}/><Skeleton height={50}/><Skeleton width="55%"/>
 </section></main>;
}
