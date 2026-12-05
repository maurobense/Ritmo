export function socialChanges(previous,next) {
  const oldFriends=new Map((previous?.friendships??[]).map(row=>[row.id,row]));
  const oldShares=new Set((previous?.shares??[]).map(row=>row.id));
  const friends=next.friendships??[],shares=next.shares??[];
  return {friendsChanged:!previous||friends.length!==oldFriends.size||friends.some(row=>oldFriends.get(row.id)?.status!==row.status),
    sharesChanged:!previous||shares.some(row=>!oldShares.has(row.id)),
    notices:!previous?[]:[...friends.filter(row=>row.status==='incoming'&&!oldFriends.has(row.id)).map(row=>row.username+' quiere agregarte como amigo.'),
      ...friends.filter(row=>row.status==='accepted'&&oldFriends.get(row.id)?.status==='outgoing').map(row=>row.username+' aceptó tu solicitud.'),
      ...shares.filter(row=>!oldShares.has(row.id)).map(row=>row.username+' te compartió una receta.')]};
}

// A single lightweight request; paused in the background/offline, refreshed immediately on return.
export function createSocialLive({api,onUpdate,onNotice,canPoll,timer=setTimeout,cancel=clearTimeout}) {
  let userId=null,previous,scheduled,busy=false,again=false,generation=0;
  const plan=delay=>{cancel(scheduled);scheduled=timer(()=>void refresh(),delay);};
  async function refresh() {
    if(!userId||!canPoll()){cancel(scheduled);return;}
    if(busy){again=true;return;}
    busy=true;again=false;const token=generation;
    let delay=5000;
    try {
      const next=await api('social/activity');
      if(token!==generation)return;
      const changes=socialChanges(previous,next);previous=next;
      onUpdate(next,changes);
      if(changes.notices.length)onNotice(changes.notices.length===1?changes.notices[0]:changes.notices.length+' novedades en Amigos y recetas.');
    }catch{delay=30000;}finally{
      busy=false;
      if(userId&&canPoll())plan(again?0:delay);
    }
  }
  return {refresh,setUser(id){if(id===userId){if(id)void refresh();return;}userId=id;generation++;previous=undefined;cancel(scheduled);if(id)void refresh();},
    pause(){cancel(scheduled);},stop(){userId=null;generation++;cancel(scheduled);previous=undefined;}};
}
