/* Garde l'application disponible sans internet : réseau d'abord, copie sinon. */
const CACHE = 'opd-v3';
const FICHIERS = ['./','index.html','manifest.webmanifest','assets/css/style.css','assets/img/logo.png','assets/img/favicon.png',
  ...['calcul','drive','vues','assistant','verification','app'].map(n=>'assets/js/'+n+'.js')];
self.addEventListener('install',e=>{ self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FICHIERS))); });
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(n=>n!==CACHE).map(n=>caches.delete(n)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{
  const u = new URL(e.request.url);
  const utile = u.origin === location.origin || /fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com/.test(u.host);
  if(e.request.method !== 'GET' || !utile) return;   // les données du Drive ne sont jamais mises en cache ici
  e.respondWith(fetch(e.request).then(r=>{ const copie = r.clone(); caches.open(CACHE).then(c=>c.put(e.request,copie)); return r; })
    .catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
