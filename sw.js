const CACHE="personalai-web-v2";
const ASSETS=["./","./index.html","./styles.css?v=2","./vault.js?v=2","./app.js?v=2","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/apple-touch-icon.png","./icons/icon-maskable.png"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil((async()=>{for(const key of await caches.keys()) if(key.startsWith("personalai-web-")&&key!==CACHE) await caches.delete(key);await self.clients.claim();})()));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
  const url=new URL(event.request.url);
  const staticURLs=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).href));
  if(!staticURLs.has(url.href)&&event.request.mode!=="navigate")return;
  // Never cache authenticated gateway endpoints or live API results.
  if(url.pathname.includes("/v1/")||url.pathname.endsWith("/health"))return;
  if(event.request.mode==="navigate"){
    event.respondWith(fetch(event.request).then(response=>response.ok?response:caches.match("./index.html")).catch(()=>caches.match("./index.html")));
  }else{
    event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
  }
});
