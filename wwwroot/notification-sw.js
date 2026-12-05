/* Loaded by the existing service worker; no change to offline cache/update ownership. */
self.addEventListener('message',event=>{
  if(event.data?.type==='ritmo-push-capability')event.ports?.[0]?.postMessage({supported:true});
});
function pushAccount(key='account'){
  return new Promise(resolve=>{
    const request=indexedDB.open('ritmo-push-identity',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('state');request.onerror=()=>resolve(null);
    request.onsuccess=()=>{const db=request.result,tx=db.transaction('state'),get=tx.objectStore('state').get(key);
      get.onsuccess=()=>resolve(get.result??null);get.onerror=()=>resolve(null);tx.oncomplete=()=>db.close();};
  });
}
function safeNotificationUrl(value){
  if(typeof value!=='string'||!/^#(?:notificaciones|progreso|entrenamiento|nutricion|wellness|inicio|cuenta)(?:\/[^?#]*)?$/.test(value))return new URL('/#notificaciones',self.location.origin).href;
  return new URL('/'+value,self.location.origin).href;
}
self.addEventListener('push',event=>{
  event.waitUntil((async()=>{
    let message;try{message=event.data?.json();}catch{return;}
    if(!message||typeof message.id!=='string'||!message.account)return;
    // Protect shared devices and pushes already in transit at logout. No data-only background pushes are sent.
    if(await pushAccount()!==message.account)return;
    if(message.rest){
      const rest=message.rest,marker=await pushAccount(`rest:${message.account}:${rest.workoutId}`);
      if(!marker||!marker.endsAt||marker.revision!==rest.revision||!Number.isFinite(rest.expiresAt)||rest.expiresAt<=Date.now())return;
    }
    const title=String(message.title??'Ritmo').slice(0,150),body=String(message.body??'Tenés una novedad en Ritmo.').slice(0,600);
    await self.registration.showNotification(title,{body,icon:'/icons/icon-192-v2.png',badge:'/icons/icon-192-v2.png',
      tag:'ritmo-'+message.id,renotify:false,data:{id:message.id,account:message.account,rest:message.rest,url:safeNotificationUrl(message.url)}});
    if(!message.rest&&self.navigator?.setAppBadge)await self.navigator.setAppBadge(Math.max(0,Number(message.unread)||0)).catch(()=>{});
    for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true}))client.postMessage({type:'ritmo-notification'});
  })());
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();event.waitUntil((async()=>{
    const data=event.notification.data??{},account=await pushAccount();
    const destination=new URL(account===data.account?safeNotificationUrl(new URL(data.url??'/#notificaciones',self.location.origin).hash):safeNotificationUrl('#notificaciones'));
    if(account===data.account&&/^[\da-f-]{36}$/i.test(data.id??''))destination.searchParams.set('notice',data.id);
    const url=destination.href;
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const current=windows.find(client=>new URL(client.url).origin===self.location.origin);
    if(current){current.postMessage({type:'ritmo-notification-open',url,account});await current.focus();}else await self.clients.openWindow(url);
  })());
});
self.addEventListener('pushsubscriptionchange',event=>{
  // A background worker cannot acquire a new CSRF token or user consent safely. Reconcile visibly on the next visit.
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{for(const client of clients)client.postMessage({type:'ritmo-push-renewal'});}));
});
