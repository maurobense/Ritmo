import {badge,e,fmt,icon,intro} from './views.js?v=54';
import {showDialog,select} from './forms.js?v=54';
import {confirmAction,notify} from './feedback.js?v=54';
import {searchFoods} from './food-search.js?v=54';

export const friendsView=(tab='')=>`${intro('Tu círculo','Amigos y recetas','Compartí lo que te gusta y llevá las mismas comidas a tu diario.')}
  <nav class="recipe-scopes social-tabs" aria-label="Amigos y recetas"><a href="#amigos" ${tab?'':'aria-current="page"'}>${icon('users')}Mis amigos</a>
    <a href="#amigos/recetas" ${tab==='recetas'?'aria-current="page"':''}>${icon('utensils')}Recetas recibidas <span class="pill" data-received-count hidden></span></a></nav>
  ${tab==='recetas'?'<section data-social-recipes><p role="status">Buscando recetas…</p></section>':`
  <div class="social-layout"><section class="card friend-invite">${badge('connect')}<h2>Sumá a alguien</h2>
    <p>Pedile su nombre de usuario de Ritmo. La otra persona tiene que aceptar la solicitud.</p>
    <form data-friend-form class="form-grid"><label class="field"><span>Nombre de usuario</span>
      <input name="friendUsername" required minlength="3" maxlength="32" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Ej. mel"></label>
      <button class="button primary" type="submit" disabled>${icon('plus')}Enviar solicitud</button><p class="error" role="alert"></p></form>
    <a class="text-link" href="#amigos/recetas">Ver recetas que me compartieron ${icon('arrow')}</a></section>
    <section class="card" data-friends-list><p role="status">Buscando a tus amigos…</p></section></div>`}`;

const friendRows=(rows,type)=>rows.length?rows.map(friend=>`<article class="friend-row"><span class="friend-avatar">${e(friend.username.slice(0,2).toUpperCase())}</span>
  <div><strong>${e(friend.username)}</strong><span class="hint">${type==='incoming'?'Quiere ser tu amigo':type==='outgoing'?'Esperando su respuesta':'Ya pueden compartir recetas'}</span></div>
  <div class="friend-actions">${type==='incoming'?`<button class="button primary" data-friend-action="accept" data-id="${friend.id}">Aceptar</button>
    <button class="button subtle" data-friend-action="remove" data-id="${friend.id}">Rechazar</button>`:
    `<button class="button subtle" data-friend-action="remove" data-id="${friend.id}">${type==='outgoing'?'Cancelar solicitud':'Quitar'}</button>`}</div></article>`).join(''):
  '<p class="hint">Todavía no hay personas en esta lista.</p>';

export function bindFriends(container,api,onAuth) {
  const form=container.querySelector('[data-friend-form]'),list=container.querySelector('[data-friends-list]');
  let info,active=true,loading=false,again=false;
  const load=async()=>{
    if(loading){again=true;return {status:'busy'};}loading=true;
    try {
      info=await api('social');
      if(!active||!container.contains(form))return;
      form.querySelector('[type="submit"]').disabled=false;
      const group=type=>info.friendships.filter(row=>row.status===type);
      list.innerHTML=`${group('incoming').length?`<div class="friend-incoming"><h2>Solicitudes recibidas <span class="pill">${group('incoming').length}</span></h2>${friendRows(group('incoming'),'incoming')}</div>`:''}
        <h2>Mis amigos <span class="pill">${group('accepted').length}</span></h2>${friendRows(group('accepted'),'accepted')}
        ${group('outgoing').length?`<h3>Solicitudes enviadas</h3>${friendRows(group('outgoing'),'outgoing')}`:''}`;
      return {status:'updated'};
    } catch(error) {
      if(!active||!container.contains(form))return;
      if(error.status===401){onAuth();return;}
      if(container.contains(form))list.innerHTML=`<p class="error" role="alert">${e(error.status===0?'Necesitás conexión para ver y agregar amigos.':error.message)}</p>
        <button class="button" data-friend-action="retry">Volver a intentar</button>`;
      return {status:'error',error};
    }finally{loading=false;if(again&&active){again=false;void load();}}
  };
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(!info)return;
    const control=form.querySelector('[type="submit"]'),error=form.querySelector('.error');
    control.disabled=true;error.textContent='';
    try {
      const result=await api('social/friends','POST',{username:form.elements.friendUsername.value},{'X-Ritmo-CSRF':info.csrfToken});
      form.reset();await load();
      notify(result.status==='accepted'?'Ya están en tu lista de amigos.':result.status==='incoming'?'Esa persona ya te envió una solicitud. Podés aceptarla abajo.':
        result.alreadyExists?'La solicitud ya estaba enviada.':'Solicitud enviada.',{tone:'success'});
    } catch(failure){if(failure.status===401)onAuth();else error.textContent=failure.message;}
    finally{control.disabled=false;}
  });
  list.addEventListener('click',async event=>{
    const control=event.target.closest('[data-friend-action]');if(!control)return;
    if(control.dataset.friendAction==='retry'){await load();return;}
    const friend=info?.friendships.find(row=>row.id===control.dataset.id);if(!friend)return;
    const accepting=control.dataset.friendAction==='accept';
    if(!accepting&&friend.status==='accepted'&&!await confirmAction({title:'¿Quitar a '+friend.username+'?',
      message:'Las recetas que ya te compartió siguen disponibles.',confirmLabel:'Quitar amigo',cancelLabel:'Conservar'}))return;
    control.disabled=true;
    try{
      await api('social/friends/'+friend.id+(accepting?'/accept':''),accepting?'POST':'DELETE',undefined,{'X-Ritmo-CSRF':info.csrfToken});
      await load();notify(accepting?'Ahora pueden compartir recetas.':'Lista de amigos actualizada.',{tone:'success'});
    }catch(error){if(error.status===401)onAuth();else notify(error.message,{tone:'error'});control.disabled=false;}
  });
  const update=event=>{if(event.detail.friendsChanged)void load();};
  window.addEventListener('ritmo-social-update',update);void load();
  const dispose=()=>{active=false;window.removeEventListener('ritmo-social-update',update);};
  dispose.refresh=load;dispose.canRefresh=()=>active&&!loading;
  return dispose;
}

const recipeCard=(recipe,key,shared=false,saved=null)=>`<article class="card social-recipe" data-recipe-key="${key}">
  <div class="social-recipe-author">${badge(shared?'connect':'user')}<span>${shared?'Compartida por':'Receta de'} <strong>${e(recipe.author)}</strong></span></div>
  <h2>${e(recipe.name)}</h2><p class="hint">Rinde ${fmt(recipe.servings)} ${recipe.servings===1?'porción':'porciones'}</p>
  <strong class="recipe-calories">${fmt(recipe.nutrition.calories)} <small>kcal por porción</small></strong>
  <div class="nutrient-chips"><span class="pill">P ${fmt(recipe.nutrition.protein)} g</span><span class="pill">C ${fmt(recipe.nutrition.carbs)} g</span><span class="pill">G ${fmt(recipe.nutrition.fat)} g</span></div>
  <details class="social-ingredients"><summary>Ver ingredientes y cantidades</summary><ul>${recipe.ingredients.map(item=>`<li>${e(item.name)} <span>${fmt(item.quantity)} ${e(item.unit)}</span></li>`).join('')}</ul></details>
  <p class="hint">Al guardarla tendrás tu propia copia privada, con todos sus ingredientes.</p>
  <div class="social-recipe-actions"><button class="button" data-copy-recipe="${key}" ${saved?'disabled':''}>${icon('plus')}${saved?'Ya está en mis recetas':'Guardar receta'}</button>
    <button class="button primary" data-copy-recipe="${key}" data-register="true">${icon('utensils')}Agregar al diario</button></div><p class="error" role="alert"></p></article>`;

export function bindSocialRecipes(container,scope,api,onSaved,onAuth) {
  const root=container.querySelector('[data-social-recipes]');
  if(!container.querySelector('[data-recipe-search]'))root.insertAdjacentHTML('beforebegin','<label class="field recipe-search"><span>Buscar recetas compartidas</span><input type="search" data-recipe-search maxlength="120" placeholder="Pollo, ensalada, desayuno…"></label>');
  const search=container.querySelector('[data-recipe-search]');let searchTimer;
  let info,items=[],page=0,query='',hasMore=false,active=true,loading=false,copying=false,again=false;
  const load=async(quiet=false)=>{
    if(loading||copying){again=true;return {status:'busy'};}loading=true;
    if(!quiet)root.innerHTML='<p role="status">Buscando recetas…</p>';
    try {
      info=await api('social');
      if(!active||!container.contains(root))return;
      if(scope==='comunidad') {
        const result=await api('social/community?query='+encodeURIComponent(query)+'&page='+page);
        if(!active||!container.contains(root))return;
        items=result.recipes.map(recipe=>({key:recipe.sourceRecipeId,recipe}));hasMore=result.hasMore;
      }else {
        const next=info.shares.map(share=>({key:share.id,recipe:share.recipe,saved:share.savedRecipeId}));
        items=searchFoods(next,query,item=>item.recipe.name).map(match=>match.item);
      }
      root.innerHTML=`<p class="hint recipe-count" role="status">${items.length} ${items.length===1?'receta':'recetas'}${hasMore?' · Hay más para explorar':''}</p>
        ${items.length?`<div class="catalog-layout">${items.map(item=>recipeCard(item.recipe,item.key,scope!=='comunidad',item.saved)).join('')}</div>`:
          `<div class="social-empty">${badge(scope==='comunidad'?'utensils':'users')}<h2>${query?'No encontramos esa receta':scope==='comunidad'?'Todavía no hay recetas públicas':'Todavía no te compartieron recetas'}</h2>
          <p>${scope==='comunidad'?'Las recetas aparecen cuando alguien las marca como públicas.':'Agregá a tus amigos y pediles que te compartan una receta desde su biblioteca.'}</p>
          <a class="button" href="#${scope==='comunidad'?'nutricion/recetas':'amigos'}">${scope==='comunidad'?'Ver mis recetas':'Agregar amigos'} ${icon('arrow')}</a></div>`}
        ${scope==='comunidad'&&items.length&&(page>0||hasMore)?`<nav class="community-pages" aria-label="Páginas de recetas"><button type="button" class="button" data-community-page="-1" ${page===0?'disabled':''}>${icon('left')} Anterior</button>
          <span class="hint">Página ${page+1}</span><button type="button" class="button" data-community-page="1" ${!hasMore?'disabled':''}>Siguiente ${icon('right')}</button></nav>`:''}`;
      if(scope==='compartidas')await markSeen();
      return {status:'updated'};
    }catch(error){
      if(!active||!container.contains(root))return;
      if(error.status===401){onAuth();return;}
      if(container.contains(root))root.innerHTML=`<p class="error" role="alert">${e(error.status===0?'Necesitás conexión para traer recetas de otras personas. Tus recetas guardadas siguen disponibles.':error.message)}</p>
        <button class="button" data-social-retry>Volver a intentar</button>`;
      return {status:'error',error};
    }finally{loading=false;if(again&&active){again=false;void load(true);}}
  };
  const markSeen=async()=>{
    if(!active||!info.shares.some(share=>!share.seenAt))return;
    try{await api('social/shares/seen','POST',{through:info.shares[0].createdAt},{'X-Ritmo-CSRF':info.csrfToken});}
    catch{/* Seeing an inbox never prevents saving or using its recipes. */}
  };
  const searchChanged=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{query=search.value.trim();page=0;void load();},300);};
  search.addEventListener('input',searchChanged);
  root.addEventListener('click',async event=>{
    if(event.target.closest('[data-social-retry]')){await load();return;}
    const pager=event.target.closest('[data-community-page]');
    if(pager){page+=Number(pager.dataset.communityPage);await load();return;}
    const control=event.target.closest('[data-copy-recipe]');if(!control||!info)return;
    const item=items.find(row=>row.key===control.dataset.copyRecipe);if(!item)return;
    copying=true;
    const card=control.closest('.social-recipe'),error=card.querySelector('.error');
    card.querySelectorAll('button').forEach(button=>{button.disabled=true;});error.textContent='';
    try {
      const result=await api('social/'+(scope==='comunidad'?'community/':'shares/')+item.key+'/copy','POST',undefined,{'X-Ritmo-CSRF':info.csrfToken});
      item.saved=result.recipeId;
      await onSaved({recipeId:result.recipeId,register:control.dataset.register==='true'});
      if(card.isConnected){card.querySelectorAll('[data-copy-recipe]').forEach(button=>{button.disabled=!button.hasAttribute('data-register');});card.querySelector('[data-copy-recipe]:not([data-register])').textContent='Ya está en mis recetas';}
      if(control.dataset.register!=='true')notify(result.alreadySaved?'La receta ya estaba en tu biblioteca.':'Receta guardada con sus ingredientes.',{tone:'success'});
    }catch(failure){if(failure.status===401)onAuth();else error.textContent=failure.message;card.querySelectorAll('button').forEach(button=>{button.disabled=false;});}
    finally{copying=false;if(again&&active){again=false;void load(true);}}
  });
  const update=event=>{if(scope==='compartidas'&&event.detail.sharesChanged)void load(true);};
  window.addEventListener('ritmo-social-update',update);void load();
  const dispose=()=>{active=false;clearTimeout(searchTimer);search.removeEventListener('input',searchChanged);window.removeEventListener('ritmo-social-update',update);};
  dispose.refresh=()=>load(true);dispose.canRefresh=()=>active&&!loading&&!copying;
  return dispose;
}

export async function openRecipeShare(recipe,api,onAuth) {
  let info;
  try{info=await api('social');}catch(error){if(error.status===401)onAuth();else notify(error.message,{tone:'error'});return;}
  const friends=info.friendships.filter(row=>row.status==='accepted');
  const dialog=document.querySelector('#editor');delete dialog.dataset.kind;
  if(!friends.length){showDialog(dialog,{title:'Compartir receta',copy:'Primero agregá a esa persona y esperá que acepte la solicitud.',
    fields:'<a href="#amigos" class="button primary">Ir a mis amigos</a>',noSubmit:true});return;}
  showDialog(dialog,{title:'Compartir '+e(recipe.name),copy:'La persona recibirá una copia de esta versión. Tu receta puede seguir siendo privada.',
    fields:select('¿Con quién la compartís?','friendId',Object.fromEntries(friends.map(friend=>[friend.userId,friend.username])),friends[0].userId),
    read:form=>({friendId:form.elements.friendId.value})},async(form,payload)=>{
      form.inert=true;dialog.dataset.busy='true';
      try{const result=await api('social/recipes/'+recipe.id+'/share','POST',payload,{'X-Ritmo-CSRF':info.csrfToken});dialog.close();
        notify(result.alreadyShared?'Esa versión ya fue compartida con tu amigo.':'Receta compartida.',{tone:'success'});}
      catch(error){if(error.status===401)onAuth();else form.querySelector('.error').textContent=error.message;}
      finally{form.inert=false;delete dialog.dataset.busy;}
    },'Compartir receta');
}
