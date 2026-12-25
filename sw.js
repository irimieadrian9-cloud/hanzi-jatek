const CACHE='hanzi-v2'; // v2: y-fordítás javítás (2026-12-25) – verzióemelés, hogy Adrian telefonjáról a régi, tükrözött verzió kikerüljön a cache-ből
const ASSETS=["index.html", "style.css", "game.js", "hsk.js", "szolista.json", "manifest.webmanifest", "sw.js", "strokes-1.js", "strokes-2.js", "strokes-3.js", "strokes-4.js", "strokes-5.js", "strokes-6.js", "strokes-7.js", "strokes-8.js", "strokes-9.js", "strokes-10.js", "strokes-11.js", "strokes-12.js", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request))));
