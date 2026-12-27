// Decode locally. An opaque QR payload is not proof of authenticity or a verified ticket.
export async function decodeQR(source: HTMLCanvasElement | ImageBitmap | HTMLVideoElement):Promise<string|undefined>{
  const canvas=document.createElement("canvas");
  const width="videoWidth" in source?source.videoWidth:source.width;
  const height="videoHeight" in source?source.videoHeight:source.height;
  if(!width||!height)return;
  const factor=Math.min(1,1800/Math.max(width,height));
  canvas.width=Math.max(1,Math.round(width*factor));canvas.height=Math.max(1,Math.round(height*factor));
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  if(!ctx)return;
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
  const {default:jsQR}=await import("jsqr");
  return jsQR(data,canvas.width,canvas.height,{inversionAttempts:"attemptBoth"})?.data;
}
export async function readQRFile(file:File){
  if(file.size>15*1024*1024)throw Error("File too large");
  const bitmap=await createImageBitmap(file);
  try{return await decodeQR(bitmap);}finally{bitmap.close();}
}
