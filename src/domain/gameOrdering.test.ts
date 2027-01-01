import {describe,it,expect} from "vitest";
import {orderGamesByHits} from "./gameOrdering";
import {assess,type Draw,type Game} from "./lotteries";
const draw:Draw={mode:"megasena",contest:3100,date:"01/01/2027",numbers:[1,3,9,26,45,54],second:[],prizes:[],nextDate:"",nextPrize:0,accumulated:false,extra:"",source:"caixa",updatedAt:"2027-01-01T12:00:00Z"};
const base:Game={id:"g",mode:"megasena",contest:3100,numbers:[4,6,8,16,24,26],date:"2026-12-31",cost:6,note:"",extra:"",source:"manual",createdAt:"2026-12-31"};
const game=(id:string,numbers:number[],createdAt=base.createdAt,contest=3100):Game=>({...base,id,numbers,createdAt,contest});
const draws={"megasena:3100":draw};
describe("order games by number of drawn matches",()=>{
 it("ranks actual matches from highest to lowest, including nonwinning games",()=>{
  const games=[game("zero",[4,6,8,16,24,60]),game("one",[4,6,8,16,24,26]),game("five",[1,3,9,26,45,60]),game("three",[1,3,9,16,24,60]),game("six",draw.numbers),game("two",[1,3,8,16,24,60]),game("four",[1,3,9,26,24,60])];
  expect(assess(games[3],draw).status).toBe("lost");
  expect(orderGamesByHits(games,draws,g=>g).map(g=>g.id)).toEqual(["six","five","four","three","two","one","zero"]);
  expect(games[0].id).toBe("zero");
 });
 it("puts confirmed zero above pending results, and uses recency to break ties",()=>{
  const games=[game("pending",draw.numbers,"2027-01-01",3101),game("older",[4,6,8,16,24,26],"2026-12-29"),game("zero",[4,6,8,16,24,60]),game("newer",[4,6,8,16,24,26],"2026-12-31")];
  expect(orderGamesByHits(games,draws,g=>g).map(g=>g.id)).toEqual(["newer","older","zero","pending"]);
 });
 it("sorts wrapped records before pagination and reranks when the relevant result arrives",()=>{
  const rows=Array.from({length:12},(_,i)=>({g:game(String(i),[4,6,8,16,24,60],String(i).padStart(2,"0")),shared:i%2===0}));
  rows[0].g={...rows[0].g,numbers:draw.numbers};
  expect(orderGamesByHits(rows,{},r=>r.g)[0].g.id).toBe("11");
  expect(orderGamesByHits(rows,draws,r=>r.g).slice(0,6)[0].g.id).toBe("0");
 });
});
