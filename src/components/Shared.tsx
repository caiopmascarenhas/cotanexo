import {useTranslation} from "react-i18next";
import "./Shared/Shared.i18n";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { modes, num, displayMode, gameMatchIndices, type Game,type Draw,type Mode } from "../domain/lotteries";
export function Balls({
  numbers,
  mode,
  hits = [],
  hitIndices,
}: {
  numbers: number[];
  mode: Mode;
  hits?: number[];
  hitIndices?: number[];
}) {
  const {t}=useTranslation("components.shared");
  const indices=hitIndices===undefined?undefined:new Set(hitIndices);
  return (
    <div className="balls">
      {numbers.map((n, i) => {
        const matched=indices?indices.has(i):hits.includes(n);
        const label=mode==="loteca"?["1","X","2"][n-1]??n:num(n,mode);
        return <span key={i} className={"ball "+(matched?"hit":"")} title={matched?t("{{number}} sorteado",{number:label}):undefined} aria-label={matched?t("{{number}} sorteado",{number:label}):undefined}>{label}</span>;
      })}
    </div>
  );
}
export function GameBalls({game,draw}:{game:Pick<Game,"mode"|"contest"|"numbers">;draw?:Draw}){
  return <Balls mode={game.mode} numbers={game.numbers} hitIndices={gameMatchIndices(game,draw)??[]}/>;
}
export function GameMatchCount({game,draw}:{game:Pick<Game,"mode"|"contest"|"numbers">;draw?:Draw}){
  const {t}=useTranslation("components.shared");
  const matched=gameMatchIndices(game,draw);
  return matched===null?null:<>{matched.length===1?t("1 acerto"):t("{{count}} acertos",{count:matched.length})} · </>;
}
export function ModeTag({ mode,contest }: { mode: Mode; contest?: number }) {
  mode=contest?displayMode(mode,contest):mode;
  return (
    <span className="mode-tag" style={{ color: modes[mode].color }}>
      <span style={{ background: modes[mode].color }} />
      {modes[mode].name}
    </span>
  );
}
export { default as Modal } from "./Modal/Modal";
export function Pagination({
  page,
  total,
  size,
  onChange,
}: {
  page: number;
  total: number;
  size: number;
  onChange: (p: number) => void;
}) {
  const {t}=useTranslation("components.shared");
  const pages = Math.max(1, Math.ceil(total / size));
  return total > size ? (
    <div className="pagination">
      <button
        type="button"
        className="secondary"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label={t("previous")}
      >
        <ChevronLeft size={18} />
      </button>
      <span>
        {t("page",{page,pages})}
      </span>
      <button
        type="button"
        className="secondary"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
        aria-label={t("next")}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  ) : null;
}
