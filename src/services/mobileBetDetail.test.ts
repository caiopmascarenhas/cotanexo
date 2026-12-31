import {describe,it,expect} from "vitest";
import {parseReceipt} from "./receipt";
import {findNumberRings,isCompleteDetailNumberBlock} from "./mobilePurchaseRaster";
const tag="Formato: Detalhe de aposta Caixa";
const line=(numbers?:string,contest=3100)=>"Detalhe da aposta: Mega da Virada | Concurso "+contest+" | Data aposta 31/12/2026"+(numbers?" | "+numbers:"");
describe("individual bet details from the Caixa app",()=>{
 it("identifies the bet, contest, purchase date and suggested simple-bet price without asserting payment",()=>{
  expect(parseReceipt([tag,line("01 10 20 30 40 60")].join("\n"),"quina")).toEqual({
   mode:"megasena",contest:"3100",rows:["1 10 20 30 40 60"],expectedRows:1,
   purchaseDate:"2026-12-31",unitCost:"6",detailScreen:true
  });
 });
 it("supports native text or OCR fallback with the 'Meus números' label and the bet date",()=>{
  expect(parseReceipt("Mega da Virada\nConcurso\n3100\nData aposta: 31/12/2026\nMeus números: 01 10 20 30 40 60\nGerar comprovante","megasena")).toMatchObject({
   mode:"megasena",contest:"3100",purchaseDate:"2026-12-31",rows:["1 10 20 30 40 60"]
  });
 });
 it("does not infer missing numbers or accept invalid numbers",()=>{
  for(const nums of [undefined,"01 02 03 04 05","01 02 03 04 05 05","01 02 03 04 05 61","01 02 03 04 06 05"]){
   const result=parseReceipt([tag,line(nums)].join("\n"),"megasena");
   expect(result).toMatchObject({rows:[],expectedRows:1,detailScreen:true});
   expect(result.unitCost).toBeUndefined();
  }
 });
 it("does not guess amounts for another edition or expanded tickets",()=>{
  expect(parseReceipt([tag,line("01 10 20 30 40 60",2955)].join("\n"),"megasena").unitCost).toBeUndefined();
  expect(parseReceipt([tag,line("01 10 20 30 40 50 60")].join("\n"),"megasena").unitCost).toBeUndefined();
 });
 it("preserves each complete individual bet and refuses different contests",()=>{
  const result=parseReceipt([tag,line("01 10 20 30 40 60"),tag,line("02 12 22 32 42 52")].join("\n"),"quina");
  expect(result).toMatchObject({rows:["1 10 20 30 40 60","2 12 22 32 42 52"],expectedRows:2,unitCost:"6"});
  expect(parseReceipt([tag,line("01 10 20 30 40 60"),tag,line("02 12 22 32 42 52",2955)].join("\n"),"quina").ambiguous).toBe(true);
 });
});
it("recognizes thin and antialiased circles across JPEG-sized and original-sized images, including left-aligned numbers",()=>{
 for(const scale of [1,2]){
  const width=740*scale,height=150*scale,pixels=new Uint8ClampedArray(width*height*4);
  const radius=31*scale;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const p=(y*width+x)*4;
   // Low contrast, antialiased outlines emulate a compressed screenshot.
   const ring=Array.from({length:6},(_,i)=>[74+i*77,62]).some(([cx,cy])=>Math.abs(Math.hypot(x-cx*scale,y-cy*scale)-radius)<=.9*scale);
   pixels[p]=ring?170:0;pixels[p+1]=ring?220:151;pixels[p+2]=ring?180:64;pixels[p+3]=255;
  }
  const rings=findNumberRings(pixels,width,height,true);
  expect(rings).toHaveLength(6);
  expect(rings[0].x/scale).toBeLessThan(45);
  expect(isCompleteDetailNumberBlock(rings,pixels,width,height)).toBe(true);
  expect(isCompleteDetailNumberBlock(rings.slice(0,5),pixels,width,height)).toBe(false);
  // A seventh unreadable circle with bright inner numbers must not become a six-number bet.
  for(let y=52*scale;y<70*scale;y++)for(let x=525*scale;x<534*scale;x++){
   const p=(y*width+x)*4;pixels[p]=pixels[p+1]=pixels[p+2]=255;
  }
  expect(isCompleteDetailNumberBlock(rings,pixels,width,height)).toBe(false);
 }
});
