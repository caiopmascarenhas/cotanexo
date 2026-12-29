import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Search } from "lucide-react";
import { useAppDispatch, useAppSelector,useAppStore } from "../app/hooks";
import { gameSelectors, linkPoolGames } from "../features/vault";
import { modes, money } from "../domain/lotteries";
import { Balls, Modal, Pagination } from "./Shared";
import {useAccount} from "./AccountWorkspace";
import {ActionButton} from "./Feedback/Feedback";

export default function PoolLinks({
  poolId,
  close,
}: {
  poolId: string;
  close: () => void;
}) {
  const {t}=useTranslation();
  const dispatch = useAppDispatch();
  const account=useAccount(),store=useAppStore();
  const [busy,setBusy]=useState(false),[error,setError]=useState(false);
  const games = useAppSelector((s) => gameSelectors.selectAll(s.vault));
  const eligible = games.filter((g) => !g.poolId || g.poolId === poolId);
  const [selected, setSelected] = useState(
    () => new Set(eligible.filter((g) => g.poolId === poolId).map((g) => g.id)),
  );
  const [baseline]=useState(()=>eligible.filter(g=>g.poolId===poolId).map(g=>g.id));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const filtered = eligible.filter((g) =>
    [modes[g.mode].name, g.contest, g.note]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / 5)));
  return (
    <Modal title={t("Vincular comprovantes")} closeDisabled={busy} close={close}>
      <div className="form">
        <p>
          {t("Selecione os jogos já registrados que pertencem ao mesmo bolão. Um jogo não pode integrar dois bolões.")}
        </p>
        <label className="pool-search">
          <Search size={17} />
          <input
            aria-label={t("Buscar jogos")}
            placeholder={t("Buscar concurso ou modalidade")}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <div className="pool-link-list">
          {filtered.slice((current - 1) * 5, current * 5).map((g) => (
            <label key={g.id} className="pool-link-row">
              <input
                type="checkbox"
                checked={selected.has(g.id)} disabled={busy}
                onChange={(e) =>
                  setSelected((old) => {
                    const next = new Set(old);
                    if (e.target.checked) next.add(g.id);
                    else next.delete(g.id);
                    return next;
                  })
                }
              />
              <div>
                <b>
                  {modes[g.mode].name} · {t("Concurso")} {g.contest}
                </b>
                <small>{money(g.cost)}</small>
                <Balls mode={g.mode} numbers={g.numbers} />
              </div>
            </label>
          ))}
        </div>
        {!filtered.length && (
          <p className="muted">
            {t("Nenhum comprovante disponível. Registre o jogo primeiro.")}
          </p>
        )}
        <Pagination
          page={current}
          total={filtered.length}
          size={5}
          onChange={setPage}
        />
        {error&&<p className="notice warning" role="alert">{t("Não foi possível concluir. Confira os dados e tente novamente.")}</p>}
        <ActionButton className="primary" busy={busy} onClick={async()=>{
          if(busy)return;setBusy(true);setError(false);
          try{
           if(account&&!await account.refresh())throw Error("sync");
           const vault=store.getState().vault;
           if(!vault.pools.entities[poolId])throw Error("pool removed");
           const current=gameSelectors.selectAll(vault).filter(g=>g.poolId===poolId).map(g=>g.id);
           const same=(ids:string[],target:ReadonlySet<string>)=>ids.length===target.size&&ids.every(id=>target.has(id));
           if(!same(current,new Set(baseline))&&!same(current,selected))throw Error("concurrent change");
           if([...selected].some(id=>!vault.entities[id]||(vault.entities[id]?.poolId&&vault.entities[id]?.poolId!==poolId)))throw Error("invalid link");
           dispatch(linkPoolGames({poolId,gameIds:[...selected]}));
           if(account&&!await account.flush())throw Error("sync");
           if(!same(gameSelectors.selectAll(store.getState().vault).filter(g=>g.poolId===poolId).map(g=>g.id),selected))throw Error("concurrent change");
           close();
          }catch{setError(true);}finally{setBusy(false);}
        }}>{t("Salvar vínculos ({{count}})",{count:selected.size})}</ActionButton>
      </div>
    </Modal>
  );
}
