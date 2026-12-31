import type {PSM} from "tesseract.js";
import type {Raster,Recognize} from "./receiptRaster";
import {sliceRaster} from "./receiptRaster";
import {isViradaContest} from "../domain/megaVirada";

type Band={top:number;bottom:number;green:number};
type Ring={x:number;y:number;width:number;height:number};
const green=(r:number,g:number,b:number)=>g>=85&&g-r>=55&&g-b>=35;
const white=(r:number,g:number,b:number)=>Math.min(r,g,b)>=212;
const fold=(s:string)=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();

// The in-app Mega purchase view uses solid green cards, followed by darker
// status strips. Measure their boundaries rather than assuming phone pixels.
export function greenBands(raster:Raster):Band[]{
 const bands:Band[]=[];
 let current:Band|undefined;
 const finish=()=>{if(current&&current.bottom-current.top>=3)bands.push(current);current=undefined;};
 for(let start=0;start<raster.height;start+=600){
  const tile=sliceRaster(raster,start,start+600);
  const {data}=tile.getContext("2d")!.getImageData(0,0,tile.width,tile.height);
  for(let y=0;y<tile.height;y++){
   const values:number[]=[];
   for(let i=1;i<=32;i++){
    const x=Math.floor(i*tile.width/33),p=(y*tile.width+x)*4;
    if(green(data[p],data[p+1],data[p+2]))values.push(data[p+1]);
   }
   if(values.length<16){finish();continue;}
   values.sort((a,b)=>a-b);
   const g=values[Math.floor(values.length/2)];
   if(!current||Math.abs(current.green-g)>8){finish();current={top:start+y,bottom:start+y+1,green:g};}
   else current.bottom=start+y+1;
  }
  tile.width=tile.height=1;
 }
 finish();
 // At the center of a row of circles, white glyphs may temporarily dominate
 // the samples. Bridge small same-color gaps, never a darker status footer.
 const joined:Band[]=[];
 for(const band of bands){
  const last=joined.at(-1);
  if(last&&band.top-last.bottom<=Math.max(4,raster.width*.025)&&Math.abs(last.green-band.green)<=8)last.bottom=band.bottom;
  else joined.push({...band});
 }
 return joined;
}

// Find white connected components whose perimeter looks like a circle.
// The center text is a separate component and the white status text is
// too small/non-circular. Cut-off circles at page edges are never read.
export function findNumberRings(data:Uint8ClampedArray,width:number,height:number,thinOutlines=false):Ring[]{
 // Individual bet details use thin, antialiased rings. JPEG compression
 // breaks the near-white 4-connected outlines used by the purchase cards.
 const outline=(p:number)=>thinOutlines?Math.min(data[p],data[p+1],data[p+2])>=135:white(data[p],data[p+1],data[p+2]);
 const visited=new Uint8Array(width*height);
 const queue=new Int32Array(width*height);
 const result:Ring[]=[];
 const minSize=Math.max(16,width*.035),maxSize=width*.20;
 const left=Math.max(1,Math.floor(width*(thinOutlines ? .015 : .22)));
 for(let y=1;y<height-1;y++)for(let x=left;x<width-1;x++){
  const index=y*width+x,p=index*4;
  if(visited[index]||!outline(p))continue;
  let head=0,tail=0,minX=x,maxX=x,minY=y,maxY=y;
  visited[index]=1;queue[tail++]=index;
  while(head<tail){
   const v=queue[head++],vx=v%width,vy=Math.floor(v/width);
   minX=Math.min(minX,vx);maxX=Math.max(maxX,vx);minY=Math.min(minY,vy);maxY=Math.max(maxY,vy);
   const neighbors=[vx>left?v-1:-1,vx<width-1?v+1:-1,vy>0?v-width:-1,vy<height-1?v+width:-1];
   if(thinOutlines)neighbors.push(
    vx>left&&vy>0?v-width-1:-1,vx<width-1&&vy>0?v-width+1:-1,
    vx>left&&vy<height-1?v+width-1:-1,vx<width-1&&vy<height-1?v+width+1:-1);
   for(const k of neighbors){
    if(k<0||visited[k])continue;
    if(outline(k*4)){visited[k]=1;queue[tail++]=k;}
   }
  }
  const w=maxX-minX+1,h=maxY-minY+1,fill=tail/(w*h);
  if(w<minSize||w>maxSize||h<minSize||h>maxSize||w/h<.85||w/h>1.18||fill<(thinOutlines ? .035 : .055)||fill>.36||minY===0||maxY===height-1||maxX===width-1)continue;
  // Confirm the ring at multiple angles, not merely a square glyph.
  let hits=0;
  for(let k=0;k<16;k++){
   const angle=k*Math.PI/8;
   let hit=false;
   for(const radius of (thinOutlines?[.43,.45,.465,.48,.495,.51,.525]:[.43,.46,.48,.50])){
    const cx=Math.round(minX+(w-1)*(.5+radius*Math.cos(angle)));
    const cy=Math.round(minY+(h-1)*(.5+radius*Math.sin(angle)));
    const o=(cy*width+cx)*4;
    if(cx>=0&&cy>=0&&cx<width&&cy<height&&outline(o))hit=true;
   }
   if(hit)hits++;
  }
  if(hits>=13)result.push({x:minX,y:minY,width:w,height:h});
 }
 return result.sort((a,b)=>a.y-b.y||a.x-b.x);
}

function groupRings(rings:Ring[]):Ring[][]{
 const groups:Ring[][]=[];
 for(const ring of rings){
  const existing=groups.find(group=>Math.abs(group[0].y-ring.y)<Math.min(group[0].height,ring.height)*.4);
  if(existing)existing.push(ring);else groups.push([ring]);
 }
 return groups.map(group=>group.sort((a,b)=>a.x-b.x));
}

// A scroll may hide the title's first line. Accept the remaining "virada"
// only when accompanied by a known Mega da Virada contest in the same card.
export function cardModality(metadata:string,contest:string|undefined){
 if(/mega\s*da\s*virada/.test(metadata)||(/\bvirada\b/.test(metadata)&&contest&&isViradaContest(Number(contest))))return "Mega da Virada";
 if(/mega[\s-]*sena/.test(metadata))return "Mega-Sena";
 return undefined;
}

// A finalized purchase can be scrolled with the last status strip outside
// the viewport. Recognize a complete six-circle row as a review candidate,
// never a fragment of a circle/extra visible row. Its exact full ticket size
// cannot be established from the missing footer; the editor asks for review.
export function isCompleteVisibleSimpleRow(rings:Ring[],data:Uint8ClampedArray,width:number,height:number){
 const groups=groupRings(rings);
 if(groups.length!==1||groups[0].length!==6)return false;
 const row=groups[0],first=row[0],last=row[5],size=first.width;
 if(first.x<width*.25||first.x>width*.34||last.x+last.width<width*.88||
    row.some((r,i)=>Math.abs(r.width-size)>size*.12||Math.abs(r.height-first.height)>first.height*.12||
     Math.abs(r.y-first.y)>first.height*.15||(i>0&&Math.abs(r.x-row[i-1].x-size)>size*.24)))return false;
 const bottom=Math.max(...row.map(r=>r.y+r.height));
 if(height-bottom<first.height*.18)return false;
 // Reject visible fragments of another circle below the six full circles.
 for(let y=bottom;y<height;y++){
  let count=0;
  for(let x=first.x;x<Math.min(width,last.x+last.width);x++){
   const p=(y*width+x)*4;
   if(white(data[p],data[p+1],data[p+2]))count++;
  }
  if(count>=size*.20)return false;
 }
 return true;
}

// Invert only the inner portion of each ring so Tesseract never sees its outline.
function maskRegion(canvas:HTMLCanvasElement,x:number,y:number,w:number,h:number):HTMLCanvasElement{
 const source=canvas.getContext("2d")!.getImageData(x,y,w,h);
 for(let p=0;p<source.data.length;p+=4){
  const v=white(source.data[p],source.data[p+1],source.data[p+2])?0:255;
  source.data[p]=source.data[p+1]=source.data[p+2]=v;source.data[p+3]=255;
 }
 const out=document.createElement("canvas");out.width=w;out.height=h;
 out.getContext("2d")!.putImageData(source,0,0);return out;
}
function innerNumber(canvas:HTMLCanvasElement,ring:Ring){
 const x=Math.round(ring.x+ring.width*.20),y=Math.round(ring.y+ring.height*.22);
 return maskRegion(canvas,x,y,Math.round(ring.width*.60),Math.round(ring.height*.56));
}
function sheetForNumbers(parts:HTMLCanvasElement[]){
 const sheet=document.createElement("canvas");
 sheet.width=parts.length*106+24;sheet.height=100;
 const ctx=sheet.getContext("2d")!;
 ctx.fillStyle="#fff";ctx.fillRect(0,0,sheet.width,sheet.height);
 parts.forEach((part,index)=>ctx.drawImage(part,12+106*index,10,90,80));
 return sheet;
}
function exactNumbers(raw:string,count:number):string[]|undefined{
 if(!/^\s*\d{2}(?:\s+\d{2})*\s*$/.test(raw))return;
 const nums=raw.trim().split(/\s+/);
 return nums.length===count?nums:undefined;
}
async function readNumbers(canvas:HTMLCanvasElement,rings:Ring[],ocr:Recognize){
 const numbers:string[]=[];
 for(const group of groupRings(rings)){
  const parts=group.map(r=>innerNumber(canvas,r));
  const sheet=sheetForNumbers(parts);
  let found=exactNumbers(await ocr(sheet,"7" as PSM,true),group.length);
  sheet.width=sheet.height=1;
  if(!found){
   const results:string[]=[];
   for(const part of parts){
    const single=sheetForNumbers([part]);
    const raw=await ocr(single,"7" as PSM,true);
    single.width=single.height=1;
    const value=exactNumbers(raw,1)?.[0];
    if(!value){results.length=0;break;}
    results.push(value);
   }
   if(results.length===group.length)found=results;
  }
  parts.forEach(p=>{p.width=p.height=1;});
  if(!found)return;
  numbers.push(...found);
 }
 return numbers;
}

// Do not silently drop a damaged ring at the end (e.g. 6 of 7
// numbers), or merge a second section such as drawn numbers.
export function isCompleteDetailNumberBlock(rings:Ring[],data:Uint8ClampedArray,width:number,height:number){
 const groups=groupRings(rings);
 if(rings.length<6||rings.length>20||!groups.length)return false;
 const first=groups[0][0],size=first.width,last=groups.at(-1)!;
 if(first.x>=width*.15||first.width<width*.05||
   !groups.every((g,i)=>Math.abs(g[0].x-first.x)<=size*.25&&
    (i===0||g[0].y-groups[i-1][0].y<=size*1.65)&&
    g.every((r,j)=>Math.abs(r.width-size)<=size*.15&&Math.abs(r.height-first.height)<=size*.15&&
     (j===0||(r.x-g[j-1].x>=size*.95&&r.x-g[j-1].x<=size*1.45))))||
   height-Math.max(...last.map(r=>r.y+r.height))<size*.18)return false;
 // A missed ring or alternate block leaves bright ink outside the detected
 // number outlines. Ignore a tiny amount of compression noise and borders.
 const margin=Math.max(2,Math.round(size*.045));
 let stray=0;
 for(let y=first.y;y<height;y++)for(let x=0;x<width;x++){
  const p=(y*width+x)*4;
  if(Math.min(data[p],data[p+1],data[p+2])<185)continue;
  if(rings.some(r=>x>=r.x-margin&&x<r.x+r.width+margin&&y>=r.y-margin&&y<r.y+r.height+margin))continue;
  if(++stray>size*.65)return false;
 }
 return true;
}

// The individual "Meus números" view starts with a green panel near
// the top, unlike the purchase overview with its white transaction header.
export async function recognizeMobileBetDetail(raster:Raster,ocr:Recognize,bands=greenBands(raster)):Promise<string|undefined>{
 if(raster.width<250||raster.height/raster.width<1.15||raster.width>3000)return;
 const panel=bands.find(b=>b.top<raster.width*.45&&b.bottom-b.top>=raster.width*.45&&
  b.bottom-b.top<=raster.width*2.2&&(b.bottom-b.top)*raster.width<=4_000_000);
 if(!panel)return;
 const canvas=sliceRaster(raster,panel.top,panel.bottom);
 try{
  const {data}=canvas.getContext("2d")!.getImageData(0,0,canvas.width,canvas.height);
  const rings=findNumberRings(data,canvas.width,canvas.height,true);
  const groups=groupRings(rings);
  // Exclude small decorative icons and glyphs: the bet number outlines
  // must have the same diameter and form a contiguous, left-aligned grid.
  const row=groups.find(g=>g.length>=3&&g[0].x<canvas.width*.15&&g[0].width>=canvas.width*.05);
  if(!row)return;
  const size=row[0].width;
  const similar=rings.filter(r=>Math.abs(r.width-size)<=size*.15&&Math.abs(r.height-row[0].height)<=size*.15&&r.y>=row[0].y-size*.25);
  const numberGroups=groupRings(similar);
  const first=numberGroups[0][0];
  const before=maskRegion(canvas,0,0,canvas.width,first.y);
  const metadata=fold(await ocr(before,"6" as PSM));
  before.width=before.height=1;
  // Require both exact labels; never interpret draw-result circles or a
  // green picture as a bet. "Concurso" can appear on its own preceding line.
  const contest=metadata.match(/\bconcurso\s*:?\s*(\d{1,6})\b/)?.[1];
  const date=metadata.match(/\bdata\s+(?:da\s+)?aposta\s*:?\s*(\d{2}\/\d{2}\/\d{4})\b/)?.[1];
  if(!contest||!date||!(/\bmeus\s+numeros\s*[:.]?\s*$/.test(metadata)))return;
  let titleText=metadata;
  if(panel.top>0){
   const top=sliceRaster(raster,0,panel.top);
   titleText=fold(await ocr(top,"6" as PSM))+"\n"+metadata;
   top.width=top.height=1;
  }
  const modality=cardModality(titleText,contest);
  if(!modality)return;
  const button=sliceRaster(raster,panel.bottom,Math.min(raster.height,panel.bottom+Math.round(raster.width*.22)));
  const buttonText=fold(await ocr(button,"6" as PSM));
  button.width=button.height=1;
  if(!/\bgerar\s+comprovante\b/.test(buttonText))return;
  const line="Detalhe da aposta: "+modality+" | Concurso "+contest+" | Data aposta "+date;
  const output=["Formato: Detalhe de aposta Caixa",line];
  const complete=isCompleteDetailNumberBlock(similar,data,canvas.width,canvas.height);
  if(complete){
   const numbers=await readNumbers(canvas,similar,ocr);
   if(numbers&&numbers.map(Number).every((n,i,ns)=>n>=1&&n<=60&&(i===0||n>ns[i-1]))){
    output[1]+=" | "+numbers.join(" ");
   }
  }
  return output.join("\n");
 }finally{canvas.width=canvas.height=1;}
}

/**
 * Recognition for the Caixa mobile "Apostas da compra" screen. Only
 * complete visible number groups go into the structured result; a cropped
 * final card is explicitly marked for review.
 * A whole purchase total can span several screens, so retain it as metadata.
 */
export async function recognizeMobilePurchase(raster:Raster,ocr:Recognize):Promise<string|undefined>{
 if(raster.width<250||raster.height/raster.width<1.15||raster.width>3000)return;
 const bands=greenBands(raster);
 if(!bands.length)return;
 const detail=await recognizeMobileBetDetail(raster,ocr,bands);
 if(detail!==undefined)return detail;
 // Require the actual screen header; never classify an unrelated green photo.
 const first=bands.find(b=>b.bottom-b.top>=raster.width*.02);
 if(!first||first.top<raster.width*.12||first.top>Math.min(raster.height*.8,raster.width*1.7))return;
 const header=sliceRaster(raster,0,first.top);
 const rawHeader=await ocr(header,"6" as PSM);
 header.width=header.height=1;
 const title=fold(rawHeader).replace(/\s/g,"");
 if(!title.includes("apostasdacompra"))return;
 const overallConfirmed=/finalizada/.test(fold(rawHeader))&&/todas\s+as\s+apostas(?:[ \t]+r\s*\$[ \t]*[\d.,]+)?\s+efetivadas/i.test(fold(rawHeader));
 const lines=["Formato: Cartoes da compra Caixa"];
 // Only retain useful metadata, never copy the Pix transaction identifier.
 const purchaseDate=rawHeader.match(/\bData\s*:\s*(\d{2}\/\d{2}\/\d{4})/i);
 if(purchaseDate)lines.push("Data da compra: "+purchaseDate[1]);
 const total=rawHeader.match(/R\s*\$\s*([\d.]+),\s*(\d{2})/i);
 if(total)lines.push("Total da compra: R$ "+total[1]+","+total[2]);
 if(overallConfirmed)lines.push("Compra finalizada");
 let incomplete=false,megaCardSeen=false,croppedCard=false;
 const brightest=Math.max(...bands.map(b=>b.green));
 for(let i=0;i<bands.length;i++){
  const band=bands[i];
  if(band.green<brightest-7||band.bottom-band.top<raster.width*.085)continue;
  // Large card regions are bounded to avoid allocating huge photo-sized buffers.
  if(band.bottom-band.top>raster.width*2.5||(band.bottom-band.top)*raster.width>4_000_000){incomplete=true;continue;}
  const canvas=sliceRaster(raster,band.top,band.bottom);
  try{
   const {data}=canvas.getContext("2d")!.getImageData(0,0,canvas.width,canvas.height);
   const rings=findNumberRings(data,canvas.width,canvas.height);
   const left=Math.min(Math.floor(canvas.width*.27),...rings.map(r=>r.x-4));
   const metaHeight=Math.min(canvas.height,Math.round(canvas.width*.28));
   const meta=maskRegion(canvas,0,0,left,metaHeight);
   const metadata=fold(await ocr(meta,"6" as PSM));
   meta.width=meta.height=1;
   const contest=metadata.match(/\bconc(?:urso)?[.:\s]+(\d{1,6})\b/)?.[1];
   const modality=cardModality(metadata,contest);
   if(modality)megaCardSeen=true;
   if(!modality||!contest||rings.length<6||rings.length>20){incomplete=true;continue;}
   let confirmed=false,hasFullFooter=false,contradictory=false;
   // A processing purchase still requires the card's own effective status.
   // A finalized purchase may have its last footer outside the screenshot.
   for(let next=i+1;next<bands.length;next++){
    const footer=bands[next],height=footer.bottom-footer.top;
    if(footer.green>=brightest-7){if(height>=canvas.width*.085)break;continue;}
    if(height<canvas.width*.035)continue;
    if(height>=canvas.width*.12)hasFullFooter=true;
    const statusCanvas=sliceRaster(raster,footer.top,footer.bottom);
    const normalized=maskRegion(statusCanvas,0,0,Math.round(statusCanvas.width*.55),statusCanvas.height);
    const status=fold(await ocr(normalized,"6" as PSM)).trim();
    statusCanvas.width=statusCanvas.height=normalized.width=normalized.height=1;
    if(/^efetivada\b/.test(status)){confirmed=true;break;}
    if(/nao\s+efetivada|cancelada|rejeitada|processamento|aguardando/.test(status)){contradictory=true;break;}
   }
   if(!confirmed&&overallConfirmed&&hasFullFooter&&!contradictory)confirmed=true;
   const lastCard=!bands.slice(i+1).some(b=>b.green>=brightest-7&&b.bottom-b.top>=canvas.width*.085);
   const recoveredCrop=!confirmed&&overallConfirmed&&!contradictory&&lastCard&&
    isCompleteVisibleSimpleRow(rings,data,canvas.width,canvas.height);
   if(!confirmed&&!recoveredCrop){incomplete=true;continue;}
   const numbers=await readNumbers(canvas,rings,ocr);
   if(!numbers){incomplete=true;continue;}
   const values=numbers.map(Number);
   if(values.some(n=>n<1||n>60)||new Set(values).size!==values.length||
      values.some((n,j)=>j>0&&n<=values[j-1])){incomplete=true;continue;}
   if(recoveredCrop)croppedCard=true;
   lines.push("Cartao efetivado: "+modality+" | Concurso "+contest+" | "+numbers.join(" "));
  }finally{canvas.width=canvas.height=1;}
 }
 if(!megaCardSeen)return;
 if(croppedCard)lines.push("Cartao visivel sem rodape");
 if(incomplete)lines.push("Captura incompleta");
 return lines.join("\n");
}
