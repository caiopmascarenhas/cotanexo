import {describe,it,expect} from "vitest";
import {planPoolGameRemoval} from "./poolGameRemoval";
import type {Game} from "../domain/lotteries";
const game=(id:string,poolId?:string):Game=>({id,poolId,mode:"quina",contest:1,numbers:[1,2,3,4,5],date:"2026-12-28",createdAt:"2026-12-28",source:"manual",cost:3,note:"",extra:""});
const a=game("a","pool"),b=game("b","pool"),c=game("c","other"),d=game("d");
const all=[a,b,c,d];
describe("protected pool game deletion",()=>{
 it("allows one, multiple or all games in the specified pool only",()=>{
  expect(planPoolGameRemoval("pool",{games:[a],all:false},all)).toEqual(["a"]);
  expect(planPoolGameRemoval("pool",{games:[a,b],all:true},all)).toEqual(["a","b"]);
  expect(planPoolGameRemoval("pool",{games:[a,c],all:false},all)).toBeNull();
  expect(planPoolGameRemoval("pool",{games:[a,a],all:false},all)).toBeNull();
  expect(planPoolGameRemoval("pool",{games:[],all:false},all)).toBeNull();
 });
 it("requires a new review for changes or removals since confirmation",()=>{
  expect(planPoolGameRemoval("pool",{games:[a],all:false},[{...a,poolId:"other"},b,c,d])).toBeNull();
  expect(planPoolGameRemoval("pool",{games:[a],all:false},[{...a,cost:8},b,c,d])).toBeNull();
  expect(planPoolGameRemoval("pool",{games:[a],all:false},[b,c,d])).toBeNull();
  expect(planPoolGameRemoval("pool",{games:[a,b],all:true},[...all,game("new","pool")])).toBeNull();
  expect(planPoolGameRemoval("pool",{games:[a],all:false},[...all,game("new","pool")])).toEqual(["a"]);
 });
 it("supports safe retries after locally deleting games",()=>{
  expect(planPoolGameRemoval("pool",{games:[a,b],all:true},[c,d],true)).toEqual([]);
  expect(planPoolGameRemoval("pool",{games:[a,b],all:true},[b,c,d],true)).toEqual(["b"]);
  expect(planPoolGameRemoval("pool",{games:[a,b],all:true},[{...b,poolId:"other"},c,d],true)).toBeNull();
 });
});
