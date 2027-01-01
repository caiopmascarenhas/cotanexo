import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {GameBalls,GameMatchCount} from "./Shared";
import {assess,gameMatchIndices,type Game,type Draw} from "../domain/lotteries";
import "../i18n";
const draw:Draw={mode:"megasena",contest:3100,date:"01/01/2027",numbers:[1,3,9,26,45,54],second:[],prizes:[],nextDate:"",nextPrize:0,accumulated:false,extra:"",source:"caixa",updatedAt:"2027-01-01T12:00:00Z"};
const game:Game={id:"g",mode:"megasena",contest:3100,numbers:[4,6,8,16,24,26],date:"2026-12-31",cost:6,note:"",extra:"",source:"manual",createdAt:"2026-12-31"};
describe("highlight drawn numbers regardless of prize",()=>{
 it("marks the single 26 even when the Mega da Virada ticket is not a winner",()=>{
  expect(assess(game,draw).status).toBe("lost");
  const html=renderToStaticMarkup(<><GameBalls game={game} draw={draw}/><GameMatchCount game={game} draw={draw}/></>);
  expect(html).toContain('class="ball hit" title="26 sorteado" aria-label="26 sorteado">26');
  expect((html.match(/class="ball hit"/g)||[]).length).toBe(1);
  expect(html).toContain("1 acerto");
 });
 it("marks all three matches even below quadra",()=>{
  const g={...game,numbers:[1,3,6,8,26,43]};
  expect(assess(g,draw).status).toBe("lost");expect(gameMatchIndices(g,draw)).toEqual([0,1,4]);
 });
 it("marks the hits when there is a prize or a manual assessment",()=>{
  const g={...game,numbers:[1,3,9,26,45,54]};
  expect(assess(g,draw).status).toBe("won");expect(gameMatchIndices(g,draw)).toHaveLength(6);
  expect(gameMatchIndices({...game,manual:{status:"lost",prize:0}} as Game,draw)).toEqual([5]);
 });
 it("does not highlight a result from another contest or invalid/missing draw",()=>{
  expect(gameMatchIndices(game,{...draw,contest:3099})).toBeNull();
  expect(gameMatchIndices(game,{...draw,numbers:[26]})).toBeNull();
  expect(gameMatchIndices(game)).toBeNull();
 });
 it("compares Super Sete by column, not by repeated digits elsewhere",()=>{
  const g={...game,mode:"supersete" as const,numbers:[1,2,3,4,5,6,7]};
  const result={...draw,mode:"supersete" as const,numbers:[2,1,3,4,8,9,0]};
  expect(gameMatchIndices(g,result)).toEqual([2,3]);
 });
});
