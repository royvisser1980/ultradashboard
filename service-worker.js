const CACHE_NAME='ultradashboard-pwa-v26';
const APP_SHELL=[
  './index.html',
  './settings.html',
  './styles.css?v=21',
  './dashboard-common.js?v=4',
  './accommodation-data.js?v=2',
  './geocoding.js?v=2',
  './dashboard.js?v=10',
  './checkpoint-data.js?v=3',
  './settings-page.js?v=5',
  './settings.js?v=6',
  './schedule.js?v=2',
  './route-storage.js?v=2',
  './route-import.js?v=4',
  './route-geometry.js?v=1',
  './accommodation-map.js?v=5',
  './spreadsheet-utils.js?v=1',
  './accommodation-workbook.js?v=1',
  './accommodations.js?v=12',
  './checkpoints.js?v=6',
  './backup.js?v=2',
  './pwa.js?v=1',
  './data.json',
  './borderline700-logo.png?v=2',
  './icon-192.png?v=2',
  './icon-512.png?v=2',
  './manifest.webmanifest?v=3'
];

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const cacheNames=await caches.keys();
    await Promise.all(cacheNames
      .filter(name=>name.startsWith('ultradashboard-pwa-')&&name!==CACHE_NAME)
      .map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});

async function fetchWithOfflineFallback(request) {
  const cache=await caches.open(CACHE_NAME);
  try {
    const response=await fetch(request);
    if(response.ok&&response.type==='basic') {
      await cache.put(request,response.clone());
    }
    return response;
  } catch(error) {
    const cached=await cache.match(request,{ignoreSearch:true});
    if(cached)return cached;
    if(request.mode==='navigate') {
      const startPage=new URL('./index.html',self.registration.scope);
      const fallback=await cache.match(startPage);
      if(fallback)return fallback;
    }
    throw error;
  }
}

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==self.location.origin)return;
  if(!event.clientId&&request.mode!=='navigate')return;
  event.respondWith(fetchWithOfflineFallback(request));
});
