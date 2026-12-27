import { key,type Game } from "./lotteries";
export function gameSignature(game:Pick<Game,"mode"|"contest"|"numbers"|"extra">) {
  const positional=game.mode==="supersete"||game.mode==="loteca";
  const numbers=positional?game.numbers:[...game.numbers].sort((a,b)=>a-b);
  return [key(game.mode,game.contest),numbers.join(","),game.extra.trim().toLowerCase()].join(":");
}
export function duplicateGames(candidate:Game[],existing:Game[]){
  const identities=new Set(existing.map(gameSignature));
  const seen=new Set<string>();
  return candidate.filter(g=>{
    const signature=gameSignature(g), duplicate=identities.has(signature)||seen.has(signature);
    seen.add(signature);return duplicate;
  });
}
