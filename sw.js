const CACHE='hanzi-3779ca2b';
const ASSETS=["./", "index.html", "style.css", "game.js", "charinfo.js", "hsk.js", "szolista.json", "manifest.webmanifest", "sw.js", "strokes-1.js", "strokes-2.js", "strokes-3.js", "strokes-4.js", "strokes-5.js", "strokes-6.js", "strokes-7.js", "strokes-8.js", "strokes-9.js", "strokes-10.js", "strokes-11.js", "strokes-12.js", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  var r=e.request; if(r.method!=='GET')return;
  if(r.mode==='navigate'){
    e.respondWith(fetch(r).then(function(res){if(res&&res.ok){var c=res.clone();caches.open(CACHE).then(function(x){x.put('./',c);});}return res;})
      .catch(function(){return caches.match('./').then(function(h){return h||caches.match('index.html');});}));
    return;
  }
  if(r.url.indexOf(location.origin)===0&&/\.(js|css|html)$/.test(new URL(r.url).pathname)){
    e.respondWith(fetch(r).then(function(res){if(res&&res.ok){var c=res.clone();caches.open(CACHE).then(function(x){x.put(r,c);});}return res;})
      .catch(function(){return caches.match(r);}));
    return;
  }
  e.respondWith(caches.match(r).then(function(h){return h||fetch(r);}));
});
