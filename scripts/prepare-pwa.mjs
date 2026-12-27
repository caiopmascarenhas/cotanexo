import {readFile,writeFile,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";
const assets=(await readdir("dist/assets")).map(name=>"assets/"+name);
const paths=["index.html","icon.svg","manifest.webmanifest","icon-192.png","icon-512.png",...assets];
const version=createHash("sha256").update(await readFile("dist/index.html")).digest("hex").slice(0,16);
const source=`
const CACHE="loteria-shell-${version}";
const FILES=${JSON.stringify(paths)};
const scope=self.registration.scope;
const shell=new URL("index.html",scope).href;
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(path=>new URL(path,scope).href))));});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("loteria-shell-")&&k!==CACHE).map(k=>caches.delete(k)))));});
self.addEventListener("fetch",event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=="GET"||url.origin!==location.origin||!url.href.startsWith(scope))return;
 if(req.mode==="navigate"){
   event.respondWith(fetch(req).catch(()=>caches.match(shell)));return;
 }
 if(url.pathname.endsWith("/sw.js"))return;
 event.respondWith(caches.match(req).then(cached=>cached||fetch(req).then(response=>{if(response.ok){const copy=response.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{}));}return response;})));
});
self.addEventListener("notificationclick",event=>{event.notification.close();event.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(list=>list[0]?list[0].focus():clients.openWindow(scope)));});
`;
await writeFile("dist/sw.js",source);
