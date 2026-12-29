import {modes,type Mode} from "../../domain/lotteries";
import {useTranslation} from "react-i18next";
import "./Skeleton.i18n";
import type { CSSProperties } from "react";
import "./skeleton.css";

export function Skeleton({ width = "100%", height = 14, round = false }: {
  width?: number | string; height?: number; round?: boolean;
}) {
  return <span aria-hidden="true" className={"skeleton" + (round ? " skeleton-round" : "")}
    style={{ "--skeleton-width": typeof width === "number" ? width + "px" : width, "--skeleton-height": height + "px" } as CSSProperties} />;
}

export function GameCardSkeleton({numbers=6}:{numbers?:number}){
 const {t}=useTranslation("components.skeleton");
 return <article className="game-card" role="status" aria-busy="true" aria-label={t("loading")}>
  <div className="spread"><Skeleton width={100} height={16}/><Skeleton width={84} height={24}/></div>
  <div className="spread game-heading"><div className="skeleton-game-heading"><Skeleton width={142} height={21}/><Skeleton width={158} height={14}/><Skeleton width={124} height={14}/></div><div className="skeleton-card-buttons">{[1,2,3].map(i=><Skeleton key={i} width={32} height={32}/>)}</div></div>
  <BallPlaceholders count={numbers}/>
  <section className="item-participants"><div className="spread item-participants-head"><Skeleton width={130} height={15}/><Skeleton width={78} height={34}/></div><Skeleton width="60%" height={14}/></section>
  <div className="game-footer"><Skeleton width="56%" height={15}/></div>
 </article>;
}
export function BallPlaceholders({count}:{count:number}){
 return <div className="balls" aria-hidden="true">{Array.from({length:count},(_,i)=><span className="ball skeleton-ball" key={i}><Skeleton width="100%" height={36} round/></span>)}</div>;
}
export function ResultSkeleton({mode="megasena",scheduled=false}:{mode?:Mode;scheduled?:boolean}){
 const {t}=useTranslation("components.skeleton");
 const number=mode==="lotomania"?20:mode==="timemania"?7:mode==="federal"?5:modes[mode].base;
 const tiers=modes[mode].tiers.length||3;
 return <article className={"draw-card"+(scheduled?" scheduled-card":"")} role="status" aria-label={t("loading")} aria-busy="true" style={scheduled?{marginBottom:16}:undefined}>
  {scheduled?<><div className="spread"><Skeleton width={120} height={16}/><Skeleton width={78} height={22}/></div><div className="spread"><Skeleton width={100} height={15}/><Skeleton width={100} height={15}/></div><div><Skeleton width="40%" height={14}/><Skeleton width="65%" height={27}/></div><div className="draw-meta"><Skeleton width={18} height={18}/><Skeleton width={115} height={15}/></div></>:<>
    <div className="spread"><Skeleton width={110}/><Skeleton width={90}/></div><Skeleton width="55%" height={27}/>
    <BallPlaceholders count={number}/>{mode==="duplasena"&&<><Skeleton width={100}/><BallPlaceholders count={6}/></>}
    <div className="prize-table">{Array.from({length:tiers+1},(_,i)=><div key={i}><Skeleton width="80%"/><Skeleton width="70%"/><Skeleton width="90%"/></div>)}</div>
    <Skeleton width="70%"/>
  </>}
 </article>;
}

export function ContestSkeleton({ compact = false,count=6 }: { compact?: boolean;count?:number }) {
  return <div className="contest-row skeleton-contest" aria-hidden="true">
    <div className="contest-row-info"><Skeleton width={105}/><Skeleton width={85} height={11}/></div>
    {!compact && <BallPlaceholders count={count}/>}
    <div className="contest-row-tail"><Skeleton width={62} height={23}/></div>
  </div>;
}

export function LoadingHint({ label }: { label: string }) {
  return <div className="loading-hint" role="status" aria-live="polite">
    <span>{label}</span><Skeleton width="100%" height={4} />
  </div>;
}
