import {notificationDeviceId,setRestPushMarker,ensureCurrentPushDevice} from './push-client.js?v=54';

// No offline write queue: an old timer must never be uploaded after reconnecting.
export function createRestAlert({account,workoutId,api,changed=()=>{},now=()=>Date.now(),online=()=>navigator.onLine,
  deviceId=notificationDeviceId,marker=setRestPushMarker,canPush=()=>{
    try{return Notification.permission==='granted'&&localStorage.getItem('ritmo.push.bound.account.v1')===account;}catch{return false;}
  },ensureDevice=ensureCurrentPushDevice,initialRevision=0}){
  let revision=initialRevision,latest,queue=Promise.resolve();
  function update(endsAt,enabled){
    revision=Math.max(now(),revision+1);
    const value={revision,endsAt:enabled&&endsAt>now()?endsAt:null};latest=value;
    changed({revision,status:value.endsAt?'preparing':'local'});
    queue=queue.catch(()=>{}).then(async()=>{
      if(value!==latest)return;
      await marker(account,workoutId,value);
      if(globalThis.ritmoDesktop?.scheduleRest){
        const result=await globalThis.ritmoDesktop.scheduleRest({account,workoutId,revision:value.revision,endsAt:value.endsAt});
        if(value===latest)changed({revision:value.revision,status:result.scheduled?'scheduled':'local'});
        return;
      }
      if(!online()){if(value===latest)changed({revision:value.revision,status:'offline'});return;}
      if(value.endsAt&&!canPush()){if(value===latest)changed({revision:value.revision,status:'permission'});return;}
      // Fetch a fresh CSRF token; never persist it with the workout draft.
      const data=await api('notifications');
      if(value!==latest)return;
      if(value.endsAt)await ensureDevice(account,api,data);
      if(value!==latest)return;
      const end=value.endsAt&&value.endsAt>now()?new Date(value.endsAt).toISOString():null;
      const result=await api('notifications/rest','PUT',{deviceId:deviceId(),workoutId,revision:value.revision,endsAt:end},{'X-Ritmo-CSRF':data.csrfToken});
      if(value===latest)changed({revision:value.revision,status:result.scheduled?'scheduled':'local'});
    }).catch(error=>{if(value===latest)changed({revision:value.revision,status:'failed',message:error?.message||'No se pudo preparar el aviso. Volvé a intentar.'});});
    return queue;
  }
  return {update,get revision(){return revision;}};
}
