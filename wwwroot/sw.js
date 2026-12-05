importScripts('/notification-sw.js?v=54');
const version = 'ritmo-shell-v37';
const files = [
  '/macro-plan.js?v=54', '/macro-plan.css?v=1',
  '/water-motion.js?v=54', '/water-motion.css?v=1',
  '/pull-refresh.js?v=54', '/pull-refresh.css?v=1',
  '/journal-live.js?v=54',
  '/design-tokens.css?v=1', '/product.css?v=1', '/library.js?v=54', '/workout-navigation.js?v=54',
  '/report-scatter.js?v=54', '/report-scatter.css?v=1',
  '/rest-alert.js?v=54',
  '/notification-sw.js?v=54', '/notifications.js?v=54', '/push-client.js?v=54', '/notifications.css?v=3',
  '/sounds.js?v=54', '/sound-settings.js?v=54', '/sounds.css?v=1',
  '/water.js?v=54', '/water.css?v=3', '/recipe-search.js?v=54', '/period-loader.js?v=54', '/request-json.js?v=54',
  '/food-search.js?v=54',
  '/', '/index.html', '/styles.css?v=14', '/interface.css?v=20', '/offline.css?v=1', '/feedback.css?v=1', '/feedback.js?v=54', '/app.js?v=54', '/account.js?v=54', '/social.js?v=54', '/navigation.js?v=54', '/social-live.js?v=54', '/session-duration.js?v=54', '/exercise-measures.js?v=54', '/meal-planner.js?v=54',
  '/views.js?v=54', '/forms.js?v=54', '/forms.js', '/balance-history.js?v=54',
  '/progress.js?v=54', '/live-workout.js?v=54', '/wellness.js?v=54', '/objects.js?v=54', '/motion.js?v=54',
  '/connect.js?v=54', '/connect-import.js?v=54', '/connect-plans.js?v=54', '/comparison.js?v=54', '/offline.js?v=54',
  '/offline-store.js?v=54', '/offline-model.js?v=54', '/apple.js?v=54', '/ritmo.svg?v=2', '/manifest.webmanifest?v=2',
  '/icons/apple-touch-icon-v2.png', '/icons/icon-192-v2.png', '/icons/icon-512-v2.png', '/icons/icon-maskable-512-v2.png'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(files)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('ritmo-shell-') && name !== version) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin ||
      url.pathname.startsWith('/api/') || url.pathname.startsWith('/connect/') || url.pathname.startsWith('/.well-known/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(caches.open(version).then(async cache => {
      const saved=await cache.match('/index.html');
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),saved?3000:10000);
      try {
        const response=await fetch('/index.html',{cache:'no-store',signal:controller.signal});
        if(!response.ok)throw new Error('Shell unavailable');
        await cache.put('/index.html',response.clone());return response;
      }catch(error){if(saved)return saved;throw error;}finally{clearTimeout(timeout);}
    }));
    return;
  }
  if (!/\.(js|css|svg|png|webmanifest)$/.test(url.pathname)) return;
  event.respondWith(caches.open(version).then(async cache => {
    const saved = await cache.match(event.request);
    if (saved) return saved;
    const response = await fetch(event.request);
    if (response.ok) await cache.put(event.request, response.clone());
    return response;
  }));
});
