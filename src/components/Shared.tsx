import {useTranslation} from "react-i18next";
import "./Shared/Shared.i18n";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { modes, num, displayMode, type Mode } from "../domain/lotteries";
export function Balls({
  numbers,
  mode,
  hits = [],
}: {
  numbers: number[];
  mode: Mode;
  hits?: number[];
}) {
  return (
    <div className="balls">
      {numbers.map((n, i) => (
        <span key={i} className={"ball " + (hits.includes(n) ? "hit" : "")}>
          {mode === "loteca" ? ["1", "X", "2"][n-1] ?? n : num(n, mode)}
        </span>
      ))}
    </div>
  );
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
