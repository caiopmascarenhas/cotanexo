import {describe,expect,it} from "vitest";
import {parseReceipt} from "./receipt";
import {cardModality,findNumberRings,isCompleteVisibleSimpleRow} from "./mobilePurchaseRaster";
const tag="Formato: Cartoes da compra Caixa";
const line=(nums="01 13 25 39 45 59",contest=3100)=>"Cartao efetivado: Mega da Virada | Concurso "+contest+" | "+nums;
describe("Caixa in-app purchase cards",()=>{
 it("recognizes a finalized purchase with an explicit purchase date",()=>{
  expect(parseReceipt([tag,"Data da compra: 31/12/2026","Total da compra: R$ 12,00","Compra finalizada",line(),line("02 14 26 40 50 60")].join("\n"),"quina")).toEqual({
   mode:"megasena",contest:"3100",rows:["1 13 25 39 45 59","2 14 26 40 50 60"],purchaseDate:"2026-12-31",unitCost:"6"
  });
 });
 it("does not allocate a whole purchase total to a partially visible set of games",()=>{
  expect(parseReceipt([tag,"Total da compra: R$ 24,00",line(),line("02 14 26 40 50 60"),"Captura incompleta"].join("\n"),"megasena")).toMatchObject({unitCost:"6",purchaseIssue:"partialCapture"});
 });
 it("treats a scroll segment as normal and uses the visible games' prices rather than the whole purchase total",()=>{
  const result=parseReceipt([tag,"Total da compra: R$ 36,00",line(),line("02 14 26 40 50 60"),line("03 12 17 22 39 54"),"Cartao visivel sem rodape"].join("\n"),"megasena");
  expect(result).toMatchObject({unitCost:"6",purchaseSegment:true,croppedCard:true});
  expect(result.rows).toHaveLength(3);
  expect(result.purchaseIssue).toBeUndefined();
  const all=parseReceipt([tag,"Total da compra: R$ 18,00",line(),line("02 14 26 40 50 60"),line("03 12 17 22 39 54"),"Cartao visivel sem rodape"].join("\n"),"megasena");
  expect(all.purchaseSegment).toBeUndefined();
  expect(all.purchaseIssue).toBeUndefined();
 });
 it("only restores a clipped Virada heading for known Virada contests",()=>{
  expect(cardModality("virada\n31/12/2026\nconc. 3100","3100")).toBe("Mega da Virada");
  expect(cardModality("mega aa\nvirada\nconc. 3100","3100")).toBe("Mega da Virada");
  expect(cardModality("virada\nconc. 3200","3200")).toBeUndefined();
  expect(cardModality("quina\nconc. 3100","3100")).toBeUndefined();
 });
 it("never guesses a missing or inconsistent price, or a price for a different contest or expanded ticket",()=>{
  for(const raw of [[tag,line()],[tag,"Total da compra: R$ 3,00",line()],[tag,"Total da compra: R$ 12,00",line(undefined,3200)],[tag,"Total da compra: R$ 42,00",line("01 13 25 39 45 56 59")]])expect(parseReceipt(raw.join("\n"),"megasena").unitCost).toBeUndefined();
 });
 it("rejects incomplete, repeated and invalid number sequences, and does not read metadata as bets",()=>{
  for(const raw of ["01 02 03 04 05","01 02 03 04 05 05","01 02 03 04 05 61"])expect(parseReceipt([tag,"Total da compra: R$ 6,00",line(raw)].join("\n"),"megasena")).toMatchObject({rows:[],purchaseIssue:"noConfirmed"});
  expect(parseReceipt([tag,"31/12/2026","99 98 97 96 95 94","Captura incompleta"].join("\n"),"megasena").rows).toEqual([]);
 });
 it("flags different contests instead of merging them",()=>{
  expect(parseReceipt([tag,line(),line("02 14 26 40 50 60",3200)].join("\n"),"megasena").ambiguous).toBe(true);
 });
});
it("finds real circular outlines at different scales, ignoring inner marks and cropped circles",()=>{
 for(const scale of [1,2]){
  const width=600*scale,height=190*scale,rgba=new Uint8ClampedArray(width*height*4);
  const circles=[230,300,370,440,510].map(x=>[x*scale,70*scale]);
  circles.push([550*scale,185*scale]);
  const radius=28*scale;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const p=(y*width+x)*4;
   const pale=circles.some(([cx,cy])=>{
    const d=Math.hypot(x-cx,y-cy);
    return Math.abs(d-radius)<=1.8*scale||Math.abs(x-cx)<5*scale&&Math.abs(y-cy)<10*scale;
   });
   rgba[p]=pale?255:0;rgba[p+1]=pale?255:166;rgba[p+2]=pale?255:81;rgba[p+3]=255;
  }
  const rings=findNumberRings(rgba,width,height);
  expect(rings).toHaveLength(5);
  expect(rings[0].width/scale).toBeGreaterThan(55);
 }
});

it("accepts the last fully visible six-circle row but rejects a clipped number or subsequent visible fragments",()=>{
 const width=1170,height=290;
 const rgba=new Uint8ClampedArray(width*height*4);
 const rings=Array.from({length:6},(_,i)=>({x:342+i*129,y:130,width:120,height:120}));
 expect(isCompleteVisibleSimpleRow(rings,rgba,width,height)).toBe(true);
 expect(isCompleteVisibleSimpleRow(rings.slice(0,5),rgba,width,height)).toBe(false);
 expect(isCompleteVisibleSimpleRow(rings,rgba,width,255)).toBe(false);
 expect(isCompleteVisibleSimpleRow([...rings.slice(0,5),{...rings[5],x:987,width:45}],rgba,width,height)).toBe(false);
 expect(isCompleteVisibleSimpleRow([...rings,{x:342,y:265,width:120,height:120}],rgba,width,height)).toBe(false);
 // White outline of a partially visible additional circle.
 for(let x=390;x<425;x++){
  const p=(280*width+x)*4;rgba[p]=rgba[p+1]=rgba[p+2]=255;
 }
 expect(isCompleteVisibleSimpleRow(rings,rgba,width,height)).toBe(false);
});
