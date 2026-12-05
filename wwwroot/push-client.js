const identityDatabase='ritmo-push-identity';
let volatileDevice;
export function pushCapabilities(scope=globalThis){
  const supported=Boolean(scope.isSecureContext&&scope.navigator?.serviceWorker&&scope.PushManager&&scope.Notification&&scope.ServiceWorkerRegistration?.prototype?.showNotification);
  const standalone=Boolean(scope.matchMedia?.('(display-mode: standalone)').matches||scope.navigator?.standalone);
  const ios=Boolean(/iPad|iPhone|iPod/.test(scope.navigator?.userAgent??'')||scope.navigator?.platform==='MacIntel'&&scope.navigator?.maxTouchPoints>1);
  return {supported,standalone,installOnIos:ios&&!standalone,permission:scope.Notification?.permission??'unsupported'};
}
export function notificationDeviceId(){
  const key='ritmo.push.device.v1';let id;
  try{id=localStorage.getItem(key);if(!/^[\da-f-]{36}$/i.test(id??'')){id=volatileDevice??=crypto.randomUUID();localStorage.setItem(key,id);}}catch{id=volatileDevice??=crypto.randomUUID();}
  return id;
}
export async function setPushIdentity(account){
  if(!globalThis.indexedDB)return;
  await new Promise((resolve,reject)=>{
    const request=indexedDB.open(identityDatabase,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('state');request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{const db=request.result,tx=db.transaction('state','readwrite');tx.objectStore('state').put(account??null,'account');
      tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};};
  });
}
export async function setRestPushMarker(account,workoutId,marker){
  if(!globalThis.indexedDB)return;
  await new Promise((resolve,reject)=>{
    const request=indexedDB.open(identityDatabase,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('state');request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{const db=request.result,tx=db.transaction('state','readwrite');tx.objectStore('state').put(marker,`rest:${account}:${workoutId}`);
      tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};};
  });
}
export async function clearPushDevice(){
  try{localStorage.removeItem('ritmo.push.bound.account.v1');}catch{}
  await setPushIdentity(null);
  if(!navigator.serviceWorker)return;
  const registration=await navigator.serviceWorker.getRegistration();
  const subscription=await registration?.pushManager?.getSubscription();await subscription?.unsubscribe();
  for(const item of await registration?.getNotifications()??[])item.close();
  await navigator.clearAppBadge?.().catch(()=>{});
}
export function decodeApplicationKey(value){
  const source=atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'='));
  return Uint8Array.from(source,char=>char.charCodeAt(0));
}
export async function currentPushSubscription(){
  const registration=await navigator.serviceWorker?.getRegistration();
  return registration?.pushManager?.getSubscription();
}
export async function ensureCurrentPushDevice(userId,api,data,{deviceId=notificationDeviceId,subscription=currentPushSubscription,
  consent=()=>{try{return localStorage.getItem('ritmo.push.bound.account.v1');}catch{return null;}},permission=()=>globalThis.Notification?.permission,
  bind=setPushIdentity}={}){
  if(consent()!==userId||permission()!=='granted')throw new Error('Activá los avisos de este teléfono en Notificaciones.');
  if(!data.push?.configured)throw new Error('El servidor todavía no tiene configurados los avisos al teléfono.');
  if(!data.settings?.pushEnabled)throw new Error('Los avisos al teléfono están desactivados en tus preferencias.');
  const id=deviceId(),device=data.devices.find(d=>d.deviceId===id);
  const current=await subscription();
  if(!current)throw new Error('Volvé a activar los avisos de este teléfono en Notificaciones.');
  if(current.options?.applicationServerKey&&data.push.publicKey){
    const actual=new Uint8Array(current.options.applicationServerKey),expected=decodeApplicationKey(data.push.publicKey);
    if(actual.length!==expected.length||actual.some((value,index)=>value!==expected[index]))throw new Error('Los avisos necesitan renovarse. Volvé a activarlos en Notificaciones.');
  }
  if(device){
    if(!device.enabled)throw new Error('Este dispositivo está desvinculado. Volvé a activarlo en Notificaciones.');
    return device;
  }
  // iOS reinstallation/storage changes can leave a granted native subscription with a new local device ID.
  // Reuse it only for the account that already opted in. The API enforces endpoint ownership.
  const result=await api('notifications/subscriptions','POST',{...current.toJSON(),deviceId:id,name:'Mi Ritmo'},{'X-Ritmo-CSRF':data.csrfToken});
  await bind(userId);
  return result;
}
async function requirePushWorker(registration){
  if(!registration.active)throw new Error('Ritmo todavía está preparando los avisos. Volvé a intentar en unos segundos.');
  const supported=await new Promise(resolve=>{
    const channel=new MessageChannel(),timeout=setTimeout(()=>{channel.port1.close();resolve(false);},1500);
    channel.port1.onmessage=event=>{clearTimeout(timeout);channel.port1.close();resolve(event.data?.supported===true);};
    registration.active.postMessage({type:'ritmo-push-capability'},[channel.port2]);
  });
  if(!supported)throw new Error('Hay una actualización de Ritmo pendiente. Cerrá sus ventanas y volvé a abrirla para activar los avisos. Tu entrenamiento queda guardado.');
}
export async function activatePush(config,api,csrfToken,userId,name){
  const support=pushCapabilities();
  if(!support.supported||support.installOnIos)throw new Error(support.installOnIos?'Abrí Ritmo desde su icono en la pantalla de inicio.':'Este navegador no permite avisos push. La campana de Ritmo sigue disponible.');
  // Keep the permission request in the original user-gesture task, before any network or SW awaits.
  const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(permission!=='granted')throw new Error(permission==='denied'?'El permiso está bloqueado. Podés habilitarlo desde los ajustes del navegador o del teléfono.':'No activaste el permiso. Podés intentarlo cuando quieras.');
  let timeout;
  const registration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Ritmo todavía está preparando el teléfono. Volvé a intentar en unos segundos.')),10000);})]).finally(()=>clearTimeout(timeout));
  await requirePushWorker(registration);
  let subscription=await registration.pushManager.getSubscription();
  if(subscription){const old=subscription.options.applicationServerKey,newKey=decodeApplicationKey(config.publicKey);
    if(old&&new Uint8Array(old).some((v,i)=>v!==newKey[i])){await subscription.unsubscribe();subscription=null;}}
  subscription??=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeApplicationKey(config.publicKey)});
  try{
    const raw=subscription.toJSON();
    await api('notifications/subscriptions','POST',{...raw,deviceId:notificationDeviceId(),name},{'X-Ritmo-CSRF':csrfToken});
    await setPushIdentity(userId);try{localStorage.setItem('ritmo.push.bound.account.v1',userId);}catch{}return subscription;
  }catch(error){await subscription.unsubscribe().catch(()=>{});throw error;}
}

export function notificationStatus(root,unread){
  for(const badge of root.querySelectorAll('[data-notification-count]')){badge.hidden=!unread;badge.textContent=unread>99?'99+':String(unread);}
  for(const link of root.querySelectorAll('[data-notification-link]'))link.setAttribute('aria-label',unread?`Notificaciones, ${unread} sin leer`:'Notificaciones');
  if(unread)void navigator.setAppBadge?.(unread).catch(()=>{});else void navigator.clearAppBadge?.().catch(()=>{});
}
export async function reconcilePushAccount(userId,api,onNotice=()=>{}){
  await setPushIdentity(userId);
  if(!userId)return;
  let consent;try{consent=localStorage.getItem('ritmo.push.bound.account.v1');}catch{return;}
  if(consent!==userId||!pushCapabilities().supported)return;
  const data=await api('notifications');const device=data.devices.find(d=>d.deviceId===notificationDeviceId()&&d.enabled);
  if(!device){
    if(data.settings.pushEnabled&&Notification.permission==='granted')await ensureCurrentPushDevice(userId,api,data);
    return;
  }
  if(Notification.permission==='denied'){
    await api('notifications/subscriptions/'+device.id,'DELETE',undefined,{'X-Ritmo-CSRF':data.csrfToken});return;
  }
  if(Notification.permission!=='granted'||!data.settings.pushEnabled)return;
  const subscription=await currentPushSubscription();
  if(!subscription){onNotice('Los avisos de este dispositivo necesitan renovarse. Podés hacerlo en Mi cuenta, Notificaciones.');return;}
  await api('notifications/subscriptions','POST',{...subscription.toJSON(),deviceId:notificationDeviceId(),name:device.name},{'X-Ritmo-CSRF':data.csrfToken});
}
export function createNotificationLive({api,onUpdate,canPoll,timer=setTimeout,cancel=clearTimeout}){
  let user=null,scheduled,busy=false,generation=0;
  async function refresh(){
    cancel(scheduled);if(!user||!canPoll()||busy)return;busy=true;const version=generation;
    try{const result=await api('notifications/activity');if(version===generation)onUpdate(result);}catch{/* The inbox shows actionable connection errors when opened. */}
    finally{busy=false;if(user&&canPoll())scheduled=timer(()=>void refresh(),20000);}
  }
  return {refresh,setUser(id){generation++;user=id;cancel(scheduled);if(id)void refresh();else onUpdate({unread:0});},pause(){cancel(scheduled);},stop(){generation++;user=null;cancel(scheduled);}};
}
